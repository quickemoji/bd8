from rest_framework import serializers

from ..models import Track


class TrackAppearanceSerializer(serializers.Serializer):
    program = serializers.CharField(source="episode.schedule.program.name")
    episode_number = serializers.IntegerField(source="episode.episode_number")
    air_date = serializers.DateField(source="episode.air_date")
    station = serializers.CharField(source="episode.schedule.radio_station.address")
    hosts = serializers.SerializerMethodField()

    def get_hosts(self, appearance):
        return [
            episode_host.host.full_name
            for episode_host in appearance.episode.episodehost_set.all()
        ]


class TrackSearchSerializer(serializers.ModelSerializer):
    artists = serializers.SerializerMethodField()
    genres = serializers.SerializerMethodField()
    appearances = serializers.SerializerMethodField()

    class Meta:
        model = Track
        fields = (
            "name",
            "release_date",
            "duration",
            "status",
            "artists",
            "genres",
            "appearances",
        )

    def get_artists(self, track):
        return [
            track_artist.artist.pseudonym
            for track_artist in track.trackartist_set.all()
        ]

    def get_genres(self, track):
        return [track_genre.genre.name for track_genre in track.trackgenre_set.all()]

    def get_appearances(self, track):
        params = self.context.get("search_params", {})
        appearances = []
        for appearance in track.episodetrack_set.all():
            episode = appearance.episode
            schedule = episode.schedule
            if params.get("program_id") and schedule.program_id != params["program_id"]:
                continue
            if params.get("station_id") and schedule.radio_station_id != params["station_id"]:
                continue
            if params.get("date_from") and episode.air_date < params["date_from"]:
                continue
            if params.get("date_to") and episode.air_date > params["date_to"]:
                continue
            appearances.append(appearance)
        return TrackAppearanceSerializer(appearances, many=True, context=self.context).data
