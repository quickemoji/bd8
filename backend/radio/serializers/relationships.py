from rest_framework import serializers

from ..models import Artist, Genre, Host, Track


class RelationIdsSerializer(serializers.Serializer):
    related_model = None
    ids_field = None

    def validate(self, attrs):
        ids = attrs[self.ids_field]
        if len(ids) != len(set(ids)):
            raise serializers.ValidationError(
                {self.ids_field: "Повторяющиеся идентификаторы не допускаются."}
            )

        if ids:
            existing_ids = set(
                self.related_model.objects.filter(pk__in=ids).values_list(
                    "pk",
                    flat=True,
                )
            )
            missing_ids = sorted(set(ids) - existing_ids)
            if missing_ids:
                raise serializers.ValidationError(
                    {self.ids_field: f"Записи с ID {missing_ids} не найдены."}
                )

        return attrs


class HostIdsSerializer(RelationIdsSerializer):
    host_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        allow_empty=True,
    )
    related_model = Host
    ids_field = "host_ids"


class TrackIdsSerializer(RelationIdsSerializer):
    track_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        allow_empty=True,
    )
    related_model = Track
    ids_field = "track_ids"


class GenreIdsSerializer(RelationIdsSerializer):
    genre_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        allow_empty=True,
    )
    related_model = Genre
    ids_field = "genre_ids"


class ArtistIdsSerializer(RelationIdsSerializer):
    artist_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        allow_empty=True,
    )
    related_model = Artist
    ids_field = "artist_ids"
