from rest_framework import filters

from ..models import Artist
from ..permissions import IsAdminOrReadOnly
from ..serializers import ArtistSerializer
from .base import SafeDeleteModelViewSet


class ArtistViewSet(SafeDeleteModelViewSet):
    queryset = Artist.objects.all()
    serializer_class = ArtistSerializer
    permission_classes = [IsAdminOrReadOnly]
    filter_backends = [filters.SearchFilter]
    search_fields = ["pseudonym"]
