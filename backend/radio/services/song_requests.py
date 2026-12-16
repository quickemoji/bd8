from django.db import connection


def complete_song_request(song_request_id):
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT complete_song_request(%s)",
            [song_request_id],
        )
        result = cursor.fetchone()
    return result[0] if result else False
