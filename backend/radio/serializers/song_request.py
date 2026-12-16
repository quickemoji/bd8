from rest_framework import serializers

from ..models import Program, SongRequest, Track


class SongRequestSerializer(serializers.ModelSerializer):
    track_name = serializers.CharField(source="track.name", read_only=True)
    artist_name = serializers.SerializerMethodField()
    program_name = serializers.CharField(source="program.name", read_only=True)
    listener_name = serializers.CharField(
        source="listener.name",
        read_only=True,
        allow_null=True,
    )

    def get_artist_name(self, instance):
        names = {
            relation.artist.pseudonym
            for relation in instance.track.trackartist_set.all()
        }
        return ", ".join(sorted(names))

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if instance.status != "выполнена":
            data["fulfilled_at"] = None
        return data

    class Meta:
        model = SongRequest
        fields = (
            "song_request_id",
            "track_name",
            "artist_name",
            "program_name",
            "listener_name",
            "request_comment",
            "created_at",
            "fulfilled_at",
            "status",
        )


class SongRequestCreateSerializer(serializers.ModelSerializer):
    track_id = serializers.PrimaryKeyRelatedField(
        source="track",
        queryset=Track.objects.all(),
    )
    program_id = serializers.PrimaryKeyRelatedField(
        source="program",
        queryset=Program.objects.all(),
    )
    request_comment = serializers.CharField(
        required=False,
        allow_blank=True,
        allow_null=True,
    )

    class Meta:
        model = SongRequest
        fields = ("track_id", "program_id", "request_comment")

    def to_internal_value(self, data):
        if hasattr(data, "keys"):
            unexpected_fields = set(data.keys()) - set(self.fields)
            if unexpected_fields:
                raise serializers.ValidationError(
                    {
                        field: "Это поле нельзя передавать при создании заявки."
                        for field in sorted(unexpected_fields)
                    }
                )
        return super().to_internal_value(data)

    def validate(self, attrs):
        if not attrs["program"].accepts_song_requests:
            raise serializers.ValidationError(
                {"program_id": "Эта программа не принимает заявки."}
            )
        if attrs["track"].status != "доступен":
            raise serializers.ValidationError(
                {"track_id": "Этот трек недоступен для заявки."}
            )
        return attrs
