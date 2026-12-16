from rest_framework import serializers

from ..models import Program, ProgramSchedule, RadioStation


class ProgramScheduleSerializer(serializers.ModelSerializer):
    program_id = serializers.PrimaryKeyRelatedField(
        source="program",
        queryset=Program.objects.all(),
    )
    program_name = serializers.CharField(source="program.name", read_only=True)
    radio_station_id = serializers.PrimaryKeyRelatedField(
        source="radio_station",
        queryset=RadioStation.objects.all(),
    )
    station_address = serializers.CharField(
        source="radio_station.address",
        read_only=True,
    )
    station_frequency_mhz = serializers.DecimalField(
        source="radio_station.frequency_mhz",
        max_digits=4,
        decimal_places=1,
        read_only=True,
    )

    class Meta:
        model = ProgramSchedule
        fields = (
            "schedule_id",
            "program_id",
            "program_name",
            "radio_station_id",
            "station_address",
            "station_frequency_mhz",
            "regularity",
            "start_time",
            "end_time",
            "status",
        )
