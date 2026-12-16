from rest_framework import filters

from ..models import Program
from ..permissions import IsAdminOrReadOnly
from ..serializers import ProgramSerializer
from .base import SafeDeleteModelViewSet


class ProgramViewSet(SafeDeleteModelViewSet):
    serializer_class = ProgramSerializer
    permission_classes = [IsAdminOrReadOnly]
    filter_backends = [filters.SearchFilter]
    search_fields = ["name"]

    def get_queryset(self):
        queryset = Program.objects.all()
        if self.request.query_params.get("accepts_song_requests") == "true":
            queryset = queryset.filter(accepts_song_requests=True)
        return queryset
