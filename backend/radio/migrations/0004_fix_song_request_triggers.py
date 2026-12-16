from django.db import migrations


FORWARD_SQL = """
CREATE OR REPLACE FUNCTION public.check_song_request_date()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
    IF NEW.status = 'выполнена' THEN
        NEW.fulfilled_at := COALESCE(NEW.fulfilled_at, CURRENT_TIMESTAMP);
    ELSE
        NEW.fulfilled_at := NULL;
    END IF;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_song_request_date()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
    IF NEW.status = 'выполнена' THEN
        NEW.fulfilled_at := COALESCE(NEW.fulfilled_at, CURRENT_TIMESTAMP);
    ELSE
        NEW.fulfilled_at := NULL;
    END IF;
    RETURN NEW;
END;
$function$;

UPDATE song_request
SET fulfilled_at = NULL
WHERE status <> 'выполнена'
  AND fulfilled_at IS NOT NULL;

CREATE OR REPLACE FUNCTION public.reject_song_request()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM program
        WHERE program_id = NEW.program_id
          AND accepts_song_requests = false
    ) THEN
        UPDATE song_request
        SET status = 'отклонена',
            fulfilled_at = NULL
        WHERE song_request_id = NEW.song_request_id;
    END IF;
    RETURN NEW;
END;
$function$;
"""

REVERSE_SQL = """
CREATE OR REPLACE FUNCTION public.check_song_request_date()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
    IF NEW.fulfilled_at IS NULL THEN
        NEW.fulfilled_at := CURRENT_TIMESTAMP;
    END IF;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_song_request_date()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
    IF NEW.fulfilled_at IS NULL THEN
        NEW.fulfilled_at := CURRENT_TIMESTAMP;
    END IF;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.reject_song_request()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM program
        WHERE program_id = NEW.program_id
          AND accepts_song_requests = false
    ) THEN
        UPDATE song_request
        SET status = 'отклонённая'
        WHERE song_request_id = NEW.song_request_id;
    END IF;
    RETURN NEW;
END;
$function$;
"""


class Migration(migrations.Migration):

    dependencies = [
        ("radio", "0003_create_listeners_for_existing_users"),
    ]

    operations = [
        migrations.RunSQL(
            sql=FORWARD_SQL,
            reverse_sql=REVERSE_SQL,
        ),
    ]
