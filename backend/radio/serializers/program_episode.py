from rest_framework import serializers

from ..models import ProgramEpisode, ProgramSchedule


class ProgramEpisodeSerializer(serializers.ModelSerializer):
    schedule_id = serializers.PrimaryKeyRelatedField(
        source="schedule",
        queryset=ProgramSchedule.objects.all(),
    )
    program_name = serializers.CharField(
        source="schedule.program.name",
        read_only=True,
    )
    station_address = serializers.CharField(
        source="schedule.radio_station.address",
        read_only=True,
    )
    schedule_start_time = serializers.TimeField(
        source="schedule.start_time",
        read_only=True,
    )
    schedule_end_time = serializers.TimeField(
        source="schedule.end_time",
        read_only=True,
    )

    class Meta:
        model = ProgramEpisode
        fields = (
            "episode_id",
            "schedule_id",
            "program_name",
            "station_address",
            "schedule_start_time",
            "schedule_end_time",
            "episode_number",
            "air_date",
            "description",
        )
