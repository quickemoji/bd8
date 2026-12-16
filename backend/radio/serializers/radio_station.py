from rest_framework import serializers

from ..models import RadioStation


class RadioStationSerializer(serializers.ModelSerializer):
    frequency_mhz = serializers.DecimalField(
        max_digits=4,
        decimal_places=1,
        coerce_to_string=False,
    )

    class Meta:
        model = RadioStation
        fields = (
            "radio_station_id",
            "frequency_mhz",
            "address",
            "status",
        )
