from rest_framework import filters

from ..models import Host
from ..permissions import IsAdminOrReadOnly
from ..serializers import HostSerializer
from .base import SafeDeleteModelViewSet


class HostViewSet(SafeDeleteModelViewSet):
    queryset = Host.objects.all()
    serializer_class = HostSerializer
    permission_classes = [IsAdminOrReadOnly]
    filter_backends = [filters.SearchFilter]
    search_fields = ["full_name"]
