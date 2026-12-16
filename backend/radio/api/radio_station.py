from rest_framework import filters

from ..models import RadioStation
from ..permissions import IsAdminOrReadOnly
from ..serializers import RadioStationSerializer
from .base import SafeDeleteModelViewSet


class RadioStationViewSet(SafeDeleteModelViewSet):
    queryset = RadioStation.objects.all()
    serializer_class = RadioStationSerializer
    permission_classes = [IsAdminOrReadOnly]
    filter_backends = [filters.SearchFilter]
    search_fields = ["address"]
