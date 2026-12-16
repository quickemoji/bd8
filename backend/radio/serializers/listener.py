from rest_framework import serializers

from ..models import Listener


class ListenerSerializer(serializers.ModelSerializer):
    class Meta:
        model = Listener
        fields = (
            "listener_id",
            "name",
            "status",
        )
