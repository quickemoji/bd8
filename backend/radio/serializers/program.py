from rest_framework import serializers

from ..models import Program


class ProgramSerializer(serializers.ModelSerializer):
    class Meta:
        model = Program
        fields = (
            "program_id",
            "name",
            "description",
            "status",
            "accepts_song_requests",
        )
