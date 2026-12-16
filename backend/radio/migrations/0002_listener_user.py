from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ("radio", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.SeparateDatabaseAndState(
            database_operations=[
                migrations.RunSQL(
                    sql=(
                        'ALTER TABLE "listener" '
                        'ADD COLUMN "user_id" integer NULL UNIQUE '
                        'REFERENCES "auth_user" ("id") DEFERRABLE INITIALLY DEFERRED'
                    ),
                    reverse_sql='ALTER TABLE "listener" DROP COLUMN "user_id"',
                ),
            ],
            state_operations=[
                migrations.AddField(
                    model_name="listener",
                    name="user",
                    field=models.OneToOneField(
                        blank=True,
                        db_column="user_id",
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="listener",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
        ),
    ]
