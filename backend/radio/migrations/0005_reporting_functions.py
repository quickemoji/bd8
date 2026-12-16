from django.db import migrations


REPORT_FUNCTIONS_SQL = """
CREATE OR REPLACE FUNCTION public.count_program_requests_by_status(
    p_program_id integer,
    p_start_date date,
    p_end_date date,
    p_status varchar(20) DEFAULT 'в обработке'
)
RETURNS bigint
LANGUAGE sql
STABLE
AS $function$
    SELECT COUNT(*)
    FROM song_request sr
    WHERE sr.program_id = p_program_id
      AND sr.status = p_status
      AND sr.created_at >= p_start_date::timestamp
      AND sr.created_at < (p_end_date + 1)::timestamp;
$function$;

CREATE OR REPLACE FUNCTION public.get_tracks_by_genre_id(
    p_genre_id integer
)
RETURNS SETOF track
LANGUAGE sql
STABLE
AS $function$
    SELECT t.*
    FROM track t
    JOIN track_genre tg ON tg.track_id = t.track_id
    WHERE tg.genre_id = p_genre_id
    ORDER BY t.name, t.track_id;
$function$;

CREATE OR REPLACE FUNCTION public.count_program_tracks(
    p_program_id integer,
    p_start_date date,
    p_end_date date
)
RETURNS bigint
LANGUAGE sql
STABLE
AS $function$
    SELECT COUNT(*)
    FROM episode_track et
    JOIN program_episode pe ON pe.episode_id = et.episode_id
    JOIN program_schedule ps ON ps.schedule_id = pe.schedule_id
    WHERE ps.program_id = p_program_id
      AND pe.air_date BETWEEN p_start_date AND p_end_date;
$function$;

CREATE OR REPLACE FUNCTION public.get_episode_hosts(
    p_episode_id integer
)
RETURNS TABLE (
    host_id integer,
    full_name varchar(200)
)
LANGUAGE sql
STABLE
AS $function$
    SELECT h.host_id, h.full_name
    FROM host h
    JOIN episode_host eh ON eh.host_id = h.host_id
    WHERE eh.episode_id = p_episode_id
    ORDER BY h.full_name, h.host_id;
$function$;

CREATE OR REPLACE FUNCTION public.get_station_programs(
    p_radio_station_id integer
)
RETURNS SETOF program
LANGUAGE sql
STABLE
AS $function$
    SELECT p.*
    FROM program p
    WHERE EXISTS (
        SELECT 1
        FROM program_schedule ps
        WHERE ps.program_id = p.program_id
          AND ps.radio_station_id = p_radio_station_id
    )
    ORDER BY p.name, p.program_id;
$function$;
"""


class Migration(migrations.Migration):

    dependencies = [
        ("radio", "0004_fix_song_request_triggers"),
    ]

    operations = [
        migrations.RunSQL(
            sql=REPORT_FUNCTIONS_SQL,
            reverse_sql=migrations.RunSQL.noop,
        ),
    ]
