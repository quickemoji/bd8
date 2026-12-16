from rest_framework import filters

from ..models import Track
from ..permissions import IsAdminOrReadOnly
from ..serializers import TrackSerializer
from .base import SafeDeleteModelViewSet


class TrackViewSet(SafeDeleteModelViewSet):
    serializer_class = TrackSerializer
    permission_classes = [IsAdminOrReadOnly]
    filter_backends = [filters.SearchFilter]
    search_fields = ["name"]

    def get_queryset(self):
        queryset = Track.objects.all()
        if self.request.query_params.get("available") == "true":
            queryset = queryset.filter(status="доступен")
        return queryset
