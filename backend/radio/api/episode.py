from rest_framework import filters
from rest_framework.generics import ListAPIView
from rest_framework.permissions import IsAuthenticated

from ..models import ProgramEpisode
from ..permissions import IsAdminOrReadOnly
from ..serializers import ProgramEpisodeSerializer
from .base import SafeDeleteModelViewSet
from .pagination import CatalogPagination


class EpisodeViewSet(SafeDeleteModelViewSet):
    queryset = ProgramEpisode.objects.select_related(
        "schedule",
        "schedule__program",
        "schedule__radio_station",
    ).order_by("episode_id")
    serializer_class = ProgramEpisodeSerializer
    permission_classes = [IsAdminOrReadOnly]
    filter_backends = [filters.SearchFilter]
    search_fields = [
        "schedule__program__name",
        "schedule__radio_station__address",
        "description",
    ]


class ScheduleEpisodeListView(ListAPIView):
    serializer_class = ProgramEpisodeSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = CatalogPagination

    def get_queryset(self):
        return ProgramEpisode.objects.select_related(
            "schedule",
            "schedule__program",
            "schedule__radio_station",
        ).filter(schedule_id=self.kwargs["pk"]).order_by("episode_id")
