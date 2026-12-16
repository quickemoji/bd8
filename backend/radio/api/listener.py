from ..models import Listener
from ..permissions import IsAdminOrReadOnly
from ..serializers import ListenerSerializer
from .base import SafeDeleteModelViewSet


class ListenerViewSet(SafeDeleteModelViewSet):
    queryset = Listener.objects.all()
    serializer_class = ListenerSerializer
    permission_classes = [IsAdminOrReadOnly]

    def get_queryset(self):
        if self.request.user.is_staff:
            return Listener.objects.all()
        return Listener.objects.filter(user=self.request.user)

    def get_delete_error(self, instance):
        if instance.user_id is not None:
            return (
                "Слушателя, связанного с аккаунтом, нельзя удалить. "
                "Измените его статус."
            )
        return None
