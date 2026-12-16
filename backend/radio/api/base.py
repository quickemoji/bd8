from django.db import IntegrityError, transaction
from rest_framework import status
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet

from .pagination import CatalogPagination


class SafeDeleteModelViewSet(ModelViewSet):
    pagination_class = CatalogPagination

    def get_delete_error(self, instance):
        return None

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        delete_error = self.get_delete_error(instance)
        if delete_error:
            return Response(
                {"detail": delete_error},
                status=status.HTTP_409_CONFLICT,
            )

        try:
            with transaction.atomic():
                self.perform_destroy(instance)
        except IntegrityError:
            return Response(
                {
                    "detail": (
                        "Невозможно удалить запись: она используется "
                        "в других данных."
                    )
                },
                status=status.HTTP_409_CONFLICT,
            )

        return Response(status=status.HTTP_204_NO_CONTENT)
