from rest_framework.generics import ListAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.pagination import PageNumberPagination

from ..serializers.search import TrackSearchSerializer
from ..serializers.search_params import TrackSearchParamsSerializer
from ..services.search import search_tracks


class TrackSearchPagination(PageNumberPagination):
    page_size = 20


class TrackSearchAPIView(ListAPIView):
    serializer_class = TrackSearchSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = TrackSearchPagination

    def get_queryset(self):
        params_serializer = TrackSearchParamsSerializer(data=self.request.query_params)
        params_serializer.is_valid(raise_exception=True)
        self.search_params = params_serializer.validated_data
        return search_tracks(self.search_params)

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["search_params"] = getattr(self, "search_params", {})
        return context
