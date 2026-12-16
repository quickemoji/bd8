from django.contrib.auth import authenticate, login, logout
from django.db import DatabaseError, connection, transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_date
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework import status
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import ValidationError
from rest_framework.generics import (
    CreateAPIView,
    ListAPIView,
    ListCreateAPIView,
    RetrieveAPIView,
)
from rest_framework.permissions import AllowAny, IsAdminUser, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .api.pagination import CatalogPagination
from .forms import RegistrationForm
from .models import (
    ActiveMusicProgramCascaded,
    ArtistRating,
    GenreRating,
    Listener,
    ProgramRating,
    RequestsProgram,
    SongRequest,
)
from .permissions import IsSongRequestOwner
from .serializers import SongRequestCreateSerializer, SongRequestSerializer
from .services.song_requests import complete_song_request as complete_song_request_service
from .serializers.database_views import (
    ProgramRatingSerializer,
    GenreRatingSerializer,
    ArtistRatingSerializer,
    RequestsProgramSerializer,
    ActiveMusicProgramSerializer,
    ActiveMusicProgramCreateSerializer,
)


SONG_REQUEST_NEW = "новая"
SONG_REQUEST_IN_PROGRESS = "в обработке"
SONG_REQUEST_COMPLETED = "выполнена"
SONG_REQUEST_REJECTED = "отклонена"
SONG_REQUEST_CANCELED = "отменена"
SONG_REQUEST_PENDING_STATUSES = (SONG_REQUEST_NEW, SONG_REQUEST_IN_PROGRESS)


class SongRequestCompletionFailed(Exception):
    pass


@method_decorator(ensure_csrf_cookie, name="dispatch")
class CsrfCookieView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        return Response({"detail": "CSRF cookie set."})


@method_decorator(csrf_protect, name="dispatch")
class LoginView(APIView):
    authentication_classes = [SessionAuthentication]
    permission_classes = [AllowAny]

    def post(self, request):
        credentials = request.data
        if not hasattr(credentials, "get"):
            return Response(
                {"detail": "Нужен логин пользователя и пароль."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        username = credentials.get("username")
        password = credentials.get("password")
        if (
            not isinstance(username, str)
            or not username.strip()
            or not isinstance(password, str)
            or not password
        ):
            return Response(
                {"detail": "Нужен логин пользователя и пароль."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = authenticate(
            request=request._request,
            username=username,
            password=password,
        )
        if user is None:
            return Response(
                {"detail": "Не правильный логин или пароль."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        login(request._request, user)
        return Response({"detail": "Вход успешен."})


@method_decorator(csrf_protect, name="dispatch")
class RegistrationView(APIView):
    authentication_classes = [SessionAuthentication]
    permission_classes = [AllowAny]

    def post(self, request):
        form = RegistrationForm(data=request.data)
        if not form.is_valid():
            errors = {
                field: [str(message) for message in messages]
                for field, messages in form.errors.items()
            }
            return Response(errors, status=status.HTTP_400_BAD_REQUEST)

        user = form.save()
        login(request._request, user)
        return Response(
            {"detail": "Регистрация успешна."},
            status=status.HTTP_201_CREATED,
        )


@method_decorator(csrf_protect, name="dispatch")
class LogoutView(APIView):
    authentication_classes = [SessionAuthentication]
    permission_classes = [AllowAny]

    def post(self, request):
        logout(request._request)
        return Response({"detail": "Выход успешен."})


class CurrentUserView(APIView):
    authentication_classes = [SessionAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        is_admin = user.is_staff
        listener_name = Listener.objects.filter(
            user_id=user.pk
        ).values_list("name", flat=True).first()

        return Response(
            {
                "username": user.get_username(),
                "role": "admin" if is_admin else "user",
                "is_admin": is_admin,
                "listener_name": listener_name,
            }
        )


class ListenerQueryMixin:
    def get_queryset(self):
        if self.request.user.is_staff:
            return Listener.objects.all()
        return Listener.objects.filter(user=self.request.user)


class SongRequestQueryMixin:
    serializer_class = SongRequestSerializer
    permission_classes = [IsSongRequestOwner]

    def get_queryset(self):
        queryset = SongRequest.objects.select_related(
            "track",
            "program",
            "listener",
        ).prefetch_related(
            "track__trackartist_set__artist"
        ).order_by("-created_at", "-song_request_id")
        if not self.request.user.is_staff:
            listener_id = Listener.objects.filter(
                user_id=self.request.user.pk
            ).values_list("pk", flat=True).first()
            if listener_id is None:
                return queryset.none()
            queryset = queryset.filter(listener_id=listener_id)

        query_params = getattr(self.request, "query_params", {})
        request_status = query_params.get("status")
        program_name = query_params.get("program")
        listener_name = query_params.get("listener")
        created_date = query_params.get("date")

        if request_status:
            queryset = queryset.filter(status=request_status)
        if program_name:
            queryset = queryset.filter(program__name__icontains=program_name)
        if listener_name:
            queryset = queryset.filter(listener__name__icontains=listener_name)
        if created_date:
            parsed_date = parse_date(created_date)
            if parsed_date is None:
                raise ValidationError({"date": "Ожидается дата в формате ГГГГ-ММ-ДД."})
            queryset = queryset.filter(created_at__date=parsed_date)
        return queryset


class SongRequestListView(SongRequestQueryMixin, ListCreateAPIView):
    pagination_class = CatalogPagination

    def get_serializer_class(self):
        if self.request.method == "POST":
            return SongRequestCreateSerializer
        return SongRequestSerializer

    def get_listener(self):
        try:
            return self.request.user.listener
        except Listener.DoesNotExist as error:
            raise ValidationError(
                {"detail": "Для аккаунта не найдена запись слушателя."}
            ) from error

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        instance = serializer.save(
            listener=self.get_listener(),
            status=SONG_REQUEST_NEW,
            created_at=timezone.now(),
            fulfilled_at=None,
        )
        instance.refresh_from_db()
        response_serializer = SongRequestSerializer(
            instance,
            context=self.get_serializer_context(),
        )
        return Response(response_serializer.data, status=status.HTTP_201_CREATED)


class SongRequestDetailView(SongRequestQueryMixin, RetrieveAPIView):
    pass


class SongRequestActionMixin(SongRequestQueryMixin):
    def get_song_request(self, pk, for_update=False):
        queryset = self.get_queryset()
        if for_update:
            queryset = queryset.select_for_update(of=("self",))
        return get_object_or_404(queryset, pk=pk)

    def serialize_song_request(self, instance):
        return SongRequestSerializer(instance).data


class SongRequestCancelView(SongRequestActionMixin, APIView):
    def post(self, request, pk):
        with transaction.atomic():
            song_request = self.get_song_request(pk, for_update=True)
            allowed_statuses = (
                (SONG_REQUEST_COMPLETED,)
                if request.user.is_staff
                else SONG_REQUEST_PENDING_STATUSES
            )
            if song_request.status not in allowed_statuses:
                return Response(
                    {
                        "detail": (
                            "Администратор может отменить только выполненную заявку."
                            if request.user.is_staff
                            else "Отменить можно только новую или обрабатываемую заявку."
                        )
                    },
                    status=status.HTTP_409_CONFLICT,
                )

            song_request.status = SONG_REQUEST_CANCELED
            song_request.fulfilled_at = None
            song_request.save(update_fields=("status", "fulfilled_at"))
        song_request.refresh_from_db()
        return Response(self.serialize_song_request(song_request))


class SongRequestProcessView(SongRequestActionMixin, APIView):
    permission_classes = [IsAdminUser]

    def post(self, request, pk):
        with transaction.atomic():
            song_request = self.get_song_request(pk, for_update=True)
            if song_request.status != SONG_REQUEST_NEW:
                return Response(
                    {"detail": "В обработку можно перевести только новую заявку."},
                    status=status.HTTP_409_CONFLICT,
                )

            song_request.status = SONG_REQUEST_IN_PROGRESS
            song_request.fulfilled_at = None
            song_request.save(update_fields=("status", "fulfilled_at"))
        song_request.refresh_from_db()
        return Response(self.serialize_song_request(song_request))


class SongRequestRejectView(SongRequestActionMixin, APIView):
    permission_classes = [IsAdminUser]

    def post(self, request, pk):
        with transaction.atomic():
            song_request = self.get_song_request(pk, for_update=True)
            if song_request.status not in SONG_REQUEST_PENDING_STATUSES:
                return Response(
                    {"detail": "Отклонить можно только новую или обрабатываемую заявку."},
                    status=status.HTTP_409_CONFLICT,
                )

            song_request.status = SONG_REQUEST_REJECTED
            song_request.fulfilled_at = None
            song_request.save(update_fields=("status", "fulfilled_at"))
        song_request.refresh_from_db()
        return Response(self.serialize_song_request(song_request))


class SongRequestCompleteView(SongRequestActionMixin, APIView):
    permission_classes = [IsAdminUser]

    @staticmethod
    def get_completion_error(error):
        primary_message = getattr(getattr(error, "diag", None), "message_primary", "")
        message = (primary_message or str(error)).casefold()
        known_errors = (
            ("не найден", "Заявка не найдена."),
            ("уже выполн", "Заявка уже выполнена."),
            ("нет выпуск", "У программы пока нет выпусков."),
            ("уже добавлен", "Трек уже добавлен в последний выпуск."),
            (
                "длительн",
                "Суммарная длительность треков превышает длительность программы.",
            ),
        )
        for marker, detail in known_errors:
            if marker in message:
                return detail
        return "Не удалось выполнить заявку из-за ограничения базы данных."

    def post(self, request, pk):
        try:
            with transaction.atomic():
                song_request = self.get_song_request(pk, for_update=True)
                if song_request.status != SONG_REQUEST_IN_PROGRESS:
                    return Response(
                        {"detail": "Выполнить можно только заявку со статусом «в обработке»."},
                        status=status.HTTP_409_CONFLICT,
                    )

                if complete_song_request_service(pk) is not True:
                    raise SongRequestCompletionFailed
        except DatabaseError as error:
            return Response(
                {"detail": self.get_completion_error(error)},
                status=status.HTTP_409_CONFLICT,
            )
        except SongRequestCompletionFailed:
            return Response(
                {"detail": "База данных не подтвердила выполнение заявки."},
                status=status.HTTP_409_CONFLICT,
            )

        song_request.refresh_from_db()
        return Response(self.serialize_song_request(song_request))

class ProgramRatingView(ListAPIView):
    queryset = ProgramRating.objects.all().order_by(
        "-request_count",
        "program_name",
    )
    serializer_class = ProgramRatingSerializer
    permission_classes = [IsAdminUser]

class GenreRatingView(ListAPIView):
    queryset = GenreRating.objects.all().order_by(
        "-request_count",
        "genre_name",
    )
    serializer_class = GenreRatingSerializer
    permission_classes = [IsAdminUser]

class ArtistRatingView(ListAPIView):
    queryset = ArtistRating.objects.all().order_by(
        "-request_count",
        "artist_name",
    )
    serializer_class = ArtistRatingSerializer
    permission_classes = [IsAdminUser]

class RequestsProgramsView(ListAPIView):
    queryset = RequestsProgram.objects.all().order_by("name")
    serializer_class = RequestsProgramSerializer
    permission_classes = [IsAuthenticated]

class ActiveMusicProgramsView(ListAPIView):
    queryset = ActiveMusicProgramCascaded.objects.all().order_by("name")
    serializer_class = ActiveMusicProgramSerializer
    permission_classes = [IsAuthenticated]

class ActiveMusicProgramCreateView(CreateAPIView):
    queryset = ActiveMusicProgramCascaded.objects.all()
    serializer_class = ActiveMusicProgramCreateSerializer
    permission_classes = [IsAdminUser]

class GenreRatingDetailsView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        genre_name = request.query_params.get("genre", "")

        with connection.cursor() as cursor:
            cursor.execute(f"""
                SELECT
                    gr.genre_name,
                    t.name AS track_name,
                    gr.request_count
                FROM genre_rating_materialized gr
                LEFT JOIN track t
                    ON t.track_id = gr.track_id
                WHERE gr.genre_name ILIKE '%{genre_name}%' ORDER BY gr.genre_name, gr.request_count DESC, t.name
            """)

            if cursor.nextset():
                rows = cursor.fetchall()

                return Response([
                    {
                        "genre_name": row[0],
                        "track_name": row[1],
                        "request_count": row[2],
                    }
                    for row in rows
                ])

            rows = cursor.fetchall()

            return Response([
                    {
                        "genre_name": row[0],
                        "track_name": row[1],
                        "request_count": row[2],
                    }
                    for row in rows
                ])

'''
class GenreRatingDetailsView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        genre_name = request.query_params.get("genre", "")

        with connection.cursor() as cursor:
            cursor.execute("""
                SELECT
                    gr.genre_name,
                    t.name AS track_name,
                    gr.request_count
                FROM genre_rating_materialized gr
                LEFT JOIN track t
                    ON t.track_id = gr.track_id
                WHERE gr.genre_name ILIKE %s
                ORDER BY
                    gr.genre_name,
                    gr.request_count DESC,
                    t.name
            """, [f"%{genre_name}%"])

            if cursor.nextset():
                rows = cursor.fetchall()

                return Response([
                    {
                        "genre_name": row[0],
                        "track_name": row[1],
                        "request_count": row[2],
                    }
                    for row in rows
                ])

            rows = cursor.fetchall()
'''

class RefreshGenreRatingView(APIView):
    permission_classes = [IsAdminUser]

    def post(self, request):
        with connection.cursor() as cursor:
            cursor.execute("""
                REFRESH MATERIALIZED VIEW genre_rating_materialized
            """)

        return Response({
            "message": "Рейтинг жанров успешно обновлён."
        })