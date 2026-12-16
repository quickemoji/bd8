from django.db import models
from django.conf import settings


class Artist(models.Model):
    artist_id = models.AutoField(primary_key=True)
    pseudonym = models.CharField(max_length=200)
    date_of_birth = models.DateField(blank=True, null=True)

    class Meta:
        managed = False
        db_table = 'artist'


class AuthGroup(models.Model):
    name = models.CharField(unique=True, max_length=150)

    class Meta:
        managed = False
        db_table = 'auth_group'


class AuthGroupPermissions(models.Model):
    id = models.BigAutoField(primary_key=True)
    group = models.ForeignKey(AuthGroup, models.DO_NOTHING)
    permission = models.ForeignKey('AuthPermission', models.DO_NOTHING)

    class Meta:
        managed = False
        db_table = 'auth_group_permissions'
        unique_together = (('group', 'permission'),)


class AuthPermission(models.Model):
    name = models.CharField(max_length=255)
    content_type = models.ForeignKey('DjangoContentType', models.DO_NOTHING)
    codename = models.CharField(max_length=100)

    class Meta:
        managed = False
        db_table = 'auth_permission'
        unique_together = (('content_type', 'codename'),)


class AuthUser(models.Model):
    password = models.CharField(max_length=128)
    last_login = models.DateTimeField(blank=True, null=True)
    is_superuser = models.BooleanField()
    username = models.CharField(unique=True, max_length=150)
    first_name = models.CharField(max_length=150)
    last_name = models.CharField(max_length=150)
    email = models.CharField(max_length=254)
    is_staff = models.BooleanField()
    is_active = models.BooleanField()
    date_joined = models.DateTimeField()

    class Meta:
        managed = False
        db_table = 'auth_user'


class AuthUserGroups(models.Model):
    id = models.BigAutoField(primary_key=True)
    user = models.ForeignKey(AuthUser, models.DO_NOTHING)
    group = models.ForeignKey(AuthGroup, models.DO_NOTHING)

    class Meta:
        managed = False
        db_table = 'auth_user_groups'
        unique_together = (('user', 'group'),)


class AuthUserUserPermissions(models.Model):
    id = models.BigAutoField(primary_key=True)
    user = models.ForeignKey(AuthUser, models.DO_NOTHING)
    permission = models.ForeignKey(AuthPermission, models.DO_NOTHING)

    class Meta:
        managed = False
        db_table = 'auth_user_user_permissions'
        unique_together = (('user', 'permission'),)


class CatalogUserListener(models.Model):
    id = models.BigAutoField(primary_key=True)
    listener_id = models.IntegerField(unique=True)
    user = models.OneToOneField(AuthUser, models.DO_NOTHING)

    class Meta:
        managed = False
        db_table = 'catalog_user_listener'


class DjangoAdminLog(models.Model):
    action_time = models.DateTimeField()
    object_id = models.TextField(blank=True, null=True)
    object_repr = models.CharField(max_length=200)
    action_flag = models.SmallIntegerField()
    change_message = models.TextField()
    content_type = models.ForeignKey('DjangoContentType', models.DO_NOTHING, blank=True, null=True)
    user = models.ForeignKey(AuthUser, models.DO_NOTHING)

    class Meta:
        managed = False
        db_table = 'django_admin_log'


class DjangoContentType(models.Model):
    app_label = models.CharField(max_length=100)
    model = models.CharField(max_length=100)

    class Meta:
        managed = False
        db_table = 'django_content_type'
        unique_together = (('app_label', 'model'),)


class DjangoMigrations(models.Model):
    id = models.BigAutoField(primary_key=True)
    app = models.CharField(max_length=255)
    name = models.CharField(max_length=255)
    applied = models.DateTimeField()

    class Meta:
        managed = False
        db_table = 'django_migrations'


class DjangoSession(models.Model):
    session_key = models.CharField(primary_key=True, max_length=40)
    session_data = models.TextField()
    expire_date = models.DateTimeField()

    class Meta:
        managed = False
        db_table = 'django_session'


class EpisodeHost(models.Model):
    pk = models.CompositePrimaryKey('episode_id', 'host_id')
    episode = models.ForeignKey('ProgramEpisode', models.DO_NOTHING)
    host = models.ForeignKey('Host', models.DO_NOTHING)

    class Meta:
        managed = False
        db_table = 'episode_host'


class EpisodeTrack(models.Model):
    pk = models.CompositePrimaryKey('episode_id', 'track_id')
    episode = models.ForeignKey('ProgramEpisode', models.DO_NOTHING)
    track = models.ForeignKey('Track', models.DO_NOTHING)

    class Meta:
        managed = False
        db_table = 'episode_track'


class Genre(models.Model):
    genre_id = models.AutoField(primary_key=True)
    name = models.CharField(unique=True, max_length=100)

    class Meta:
        managed = False
        db_table = 'genre'


class Host(models.Model):
    host_id = models.AutoField(primary_key=True)
    full_name = models.CharField(max_length=200)
    status = models.CharField(max_length=20)

    class Meta:
        managed = False
        db_table = 'host'


class Listener(models.Model):
    listener_id = models.AutoField(primary_key=True)
    name = models.CharField(max_length=150)
    status = models.CharField(max_length=20)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        db_column="user_id",
        related_name="listener"
    )

    class Meta:
        managed = False
        db_table = 'listener'


class Program(models.Model):
    program_id = models.AutoField(primary_key=True)
    name = models.CharField(max_length=150)
    description = models.TextField(blank=True, null=True)
    status = models.CharField(max_length=20)
    accepts_song_requests = models.BooleanField()

    class Meta:
        managed = False
        db_table = 'program'


class ProgramEpisode(models.Model):
    episode_id = models.AutoField(primary_key=True)
    schedule = models.ForeignKey('ProgramSchedule', models.DO_NOTHING)
    episode_number = models.IntegerField()
    air_date = models.DateField()
    description = models.TextField(blank=True, null=True)

    class Meta:
        managed = False
        db_table = 'program_episode'


class ProgramSchedule(models.Model):
    schedule_id = models.AutoField(primary_key=True)
    program = models.ForeignKey(Program, models.DO_NOTHING)
    radio_station = models.ForeignKey('RadioStation', models.DO_NOTHING)
    regularity = models.CharField(max_length=100)
    start_time = models.TimeField()
    end_time = models.TimeField()
    status = models.CharField(max_length=20)

    class Meta:
        managed = False
        db_table = 'program_schedule'


class RadioStation(models.Model):
    radio_station_id = models.AutoField(primary_key=True)
    frequency_mhz = models.DecimalField(max_digits=4, decimal_places=1)
    address = models.CharField(max_length=255)
    status = models.CharField(max_length=20)

    class Meta:
        managed = False
        db_table = 'radio_station'


class SongRequest(models.Model):
    song_request_id = models.AutoField(primary_key=True)
    track = models.ForeignKey('Track', models.DO_NOTHING)
    listener = models.ForeignKey(Listener, models.DO_NOTHING, blank=True, null=True)
    program = models.ForeignKey(Program, models.DO_NOTHING)
    request_comment = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField()
    fulfilled_at = models.DateTimeField(blank=True, null=True)
    status = models.CharField(max_length=20)

    class Meta:
        managed = False
        db_table = 'song_request'


class Track(models.Model):
    track_id = models.AutoField(primary_key=True)
    name = models.CharField(max_length=200)
    release_date = models.DateField(blank=True, null=True)
    duration = models.DurationField()
    status = models.CharField(max_length=20)

    class Meta:
        managed = False
        db_table = 'track'


class TrackArtist(models.Model):
    pk = models.CompositePrimaryKey('track_id', 'artist_id')
    track = models.ForeignKey(Track, models.DO_NOTHING)
    artist = models.ForeignKey(Artist, models.DO_NOTHING)

    class Meta:
        managed = False
        db_table = 'track_artist'


class TrackGenre(models.Model):
    pk = models.CompositePrimaryKey('track_id', 'genre_id')
    track = models.ForeignKey(Track, models.DO_NOTHING)
    genre = models.ForeignKey(Genre, models.DO_NOTHING)

    class Meta:
        managed = False
        db_table = 'track_genre'

class ProgramRating(models.Model):
    program_id = models.IntegerField(primary_key=True)
    program_name = models.CharField(max_length=150)
    request_count = models.BigIntegerField()

    class Meta:
        managed = False
        db_table = "program_rating"


class GenreRating(models.Model):
    genre_id = models.IntegerField(primary_key=True)
    genre_name = models.CharField(max_length=100)
    request_count = models.BigIntegerField()

    class Meta:
        managed = False
        db_table = "genre_rating"


class ArtistRating(models.Model):
    artist_id = models.IntegerField(primary_key=True)
    artist_name = models.CharField(max_length=200)
    request_count = models.BigIntegerField()

    class Meta:
        managed = False
        db_table = "artist_rating"


class RequestsProgram(models.Model):
    program_id = models.IntegerField(primary_key=True)
    name = models.CharField(max_length=150)
    status = models.CharField(max_length=20)
    description = models.TextField(null=True, blank=True)
    accepts_song_requests = models.BooleanField()

    class Meta:
        managed = False
        db_table = "requests_programs"


class ActiveMusicProgramCascaded(models.Model):
    program_id = models.IntegerField(primary_key=True)
    name = models.CharField(max_length=150)
    description = models.TextField(null=True, blank=True)
    status = models.CharField(max_length=20)
    accepts_song_requests = models.BooleanField()

    class Meta:
        managed = False
        db_table = "active_music_programs_cascaded"