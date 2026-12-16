from django.db import connection


def _fetch_scalar(query, params):
    with connection.cursor() as cursor:
        cursor.execute(query, params)
        row = cursor.fetchone()
    return row[0]


def _fetch_rows(query, params):
    with connection.cursor() as cursor:
        cursor.execute(query, params)
        columns = [column[0] for column in cursor.description]
        return [dict(zip(columns, row)) for row in cursor.fetchall()]


def count_requests(program_id, start_date, end_date, status):
    return _fetch_scalar(
        """
        SELECT count_program_requests_by_status(%s, %s, %s, %s)
        """,
        [program_id, start_date, end_date, status],
    )


def count_tracks_by_genre(genre_id):
    return _fetch_scalar(
        "SELECT COUNT(*) FROM get_tracks_by_genre_id(%s)",
        [genre_id],
    )


def get_tracks_by_genre(genre_id, limit, offset):
    return _fetch_rows(
        """
        SELECT track_id, name, release_date, duration, status
        FROM get_tracks_by_genre_id(%s)
        ORDER BY name, track_id
        LIMIT %s OFFSET %s
        """,
        [genre_id, limit, offset],
    )


def count_program_tracks(program_id, start_date, end_date):
    return _fetch_scalar(
        "SELECT count_program_tracks(%s, %s, %s)",
        [program_id, start_date, end_date],
    )


def get_episode_hosts(episode_id):
    return _fetch_rows(
        "SELECT host_id, full_name FROM get_episode_hosts(%s)",
        [episode_id],
    )


def count_station_programs(radio_station_id):
    return _fetch_scalar(
        "SELECT COUNT(*) FROM get_station_programs(%s)",
        [radio_station_id],
    )


def get_station_programs(radio_station_id, limit, offset):
    return _fetch_rows(
        """
        SELECT program_id, name, description, status, accepts_song_requests
        FROM get_station_programs(%s)
        ORDER BY name, program_id
        LIMIT %s OFFSET %s
        """,
        [radio_station_id, limit, offset],
    )
