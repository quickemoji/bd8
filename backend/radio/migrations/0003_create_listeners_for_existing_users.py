from django.conf import settings
from django.db import migrations


DEFAULT_LISTENER_STATUS = "активный"


def create_missing_listeners(apps, schema_editor):
    user_app_label, user_model_name = settings.AUTH_USER_MODEL.split(".")
    User = apps.get_model(user_app_label, user_model_name)
    Listener = apps.get_model("radio", "Listener")
    database = schema_editor.connection.alias

    linked_user_ids = Listener.objects.using(database).filter(
        user_id__isnull=False
    ).values_list("user_id", flat=True)

    for user in User.objects.using(database).exclude(pk__in=linked_user_ids).iterator():
        name = " ".join(
            part.strip()
            for part in (
                getattr(user, "first_name", "") or "",
                getattr(user, "last_name", "") or "",
            )
            if part and part.strip()
        )
        fallback_name = (
            getattr(user, "username", None)
            or getattr(user, "email", None)
            or user.pk
        )
        name = (name or str(fallback_name))[:150]

        Listener.objects.using(database).get_or_create(
            user_id=user.pk,
            defaults={
                "name": name,
                "status": DEFAULT_LISTENER_STATUS,
            },
        )


class Migration(migrations.Migration):

    dependencies = [
        ("radio", "0002_listener_user"),
    ]

    operations = [
        migrations.RunPython(
            create_missing_listeners,
            reverse_code=migrations.RunPython.noop,
        ),
    ]
