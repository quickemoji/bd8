from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from ..models import (
    Artist,
    EpisodeHost,
    EpisodeTrack,
    Genre,
    Host,
    ProgramEpisode,
    Track,
    TrackArtist,
    TrackGenre,
)
from ..permissions import IsAdminOrReadOnly
from ..serializers import ArtistSerializer, GenreSerializer, HostSerializer, TrackSerializer
from ..serializers.relationships import (
    ArtistIdsSerializer,
    GenreIdsSerializer,
    HostIdsSerializer,
    TrackIdsSerializer,
)


class RelationSetView(APIView):
    permission_classes = [IsAdminOrReadOnly]
    parent_model = None
    through_model = None
    child_model = None
    parent_field = None
    child_field = None
    ids_field = None
    records_field = None
    input_serializer_class = None
    record_serializer_class = None

    def get_parent_object(self, pk):
        return get_object_or_404(self.parent_model, pk=pk)

    def get_relation_queryset(self, parent):
        return self.through_model.objects.filter(
            **{f"{self.parent_field}_id": parent.pk}
        )

    def serialize_related_records(self, records):
        return self.record_serializer_class(records, many=True).data

    def get(self, request, pk):
        parent = self.get_parent_object(pk)
        related_ids = list(
            self.get_relation_queryset(parent)
            .order_by(f"{self.child_field}_id")
            .values_list(f"{self.child_field}_id", flat=True)
        )
        records = self.child_model.objects.filter(pk__in=related_ids).order_by("pk")
        return Response(
            {
                self.ids_field: related_ids,
                self.records_field: self.serialize_related_records(records),
            }
        )

    def put(self, request, pk):
        parent = self.get_parent_object(pk)
        serializer = self.input_serializer_class(data=request.data)
        serializer.is_valid(raise_exception=True)
        related_ids = serializer.validated_data[self.ids_field]
        relation_filter = {f"{self.parent_field}_id": parent.pk}
        relation_rows = [
            self.through_model(
                **{
                    f"{self.parent_field}_id": parent.pk,
                    f"{self.child_field}_id": related_id,
                }
            )
            for related_id in related_ids
        ]

        try:
            with transaction.atomic():
                self.through_model.objects.filter(**relation_filter).delete()
                self.through_model.objects.bulk_create(relation_rows)
        except IntegrityError:
            return Response(
                {"detail": "Не удалось обновить связи. Проверьте связанные записи."},
                status=status.HTTP_409_CONFLICT,
            )

        return Response({self.ids_field: related_ids})


class EpisodeHostsView(RelationSetView):
    parent_model = ProgramEpisode
    through_model = EpisodeHost
    child_model = Host
    parent_field = "episode"
    child_field = "host"
    ids_field = "host_ids"
    records_field = "hosts"
    input_serializer_class = HostIdsSerializer
    record_serializer_class = HostSerializer


class EpisodeTracksView(RelationSetView):
    parent_model = ProgramEpisode
    through_model = EpisodeTrack
    child_model = Track
    parent_field = "episode"
    child_field = "track"
    ids_field = "track_ids"
    records_field = "tracks"
    input_serializer_class = TrackIdsSerializer
    record_serializer_class = TrackSerializer

    def serialize_related_records(self, records):
        tracks = list(records)
        serialized = self.record_serializer_class(tracks, many=True).data
        track_ids = [track.pk for track in tracks]
        artist_names = {}
        if track_ids:
            artist_links = TrackArtist.objects.filter(
                track_id__in=track_ids
            ).select_related("artist").order_by("track_id", "artist__pseudonym")
            for artist_link in artist_links:
                artist_names.setdefault(artist_link.track_id, []).append(
                    artist_link.artist.pseudonym
                )
        for track_data in serialized:
            track_data["artist_names"] = artist_names.get(track_data["track_id"], [])
        return serialized


class TrackGenresView(RelationSetView):
    parent_model = Track
    through_model = TrackGenre
    child_model = Genre
    parent_field = "track"
    child_field = "genre"
    ids_field = "genre_ids"
    records_field = "genres"
    input_serializer_class = GenreIdsSerializer
    record_serializer_class = GenreSerializer


class TrackArtistsView(RelationSetView):
    parent_model = Track
    through_model = TrackArtist
    child_model = Artist
    parent_field = "track"
    child_field = "artist"
    ids_field = "artist_ids"
    records_field = "artists"
    input_serializer_class = ArtistIdsSerializer
    record_serializer_class = ArtistSerializer
