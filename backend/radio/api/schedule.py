from rest_framework import filters
from rest_framework.generics import ListAPIView
from rest_framework.permissions import IsAuthenticated

from ..models import ProgramSchedule
from ..permissions import IsAdminOrReadOnly
from ..serializers import ProgramScheduleSerializer
from .base import SafeDeleteModelViewSet
from .pagination import CatalogPagination


class ScheduleViewSet(SafeDeleteModelViewSet):
    queryset = ProgramSchedule.objects.select_related(
        "program",
        "radio_station",
    ).order_by("schedule_id")
    serializer_class = ProgramScheduleSerializer
    permission_classes = [IsAdminOrReadOnly]
    filter_backends = [filters.SearchFilter]
    search_fields = ["program__name", "radio_station__address", "regularity"]


class ProgramScheduleListView(ListAPIView):
    serializer_class = ProgramScheduleSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = CatalogPagination

    def get_queryset(self):
        return ProgramSchedule.objects.select_related(
            "program",
            "radio_station",
        ).filter(program_id=self.kwargs["pk"]).order_by("schedule_id")


class RadioStationScheduleListView(ListAPIView):
    serializer_class = ProgramScheduleSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = CatalogPagination

    def get_queryset(self):
        return ProgramSchedule.objects.select_related(
            "program",
            "radio_station",
        ).filter(radio_station_id=self.kwargs["pk"]).order_by("schedule_id")
