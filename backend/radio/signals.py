from django.conf import settings
from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import Listener


DEFAULT_LISTENER_STATUS = "активный"


def _listener_name(user):
    name = " ".join(
        part.strip()
        for part in (
            getattr(user, "first_name", "") or "",
            getattr(user, "last_name", "") or "",
        )
        if part and part.strip()
    )
    return (name or user.get_username())[:150]


@receiver(post_save, sender=settings.AUTH_USER_MODEL)
def create_listener_for_user(sender, instance, created, raw, using, **kwargs):
    if not created or raw:
        return

    Listener.objects.using(using).get_or_create(
        user_id=instance.pk,
        defaults={
            "name": _listener_name(instance),
            "status": DEFAULT_LISTENER_STATUS,
        },
    )
