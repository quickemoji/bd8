from rest_framework import filters

from ..models import Genre
from ..permissions import IsAdminOrReadOnly
from ..serializers import GenreSerializer
from .base import SafeDeleteModelViewSet


class GenreViewSet(SafeDeleteModelViewSet):
    queryset = Genre.objects.all()
    serializer_class = GenreSerializer
    permission_classes = [IsAdminOrReadOnly]
    filter_backends = [filters.SearchFilter]
    search_fields = ["name"]
