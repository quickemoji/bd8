from django.db.models import Exists, OuterRef, Prefetch, Q

from ..models import EpisodeHost, EpisodeTrack, Track, TrackArtist, TrackGenre


def search_tracks(params):
    queryset = Track.objects.all()
    query = params.get("q")
    if query:
        appearance_matches = EpisodeTrack.objects.filter(
            track_id=OuterRef("pk")
        ).filter(
            Q(episode__schedule__program__name__icontains=query)
            | Q(episode__episodehost__host__full_name__icontains=query)
            | Q(episode__schedule__radio_station__address__icontains=query)
        )
        queryset = queryset.alias(
            _artist_matches=Exists(
                TrackArtist.objects.filter(
                    track_id=OuterRef("pk"),
                    artist__pseudonym__icontains=query,
                )
            ),
            _genre_matches=Exists(
                TrackGenre.objects.filter(
                    track_id=OuterRef("pk"),
                    genre__name__icontains=query,
                )
            ),
            _appearance_matches=Exists(appearance_matches),
        ).filter(
            Q(name__icontains=query)
            | Q(_artist_matches=True)
            | Q(_genre_matches=True)
            | Q(_appearance_matches=True)
        )

    if params.get("genre_id"):
        queryset = queryset.filter(
            Exists(
                TrackGenre.objects.filter(
                    track_id=OuterRef("pk"),
                    genre_id=params["genre_id"],
                )
            )
        )
    if params.get("artist_id"):
        queryset = queryset.filter(
            Exists(
                TrackArtist.objects.filter(
                    track_id=OuterRef("pk"),
                    artist_id=params["artist_id"],
                )
            )
        )

    matching_appearances = EpisodeTrack.objects.filter(track_id=OuterRef("pk"))
    if params.get("program_id"):
        matching_appearances = matching_appearances.filter(
            episode__schedule__program_id=params["program_id"]
        )
    if params.get("station_id"):
        matching_appearances = matching_appearances.filter(
            episode__schedule__radio_station_id=params["station_id"]
        )
    if params.get("date_from"):
        matching_appearances = matching_appearances.filter(
            episode__air_date__gte=params["date_from"]
        )
    if params.get("date_to"):
        matching_appearances = matching_appearances.filter(
            episode__air_date__lte=params["date_to"]
        )
    if any(params.get(field) for field in ("program_id", "station_id", "date_from", "date_to")):
        queryset = queryset.filter(Exists(matching_appearances))

    return (
        queryset.prefetch_related(
            Prefetch(
                "trackartist_set",
                queryset=TrackArtist.objects.select_related("artist").order_by(
                    "artist__pseudonym", "artist_id"
                ),
            ),
            Prefetch(
                "trackgenre_set",
                queryset=TrackGenre.objects.select_related("genre").order_by(
                    "genre__name", "genre_id"
                ),
            ),
            Prefetch(
                "episodetrack_set",
                queryset=EpisodeTrack.objects.select_related(
                    "episode__schedule__program",
                    "episode__schedule__radio_station",
                )
                .prefetch_related(
                    Prefetch(
                        "episode__episodehost_set",
                        queryset=EpisodeHost.objects.select_related("host").order_by(
                            "host__full_name", "host_id"
                        ),
                    )
                )
                .order_by("episode__air_date", "episode__episode_number", "episode_id"),
            ),
        )
        .distinct()
        .order_by("name", "track_id")
    )
