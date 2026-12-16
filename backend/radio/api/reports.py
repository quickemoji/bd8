from django.shortcuts import get_object_or_404
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response
from rest_framework.views import APIView

from ..models import Program, ProgramEpisode
from ..serializers import ProgramSerializer, TrackSerializer
from ..serializers.reports import (
    EpisodeHostsParamsSerializer,
    ProgramTracksParamsSerializer,
    RequestsByStatusParamsSerializer,
    StationProgramsParamsSerializer,
    TracksByGenreParamsSerializer,
)
from ..services import reports
from .pagination import CatalogPagination


class ReportAPIView(APIView):
    permission_classes = [IsAdminUser]
    params_serializer_class = None

    def get_params(self, request):
        serializer = self.params_serializer_class(data=request.query_params)
        serializer.is_valid(raise_exception=True)
        return serializer.validated_data

    def paginated_response(self, request, total, fetch_page, serializer_class):
        paginator = CatalogPagination()
        paginator.paginate_queryset(range(total), request, view=self)
        offset = paginator.page.start_index() - 1
        limit = paginator.page.paginator.per_page
        records = fetch_page(limit, offset)
        data = serializer_class(records, many=True).data
        return paginator.get_paginated_response(data)


class RequestsByStatusReportView(ReportAPIView):
    params_serializer_class = RequestsByStatusParamsSerializer

    def get(self, request):
        params = self.get_params(request)
        program = get_object_or_404(
            Program.objects.only("name"),
            pk=params["program_id"],
        )
        requests_count = reports.count_requests(
            params["program_id"],
            params["start_date"],
            params["end_date"],
            params["status"],
        )
        return Response(
            {
                "program_name": program.name,
                "start_date": params["start_date"],
                "end_date": params["end_date"],
                "status": params["status"],
                "requests_count": requests_count,
            }
        )


class TracksByGenreReportView(ReportAPIView):
    params_serializer_class = TracksByGenreParamsSerializer

    def get(self, request):
        params = self.get_params(request)
        total = reports.count_tracks_by_genre(params["genre_id"])
        return self.paginated_response(
            request,
            total,
            lambda limit, offset: reports.get_tracks_by_genre(
                params["genre_id"],
                limit,
                offset,
            ),
            TrackSerializer,
        )


class ProgramTracksReportView(ReportAPIView):
    params_serializer_class = ProgramTracksParamsSerializer

    def get(self, request):
        params = self.get_params(request)
        program = get_object_or_404(
            Program.objects.only("name"),
            pk=params["program_id"],
        )
        tracks_count = reports.count_program_tracks(
            params["program_id"],
            params["start_date"],
            params["end_date"],
        )
        return Response(
            {
                "program_name": program.name,
                "start_date": params["start_date"],
                "end_date": params["end_date"],
                "tracks_count": tracks_count,
            }
        )


class EpisodeHostsReportView(ReportAPIView):
    params_serializer_class = EpisodeHostsParamsSerializer

    def get(self, request):
        params = self.get_params(request)
        episode = get_object_or_404(
            ProgramEpisode.objects.select_related("schedule__program"),
            pk=params["episode_id"],
        )
        return Response(
            {
                "program_name": episode.schedule.program.name,
                "episode_number": episode.episode_number,
                "air_date": episode.air_date,
                "hosts": reports.get_episode_hosts(params["episode_id"]),
            }
        )


class StationProgramsReportView(ReportAPIView):
    params_serializer_class = StationProgramsParamsSerializer

    def get(self, request):
        params = self.get_params(request)
        total = reports.count_station_programs(params["radio_station_id"])
        return self.paginated_response(
            request,
            total,
            lambda limit, offset: reports.get_station_programs(
                params["radio_station_id"],
                limit,
                offset,
            ),
            ProgramSerializer,
        )
