from rest_framework import serializers

from ..models import (
    ProgramRating,
    GenreRating,
    ArtistRating,
    RequestsProgram,
    ActiveMusicProgramCascaded,
)


class ProgramRatingSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProgramRating
        fields = (
            "program_id",
            "program_name",
            "request_count",
        )


class GenreRatingSerializer(serializers.ModelSerializer):
    class Meta:
        model = GenreRating
        fields = (
            "genre_id",
            "genre_name",
            "request_count",
        )


class ArtistRatingSerializer(serializers.ModelSerializer):
    class Meta:
        model = ArtistRating
        fields = (
            "artist_id",
            "artist_name",
            "request_count",
        )


class RequestsProgramSerializer(serializers.ModelSerializer):
    class Meta:
        model = RequestsProgram
        fields = (
            "program_id",
            "name",
            "status",
            "description",
            "accepts_song_requests",
        )


class ActiveMusicProgramSerializer(serializers.ModelSerializer):
    class Meta:
        model = ActiveMusicProgramCascaded
        fields = (
            "program_id",
            "name",
            "description",
            "status",
            "accepts_song_requests",
        )


class ActiveMusicProgramCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = ActiveMusicProgramCascaded
        fields = (
            "name",
            "description",
        )

    def create(self, validated_data):
        return ActiveMusicProgramCascaded.objects.create(
            name=validated_data["name"],
            description=validated_data.get("description"),
            status="активна",
            accepts_song_requests=True,
        )