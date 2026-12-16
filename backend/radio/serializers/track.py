from rest_framework import serializers

from ..models import Track


class TrackSerializer(serializers.ModelSerializer):
    class Meta:
        model = Track
        fields = (
            "track_id",
            "name",
            "release_date",
            "duration",
            "status",
        )
