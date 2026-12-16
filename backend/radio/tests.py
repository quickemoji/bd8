import json
from contextlib import nullcontext
from datetime import date, time, timedelta
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import Mock, patch

from django.contrib.auth import get_user_model
from django.db import DatabaseError, IntegrityError
from django.db.models.signals import post_save
from django.test import Client, SimpleTestCase
from django.urls import resolve
from django.utils import timezone
from rest_framework.renderers import JSONRenderer
from rest_framework.permissions import IsAdminUser, IsAuthenticated
from rest_framework.request import Request
from rest_framework.settings import api_settings
from rest_framework.test import APIClient, APIRequestFactory, force_authenticate

from .api.pagination import CatalogPagination
from .api.artist import ArtistViewSet
from .api.episode import EpisodeViewSet, ScheduleEpisodeListView
from .api.genre import GenreViewSet
from .api.host import HostViewSet
from .api.listener import ListenerViewSet
from .api.program import ProgramViewSet
from .api.radio_station import RadioStationViewSet
from .api.reports import (
    EpisodeHostsReportView,
    ProgramTracksReportView,
    RequestsByStatusReportView,
    StationProgramsReportView,
    TracksByGenreReportView,
)
from .api.search import TrackSearchAPIView, TrackSearchPagination
from .api.relationships import (
    EpisodeHostsView,
    EpisodeTracksView,
    TrackArtistsView,
    TrackGenresView,
)
from .api.schedule import (
    ProgramScheduleListView,
    RadioStationScheduleListView,
    ScheduleViewSet,
)
from .api.track import TrackViewSet
from .models import Genre, Program, ProgramSchedule, RadioStation
from .permissions import IsAdminOrReadOnly, IsSongRequestOwner
from .serializers import (
    ArtistSerializer,
    GenreSerializer,
    HostSerializer,
    ListenerSerializer,
    ProgramEpisodeSerializer,
    ProgramSerializer,
    ProgramScheduleSerializer,
    RadioStationSerializer,
    SongRequestCreateSerializer,
    SongRequestSerializer,
    TrackSerializer,
)
from .serializers.relationships import (
    ArtistIdsSerializer,
    GenreIdsSerializer,
    HostIdsSerializer,
    TrackIdsSerializer,
)
from .serializers.reports import (
    RequestsByStatusParamsSerializer,
    TracksByGenreParamsSerializer,
)
from .serializers.search import TrackSearchSerializer
from .serializers.search_params import TrackSearchParamsSerializer
from .services.reports import count_requests
from .services.search import search_tracks
from .views import (
    CurrentUserView,
    ListenerQueryMixin,
    SongRequestCancelView,
    SongRequestCompleteView,
    SongRequestListView,
    SongRequestActionMixin,
    SongRequestProcessView,
    SongRequestRejectView,
)


class CatalogSerializerTests(SimpleTestCase):
    def test_radio_station_frequency_is_rendered_as_a_json_number(self):
        station = RadioStationSerializer(
            data={
                "frequency_mhz": 101.7,
                "address": "Main studio",
                "status": "active",
            }
        )

        self.assertTrue(station.is_valid(), station.errors)
        frequency = station.validated_data["frequency_mhz"]
        self.assertEqual(frequency, Decimal("101.7"))

        output = JSONRenderer().render(
            RadioStationSerializer(
                {
                    "radio_station_id": 1,
                    **station.validated_data,
                }
            ).data
        )
        self.assertIsInstance(json.loads(output)["frequency_mhz"], (int, float))

    def test_track_serializer_accepts_duration_and_missing_release_date(self):
        track = TrackSerializer(
            data={
                "name": "Demo",
                "release_date": None,
                "duration": "01:02:03",
                "status": "active",
            }
        )

        self.assertTrue(track.is_valid(), track.errors)
        self.assertEqual(track.validated_data["duration"], timedelta(hours=1, minutes=2, seconds=3))
        self.assertIsNone(track.validated_data["release_date"])

    def test_listener_serializer_does_not_expose_user_relation(self):
        serializer = ListenerSerializer(
            {
                "listener_id": 1,
                "name": "Listener",
                "status": "active",
                "user_id": 15,
            }
        )

        self.assertEqual(
            set(serializer.data),
            {"listener_id", "name", "status"},
        )
        self.assertNotIn("user", serializer.fields)
        self.assertNotIn("user_id", serializer.fields)

    def test_all_catalog_serializers_include_their_primary_key(self):
        expected_primary_keys = {
            ArtistSerializer: "artist_id",
            GenreSerializer: "genre_id",
            HostSerializer: "host_id",
            ListenerSerializer: "listener_id",
            ProgramSerializer: "program_id",
            RadioStationSerializer: "radio_station_id",
            TrackSerializer: "track_id",
        }

        for serializer_class, primary_key in expected_primary_keys.items():
            with self.subTest(serializer=serializer_class.__name__):
                self.assertIn(primary_key, serializer_class().fields)

    def test_genre_name_retains_model_uniqueness_validation(self):
        name_field = GenreSerializer().fields["name"]

        self.assertTrue(name_field.validators)


class ScheduleAndEpisodeSerializerTests(SimpleTestCase):
    def test_schedule_representation_includes_linked_names_and_ids(self):
        schedule = SimpleNamespace(
            schedule_id=1,
            program=SimpleNamespace(pk=2, name="Утренний эфир"),
            radio_station=SimpleNamespace(
                pk=3,
                address="Центральная улица",
                frequency_mhz=Decimal("101.5"),
            ),
            regularity="Ежедневно",
            start_time=time(8, 0),
            end_time=time(10, 0),
            status="активно",
        )

        self.assertEqual(
            ProgramScheduleSerializer(schedule).data,
            {
                "schedule_id": 1,
                "program_id": 2,
                "program_name": "Утренний эфир",
                "radio_station_id": 3,
                "station_address": "Центральная улица",
                "station_frequency_mhz": "101.5",
                "regularity": "Ежедневно",
                "start_time": "08:00:00",
                "end_time": "10:00:00",
                "status": "активно",
            },
        )

    def test_schedule_rejects_nonexistent_program_or_station_ids(self):
        serializer = ProgramScheduleSerializer(
            data={
                "program_id": 101,
                "radio_station_id": 202,
                "regularity": "Ежедневно",
                "start_time": "08:00:00",
                "end_time": "10:00:00",
                "status": "активно",
            }
        )
        program_queryset = Mock()
        program_queryset.get.side_effect = Program.DoesNotExist
        station_queryset = Mock()
        station_queryset.get.side_effect = RadioStation.DoesNotExist
        serializer.fields["program_id"].queryset = program_queryset
        serializer.fields["radio_station_id"].queryset = station_queryset

        self.assertFalse(serializer.is_valid())
        self.assertIn("program_id", serializer.errors)
        self.assertIn("radio_station_id", serializer.errors)

    def test_episode_representation_includes_schedule_id(self):
        schedule = SimpleNamespace(
            pk=1,
            program=SimpleNamespace(name="Утренний эфир"),
            radio_station=SimpleNamespace(address="Центральная улица"),
            start_time=time(8, 0),
            end_time=time(10, 0),
        )
        episode = SimpleNamespace(
            episode_id=10,
            schedule=schedule,
            episode_number=5,
            air_date=date(2026, 12, 14),
            description="Утренний выпуск",
        )

        self.assertEqual(
            ProgramEpisodeSerializer(episode).data,
            {
                "episode_id": 10,
                "schedule_id": 1,
                "program_name": "Утренний эфир",
                "station_address": "Центральная улица",
                "schedule_start_time": "08:00:00",
                "schedule_end_time": "10:00:00",
                "episode_number": 5,
                "air_date": "2026-12-14",
                "description": "Утренний выпуск",
            },
        )

    def test_episode_rejects_nonexistent_schedule_id(self):
        serializer = ProgramEpisodeSerializer(
            data={
                "schedule_id": 999,
                "episode_number": 1,
                "air_date": "2026-12-14",
                "description": "",
            }
        )
        schedule_queryset = Mock()
        schedule_queryset.get.side_effect = ProgramSchedule.DoesNotExist
        serializer.fields["schedule_id"].queryset = schedule_queryset

        self.assertFalse(serializer.is_valid())
        self.assertIn("schedule_id", serializer.errors)


class RelationIdsSerializerTests(SimpleTestCase):
    def test_all_relation_id_serializers_validate_existing_unique_ids(self):
        test_cases = (
            (HostIdsSerializer, "host_ids", "Host"),
            (TrackIdsSerializer, "track_ids", "Track"),
            (GenreIdsSerializer, "genre_ids", "Genre"),
            (ArtistIdsSerializer, "artist_ids", "Artist"),
        )

        for serializer_class, field_name, model_name in test_cases:
            with self.subTest(field=field_name), patch(
                f"radio.serializers.relationships.{model_name}.objects"
            ) as manager:
                manager.filter.return_value.values_list.return_value = [2, 4]
                serializer = serializer_class(
                    data={field_name: [2, 4]},
                )

                self.assertTrue(serializer.is_valid(), serializer.errors)
                self.assertEqual(serializer.validated_data[field_name], [2, 4])
                manager.filter.assert_called_once_with(pk__in=[2, 4])

    def test_relation_ids_reject_duplicates_and_unknown_records(self):
        with patch("radio.serializers.relationships.Host.objects") as hosts:
            duplicate_serializer = HostIdsSerializer(data={"host_ids": [2, 2]})
            self.assertFalse(duplicate_serializer.is_valid())
            self.assertIn("host_ids", duplicate_serializer.errors)
            hosts.filter.assert_not_called()

            hosts.filter.return_value.values_list.return_value = [2]
            missing_serializer = HostIdsSerializer(data={"host_ids": [2, 999]})
            self.assertFalse(missing_serializer.is_valid())
            self.assertIn("host_ids", missing_serializer.errors)


class ListenerSignalTests(SimpleTestCase):
    @patch("radio.signals.Listener.objects")
    def test_created_user_gets_active_listener(self, listener_manager):
        user = get_user_model()(
            username="ada",
            first_name="Ada",
            last_name="Lovelace",
        )
        user.pk = 123

        post_save.send(
            sender=user.__class__,
            instance=user,
            created=True,
            raw=False,
            using="default",
        )

        listener_manager.using.return_value.get_or_create.assert_called_once_with(
            user_id=123,
            defaults={"name": "Ada Lovelace", "status": "активный"},
        )

    @patch("radio.signals.Listener.objects")
    def test_raw_or_updated_user_does_not_get_listener(self, listener_manager):
        user = get_user_model()(username="ada")

        post_save.send(
            sender=user.__class__,
            instance=user,
            created=True,
            raw=True,
            using="default",
        )
        post_save.send(
            sender=user.__class__,
            instance=user,
            created=False,
            raw=False,
            using="default",
        )

        listener_manager.using.assert_not_called()


class CatalogApiTests(SimpleTestCase):
    catalog_routes = (
        ("/api/catalogs/radio-stations/", RadioStationViewSet),
        ("/api/catalogs/programs/", ProgramViewSet),
        ("/api/catalogs/hosts/", HostViewSet),
        ("/api/catalogs/tracks/", TrackViewSet),
        ("/api/catalogs/genres/", GenreViewSet),
        ("/api/catalogs/artists/", ArtistViewSet),
        ("/api/catalogs/listeners/", ListenerViewSet),
    )

    def setUp(self):
        self.client = APIClient()

    def authenticate(self, *, is_staff=False):
        user = get_user_model()(username="catalog-user", is_staff=is_staff)
        self.client.force_authenticate(user=user)
        return user

    def test_authenticated_user_can_list_every_catalog(self):
        self.authenticate()

        for path, viewset in self.catalog_routes:
            with self.subTest(path=path), patch.object(
                viewset, "get_queryset", return_value=[]
            ):
                response = self.client.get(path)

            self.assertEqual(response.status_code, 200)
            self.assertEqual(
                response.data,
                {"count": 0, "next": None, "previous": None, "results": []},
            )

    def test_catalog_lists_return_ten_records_per_page(self):
        request = Request(APIRequestFactory().get("/api/catalogs/genres/?page=2"))
        paginator = CatalogPagination()

        page = paginator.paginate_queryset(list(range(15)), request)
        response = paginator.get_paginated_response(page)

        self.assertEqual(response.data["count"], 15)
        self.assertIsNotNone(response.data["previous"])
        self.assertIsNone(response.data["next"])
        self.assertEqual(response.data["results"], [10, 11, 12, 13, 14])

    def test_anonymous_user_cannot_list_catalogs(self):
        for path, _ in self.catalog_routes:
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 403)

    def test_regular_user_cannot_mutate_any_catalog(self):
        self.authenticate()

        for path, _ in self.catalog_routes:
            detail_path = f"{path}1/"
            requests = (
                ("post", path),
                ("put", detail_path),
                ("patch", detail_path),
                ("delete", detail_path),
            )
            for method, url in requests:
                with self.subTest(method=method, url=url):
                    response = getattr(self.client, method)(url, {}, format="json")
                    self.assertEqual(response.status_code, 403)

    def test_staff_user_reaches_catalog_create_validation(self):
        self.authenticate(is_staff=True)

        response = self.client.post("/api/catalogs/hosts/", {}, format="json")

        self.assertEqual(response.status_code, 400)
        self.assertIn("full_name", response.data)

    def test_listener_list_is_filtered_for_regular_user(self):
        view = ListenerViewSet()
        user = SimpleNamespace(is_staff=False, pk=7)
        view.request = SimpleNamespace(user=user)

        with patch("radio.api.listener.Listener.objects") as listeners:
            result = view.get_queryset()

        listeners.filter.assert_called_once_with(user=user)
        listeners.all.assert_not_called()
        self.assertIs(result, listeners.filter.return_value)

    def test_staff_listener_list_includes_all_records(self):
        view = ListenerViewSet()
        view.request = SimpleNamespace(
            user=SimpleNamespace(is_staff=True, pk=7)
        )

        with patch("radio.api.listener.Listener.objects") as listeners:
            result = view.get_queryset()

        listeners.all.assert_called_once_with()
        listeners.filter.assert_not_called()
        self.assertIs(result, listeners.all.return_value)

    def test_linked_listener_cannot_be_deleted(self):
        self.authenticate(is_staff=True)
        listener = SimpleNamespace(user_id=99)

        with patch.object(ListenerViewSet, "get_object", return_value=listener):
            response = self.client.delete("/api/catalogs/listeners/1/")

        self.assertEqual(response.status_code, 409)
        self.assertIn("нельзя удалить", response.data["detail"])

    def test_delete_constraint_returns_conflict_instead_of_server_error(self):
        self.authenticate(is_staff=True)

        with patch.object(HostViewSet, "get_object", return_value=object()), patch.object(
            HostViewSet, "perform_destroy", side_effect=IntegrityError
        ), patch("radio.api.base.transaction.atomic", return_value=nullcontext()):
            response = self.client.delete("/api/catalogs/hosts/1/")

        self.assertEqual(response.status_code, 409)
        self.assertIn("используется", response.data["detail"])


class ScheduleAndEpisodeApiTests(SimpleTestCase):
    collection_routes = (
        ("/api/schedules/", ScheduleViewSet),
        ("/api/episodes/", EpisodeViewSet),
    )

    def setUp(self):
        self.client = APIClient()

    def authenticate(self, *, is_staff=False):
        user = get_user_model()(username="work-user", is_staff=is_staff)
        self.client.force_authenticate(user=user)
        return user

    def test_authenticated_user_can_list_schedules_and_episodes(self):
        self.authenticate()

        for path, viewset in self.collection_routes:
            with self.subTest(path=path), patch.object(
                viewset, "get_queryset", return_value=[]
            ):
                response = self.client.get(path)

            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.data["results"], [])
            self.assertEqual(response.data["count"], 0)

    def test_anonymous_user_cannot_list_or_search_schedules_and_episodes(self):
        for path, _ in self.collection_routes:
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 403)

    def test_regular_user_cannot_create_or_mutate_schedules_and_episodes(self):
        self.authenticate()

        for path, _ in self.collection_routes:
            for method, url in (
                ("post", path),
                ("put", f"{path}1/"),
                ("patch", f"{path}1/"),
                ("delete", f"{path}1/"),
            ):
                with self.subTest(method=method, url=url):
                    response = getattr(self.client, method)(url, {}, format="json")
                    self.assertEqual(response.status_code, 403)

    def test_staff_user_reaches_schedule_and_episode_validation(self):
        self.authenticate(is_staff=True)

        for path, expected_field in (
            ("/api/schedules/", "program_id"),
            ("/api/episodes/", "schedule_id"),
        ):
            with self.subTest(path=path):
                response = self.client.post(path, {}, format="json")
                self.assertEqual(response.status_code, 400)
                self.assertIn(expected_field, response.data)

    def test_nested_lists_are_authenticated_and_paginated(self):
        self.authenticate()
        nested_routes = (
            ("/api/programs/2/schedules/", ProgramScheduleListView),
            ("/api/radio-stations/3/schedules/", RadioStationScheduleListView),
            ("/api/schedules/1/episodes/", ScheduleEpisodeListView),
        )

        for path, view in nested_routes:
            with self.subTest(path=path), patch.object(
                view, "get_queryset", return_value=[]
            ):
                response = self.client.get(path)

            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.data["results"], [])
            self.assertEqual(response.data["count"], 0)

    def test_anonymous_user_cannot_access_nested_lists(self):
        for path, _ in (
            ("/api/programs/2/schedules/", ProgramScheduleListView),
            ("/api/radio-stations/3/schedules/", RadioStationScheduleListView),
            ("/api/schedules/1/episodes/", ScheduleEpisodeListView),
        ):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 403)

    def test_program_schedules_are_filtered_by_program_id(self):
        view = ProgramScheduleListView()
        view.kwargs = {"pk": 17}

        with patch("radio.api.schedule.ProgramSchedule.objects") as schedules:
            result = view.get_queryset()

        schedules.select_related.assert_called_once_with("program", "radio_station")
        schedules.select_related.return_value.filter.assert_called_once_with(program_id=17)
        schedules.select_related.return_value.filter.return_value.order_by.assert_called_once_with(
            "schedule_id"
        )
        self.assertIs(
            result,
            schedules.select_related.return_value.filter.return_value.order_by.return_value,
        )

    def test_station_schedules_are_filtered_by_station_id(self):
        view = RadioStationScheduleListView()
        view.kwargs = {"pk": 23}

        with patch("radio.api.schedule.ProgramSchedule.objects") as schedules:
            result = view.get_queryset()

        schedules.select_related.return_value.filter.assert_called_once_with(
            radio_station_id=23
        )
        self.assertIsNotNone(result)

    def test_schedule_episodes_are_filtered_by_schedule_id(self):
        view = ScheduleEpisodeListView()
        view.kwargs = {"pk": 31}

        with patch("radio.api.episode.ProgramEpisode.objects") as episodes:
            result = view.get_queryset()

        episodes.select_related.assert_called_once_with(
            "schedule",
            "schedule__program",
            "schedule__radio_station",
        )
        episodes.select_related.return_value.filter.assert_called_once_with(schedule_id=31)
        self.assertIsNotNone(result)


class ManyToManyRelationApiTests(SimpleTestCase):
    relation_routes = (
        ("/api/episodes/10/hosts/", EpisodeHostsView),
        ("/api/episodes/10/tracks/", EpisodeTracksView),
        ("/api/tracks/20/genres/", TrackGenresView),
        ("/api/tracks/20/artists/", TrackArtistsView),
    )

    def setUp(self):
        self.client = APIClient()

    def authenticate(self, *, is_staff=False):
        user = get_user_model()(username="relation-user", is_staff=is_staff)
        self.client.force_authenticate(user=user)
        return user

    def test_relation_endpoints_require_authentication_and_staff_for_put(self):
        for path, _ in self.relation_routes:
            with self.subTest(method="GET", path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 403)

        self.authenticate()
        for path, _ in self.relation_routes:
            with self.subTest(method="PUT", path=path):
                response = self.client.put(path, {}, format="json")
                self.assertEqual(response.status_code, 403)

    def test_get_returns_related_ids_and_serialized_records(self):
        self.authenticate()
        record = SimpleNamespace(host_id=4, full_name="Ведущий", status="активный")
        with patch.object(
            EpisodeHostsView,
            "get_parent_object",
            return_value=SimpleNamespace(pk=10),
        ), patch.object(EpisodeHostsView, "get_relation_queryset") as relations, patch(
            "radio.api.relationships.Host.objects"
        ) as hosts:
            relations.return_value.order_by.return_value.values_list.return_value = [4]
            hosts.filter.return_value.order_by.return_value = [record]
            response = self.client.get("/api/episodes/10/hosts/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.data,
            {
                "host_ids": [4],
                "hosts": [
                    {
                        "host_id": 4,
                        "full_name": "Ведущий",
                        "status": "активный",
                    }
                ],
            },
        )

    def test_episode_track_response_includes_artist_names_without_extra_track_queries(self):
        track = SimpleNamespace(
            pk=12,
            track_id=12,
            name="Композиция",
            release_date=None,
            duration=timedelta(minutes=3),
            status="доступен",
        )
        artist_link = SimpleNamespace(
            track_id=12,
            artist=SimpleNamespace(pseudonym="Исполнитель"),
        )
        with patch("radio.api.relationships.TrackArtist.objects") as track_artists:
            track_artists.filter.return_value.select_related.return_value.order_by.return_value = [
                artist_link
            ]
            records = EpisodeTracksView().serialize_related_records([track])

        self.assertEqual(records[0]["artist_names"], ["Исполнитель"])
        track_artists.filter.assert_called_once_with(track_id__in=[12])

    def test_put_replaces_relations_inside_atomic_transaction(self):
        self.authenticate(is_staff=True)

        class AtomicTracker:
            active = False

            def __enter__(self):
                self.active = True
                return self

            def __exit__(self, exc_type, exc_value, traceback):
                self.active = False
                self.exception = exc_type
                return False

        atomic_tracker = AtomicTracker()
        with patch.object(
            EpisodeHostsView,
            "get_parent_object",
            return_value=SimpleNamespace(pk=10),
        ), patch("radio.serializers.relationships.Host.objects") as hosts, patch(
            "radio.api.relationships.EpisodeHost.objects"
        ) as episode_hosts, patch(
            "radio.api.relationships.transaction.atomic",
            return_value=atomic_tracker,
        ):
            hosts.filter.return_value.values_list.return_value = [2, 4]

            def verify_bulk_create(rows):
                self.assertTrue(atomic_tracker.active)
                self.assertEqual(
                    [(row.episode_id, row.host_id) for row in rows],
                    [(10, 2), (10, 4)],
                )
                return rows

            episode_hosts.bulk_create.side_effect = verify_bulk_create
            response = self.client.put(
                "/api/episodes/10/hosts/",
                {"host_ids": [2, 4]},
                format="json",
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {"host_ids": [2, 4]})
        episode_hosts.filter.assert_called_once_with(episode_id=10)
        episode_hosts.filter.return_value.delete.assert_called_once_with()
        episode_hosts.bulk_create.assert_called_once()
        self.assertIsNone(atomic_tracker.exception)

    def test_invalid_related_id_does_not_delete_existing_relations(self):
        self.authenticate(is_staff=True)
        with patch.object(
            EpisodeHostsView,
            "get_parent_object",
            return_value=SimpleNamespace(pk=10),
        ), patch("radio.serializers.relationships.Host.objects") as hosts, patch(
            "radio.api.relationships.EpisodeHost.objects"
        ) as episode_hosts:
            hosts.filter.return_value.values_list.return_value = [2]
            response = self.client.put(
                "/api/episodes/10/hosts/",
                {"host_ids": [2, 999]},
                format="json",
            )

        self.assertEqual(response.status_code, 400)
        self.assertIn("host_ids", response.data)
        episode_hosts.filter.assert_not_called()
        episode_hosts.bulk_create.assert_not_called()

    def test_empty_id_list_clears_all_relations(self):
        self.authenticate(is_staff=True)
        with patch.object(
            EpisodeHostsView,
            "get_parent_object",
            return_value=SimpleNamespace(pk=10),
        ), patch("radio.api.relationships.EpisodeHost.objects") as episode_hosts, patch(
            "radio.api.relationships.transaction.atomic",
            return_value=nullcontext(),
        ):
            response = self.client.put(
                "/api/episodes/10/hosts/",
                {"host_ids": []},
                format="json",
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {"host_ids": []})
        episode_hosts.filter.return_value.delete.assert_called_once_with()
        episode_hosts.bulk_create.assert_called_once_with([])

    def test_integrity_error_returns_conflict_after_atomic_rollback(self):
        self.authenticate(is_staff=True)

        class AtomicTracker:
            active = False

            def __enter__(self):
                self.active = True
                return self

            def __exit__(self, exc_type, exc_value, traceback):
                self.active = False
                self.exception = exc_type
                return False

        atomic_tracker = AtomicTracker()
        with patch.object(
            EpisodeHostsView,
            "get_parent_object",
            return_value=SimpleNamespace(pk=10),
        ), patch("radio.serializers.relationships.Host.objects") as hosts, patch(
            "radio.api.relationships.EpisodeHost.objects"
        ) as episode_hosts, patch(
            "radio.api.relationships.transaction.atomic",
            return_value=atomic_tracker,
        ):
            hosts.filter.return_value.values_list.return_value = [2]

            def fail_bulk_create(rows):
                self.assertTrue(atomic_tracker.active)
                raise IntegrityError

            episode_hosts.bulk_create.side_effect = fail_bulk_create
            response = self.client.put(
                "/api/episodes/10/hosts/",
                {"host_ids": [2]},
                format="json",
            )

        self.assertEqual(response.status_code, 409)
        self.assertEqual(atomic_tracker.exception, IntegrityError)


class ReportsApiTests(SimpleTestCase):
    report_views = (
        ("/api/reports/requests-by-status/", "report-requests-by-status", RequestsByStatusReportView),
        ("/api/reports/tracks-by-genre/", "report-tracks-by-genre", TracksByGenreReportView),
        ("/api/reports/program-tracks/", "report-program-tracks", ProgramTracksReportView),
        ("/api/reports/episode-hosts/", "report-episode-hosts", EpisodeHostsReportView),
        ("/api/reports/station-programs/", "report-station-programs", StationProgramsReportView),
    )

    def test_all_report_routes_are_registered_and_admin_only(self):
        for path, route_name, view_class in self.report_views:
            with self.subTest(path=path):
                match = resolve(path)
                self.assertEqual(match.url_name, route_name)
                self.assertIs(match.func.view_class, view_class)
                self.assertIn(IsAdminUser, view_class.permission_classes)

    def test_request_report_validates_parent_dates_and_status(self):
        data = {
            "program_id": "5",
            "start_date": "2026-12-01",
            "end_date": "2026-12-14",
            "status": "в обработке",
        }
        with patch("radio.serializers.reports.Program.objects") as programs:
            programs.filter.return_value.exists.return_value = True
            serializer = RequestsByStatusParamsSerializer(data=data)

            self.assertTrue(serializer.is_valid(), serializer.errors)
            self.assertEqual(serializer.validated_data["program_id"], 5)

            reversed_dates = RequestsByStatusParamsSerializer(
                data={**data, "start_date": "2026-12-15"}
            )
            self.assertFalse(reversed_dates.is_valid())
            self.assertIn("end_date", reversed_dates.errors)

            invalid_status = RequestsByStatusParamsSerializer(
                data={**data, "status": "unknown"}
            )
            self.assertFalse(invalid_status.is_valid())
            self.assertIn("status", invalid_status.errors)

    def test_genre_report_requires_a_positive_existing_genre(self):
        with patch("radio.serializers.reports.Genre.objects") as genres:
            genres.filter.return_value.exists.return_value = True
            valid = TracksByGenreParamsSerializer(data={"genre_id": "3"})
            self.assertTrue(valid.is_valid(), valid.errors)

            invalid = TracksByGenreParamsSerializer(data={"genre_id": "0"})
            self.assertFalse(invalid.is_valid())
            genres.filter.assert_called_once_with(pk=3)

    def test_request_count_service_uses_bound_sql_parameters(self):
        start_date = date(2026, 12, 1)
        end_date = date(2026, 12, 14)

        with patch("radio.services.reports.connection") as db:
            cursor = db.cursor.return_value.__enter__.return_value
            cursor.fetchone.return_value = (24,)

            result = count_requests(5, start_date, end_date, "в обработке")

        self.assertEqual(result, 24)
        query, params = cursor.execute.call_args.args
        self.assertIn("count_program_requests_by_status(%s, %s, %s, %s)", query)
        self.assertEqual(params, [5, start_date, end_date, "в обработке"])


class TrackSearchTests(SimpleTestCase):
    def test_search_route_is_authenticated_and_returns_twenty_per_page(self):
        match = resolve("/api/search/tracks/")
        self.assertEqual(match.url_name, "track-search")
        self.assertIs(match.func.view_class, TrackSearchAPIView)
        self.assertEqual(TrackSearchAPIView.permission_classes, [IsAuthenticated])
        self.assertEqual(TrackSearchPagination.page_size, 20)

    def test_api_denies_anonymous_users_and_rejects_invalid_queries(self):
        anonymous_request = APIRequestFactory().get("/api/search/tracks/")
        anonymous_response = TrackSearchAPIView.as_view()(anonymous_request)
        self.assertEqual(anonymous_response.status_code, 403)

        invalid_request = APIRequestFactory().get(
            "/api/search/tracks/",
            {"q": "x"},
        )
        force_authenticate(
            invalid_request,
            user=SimpleNamespace(is_authenticated=True, is_staff=False, pk=7),
        )
        invalid_response = TrackSearchAPIView.as_view()(invalid_request)
        self.assertEqual(invalid_response.status_code, 400)

    def test_search_parameters_require_a_term_or_filter_and_validate_values(self):
        self.assertFalse(TrackSearchParamsSerializer(data={}).is_valid())
        self.assertFalse(
            TrackSearchParamsSerializer(data={"q": "x"}).is_valid()
        )
        self.assertFalse(
            TrackSearchParamsSerializer(data={"unknown": "value"}).is_valid()
        )
        self.assertFalse(
            TrackSearchParamsSerializer(data={"genre_id": "0"}).is_valid()
        )
        self.assertFalse(
            TrackSearchParamsSerializer(
                data={"date_from": "2026-12-15", "date_to": "2026-12-14"}
            ).is_valid()
        )
        self.assertFalse(
            TrackSearchParamsSerializer(data={"q": "rock", "page": "0"}).is_valid()
        )
        valid = TrackSearchParamsSerializer(
            data={"q": "rock", "artist_id": "4", "date_from": "2026-12-01"}
        )
        self.assertTrue(valid.is_valid(), valid.errors)

    def test_search_uses_bound_values_and_combines_related_filters(self):
        injected_text = "rock' OR 1=1 --"
        queryset = search_tracks(
            {
                "q": injected_text,
                "genre_id": 3,
                "artist_id": 7,
                "program_id": 2,
                "station_id": 5,
                "date_from": date(2026, 12, 1),
                "date_to": date(2026, 12, 14),
            }
        )
        sql, params = queryset.query.sql_with_params()

        self.assertIn("SELECT DISTINCT", sql)
        self.assertIn("ORDER BY", sql)
        self.assertNotIn(injected_text, sql)
        self.assertIn(f"%{injected_text}%", params)
        self.assertIn(3, params)
        self.assertIn(7, params)
        self.assertIn(2, params)
        self.assertIn(5, params)

    def test_serializer_returns_nested_labels_without_service_ids(self):
        episode_host = SimpleNamespace(
            host=SimpleNamespace(full_name="Иван Иванов")
        )
        episode = SimpleNamespace(
            episode_number=5,
            air_date=date(2026, 12, 14),
            schedule=SimpleNamespace(
                program_id=2,
                program=SimpleNamespace(name="Музыкальный час"),
                radio_station_id=5,
                radio_station=SimpleNamespace(address="Центральная улица"),
            ),
            episodehost_set=SimpleNamespace(all=lambda: [episode_host]),
        )
        appearance = SimpleNamespace(episode=episode)
        track = SimpleNamespace(
            track_id=11,
            name="Композиция",
            release_date=date(2024, 1, 15),
            duration=timedelta(minutes=3, seconds=45),
            status="доступен",
            trackartist_set=SimpleNamespace(
                all=lambda: [SimpleNamespace(artist=SimpleNamespace(pseudonym="Группа"))]
            ),
            trackgenre_set=SimpleNamespace(
                all=lambda: [SimpleNamespace(genre=SimpleNamespace(name="Рок"))]
            ),
            episodetrack_set=SimpleNamespace(all=lambda: [appearance]),
        )

        result = TrackSearchSerializer(
            track,
            context={
                "search_params": {
                    "program_id": 2,
                    "station_id": 5,
                    "date_from": date(2026, 12, 1),
                    "date_to": date(2026, 12, 31),
                }
            },
        ).data

        self.assertEqual(
            set(result),
            {"name", "release_date", "duration", "status", "artists", "genres", "appearances"},
        )
        self.assertEqual(result["artists"], ["Группа"])
        self.assertEqual(result["genres"], ["Рок"])
        self.assertEqual(result["appearances"][0]["hosts"], ["Иван Иванов"])
        self.assertEqual(result["appearances"][0]["station"], "Центральная улица")


class ApiPermissionTests(SimpleTestCase):
    def test_api_defaults_to_authenticated_users(self):
        self.assertEqual(api_settings.DEFAULT_PERMISSION_CLASSES, [IsAuthenticated])

    def test_catalog_permission_denies_anonymous_users(self):
        permission = IsAdminOrReadOnly()
        request = SimpleNamespace(
            user=SimpleNamespace(is_authenticated=False, is_staff=False),
            method="GET",
        )

        self.assertFalse(permission.has_permission(request, view=None))

    def test_catalog_permission_allows_authenticated_read_only_requests(self):
        permission = IsAdminOrReadOnly()
        user = SimpleNamespace(is_authenticated=True, is_staff=False)

        for method in ("GET", "HEAD", "OPTIONS"):
            with self.subTest(method=method):
                request = SimpleNamespace(user=user, method=method)
                self.assertTrue(permission.has_permission(request, view=None))

    def test_catalog_permission_restricts_write_methods_to_staff(self):
        permission = IsAdminOrReadOnly()
        user = SimpleNamespace(is_authenticated=True, is_staff=False)
        staff_user = SimpleNamespace(is_authenticated=True, is_staff=True)

        for method in ("POST", "PUT", "PATCH", "DELETE"):
            with self.subTest(method=method):
                request = SimpleNamespace(user=user, method=method)
                staff_request = SimpleNamespace(user=staff_user, method=method)
                self.assertFalse(permission.has_permission(request, view=None))
                self.assertTrue(permission.has_permission(staff_request, view=None))

    def test_listener_queryset_is_filtered_for_regular_user(self):
        view = ListenerQueryMixin()
        user = SimpleNamespace(is_staff=False, pk=7)
        view.request = SimpleNamespace(user=user)

        with patch("radio.views.Listener.objects") as listeners:
            result = view.get_queryset()

        listeners.filter.assert_called_once_with(user=user)
        listeners.all.assert_not_called()
        self.assertIs(result, listeners.filter.return_value)

    def test_staff_listener_queryset_includes_all_records(self):
        view = ListenerQueryMixin()
        view.request = SimpleNamespace(
            user=SimpleNamespace(is_staff=True, pk=7)
        )

        with patch("radio.views.Listener.objects") as listeners:
            result = view.get_queryset()

        listeners.all.assert_called_once_with()
        listeners.filter.assert_not_called()
        self.assertIs(result, listeners.all.return_value)

    def test_song_request_access_is_limited_to_its_listener_user(self):
        permission = IsSongRequestOwner()
        request = SimpleNamespace(
            user=SimpleNamespace(is_authenticated=True, pk=7)
        )
        song_request = SimpleNamespace(
            listener=SimpleNamespace(user_id=7)
        )

        self.assertTrue(permission.has_permission(request, view=None))
        self.assertTrue(
            permission.has_object_permission(request, view=None, obj=song_request)
        )

        song_request.listener.user_id = 8
        self.assertFalse(
            permission.has_object_permission(request, view=None, obj=song_request)
        )

    def test_staff_user_can_pass_song_request_object_permission(self):
        permission = IsSongRequestOwner()
        request = SimpleNamespace(
            user=SimpleNamespace(is_authenticated=True, is_staff=True, pk=7)
        )
        song_request = SimpleNamespace(
            listener=SimpleNamespace(user_id=8)
        )

        self.assertTrue(
            permission.has_object_permission(request, view=None, obj=song_request)
        )

    def test_song_request_list_is_filtered_to_current_listener(self):
        view = SongRequestListView()
        view.request = SimpleNamespace(
            user=SimpleNamespace(is_authenticated=True, is_staff=False, pk=7)
        )

        with patch("radio.views.SongRequest.objects") as requests, patch(
            "radio.views.Listener.objects"
        ) as listeners:
            queryset = (
                requests.select_related.return_value
                .prefetch_related.return_value
                .order_by.return_value
            )
            listeners.filter.return_value.values_list.return_value.first.return_value = 31

            result = view.get_queryset()

        requests.select_related.assert_called_once_with("track", "program", "listener")
        requests.select_related.return_value.prefetch_related.assert_called_once_with(
            "track__trackartist_set__artist"
        )
        requests.select_related.return_value.prefetch_related.return_value.order_by.assert_called_once_with(
            "-created_at",
            "-song_request_id",
        )
        queryset.filter.assert_called_once_with(listener_id=31)
        self.assertIs(result, queryset.filter.return_value)

    def test_song_request_list_is_empty_when_user_has_no_listener(self):
        view = SongRequestListView()
        view.request = SimpleNamespace(
            user=SimpleNamespace(is_authenticated=True, is_staff=False, pk=7)
        )

        with patch("radio.views.SongRequest.objects") as requests, patch(
            "radio.views.Listener.objects"
        ) as listeners:
            queryset = (
                requests.select_related.return_value
                .prefetch_related.return_value
                .order_by.return_value
            )
            listeners.filter.return_value.values_list.return_value.first.return_value = None

            result = view.get_queryset()

        self.assertIs(result, queryset.none.return_value)

    def test_staff_user_can_list_all_song_requests(self):
        view = SongRequestListView()
        view.request = SimpleNamespace(
            user=SimpleNamespace(is_authenticated=True, is_staff=True, pk=7)
        )

        with patch("radio.views.SongRequest.objects") as requests, patch(
            "radio.views.Listener.objects"
        ) as listeners:
            queryset = (
                requests.select_related.return_value
                .prefetch_related.return_value
                .order_by.return_value
            )

            result = view.get_queryset()

        self.assertIs(result, queryset)
        listeners.filter.assert_not_called()

    def test_song_request_create_serializer_rejects_listener_and_status_fields(self):
        serializer = SongRequestCreateSerializer(
            data={
                "track_id": 1,
                "program_id": 2,
                "listener_id": 99,
                "status": "выполнена",
            }
        )

        self.assertFalse(serializer.is_valid())
        self.assertIn("listener_id", serializer.errors)
        self.assertIn("status", serializer.errors)

    def test_song_request_create_serializer_accepts_only_available_track_and_program(self):
        track = SimpleNamespace(status="доступен")
        program = SimpleNamespace(accepts_song_requests=True)
        serializer = SongRequestCreateSerializer(
            data={"track_id": 1, "program_id": 2, "request_comment": "Пожалуйста"}
        )
        serializer.fields["track_id"].queryset = Mock()
        serializer.fields["track_id"].queryset.get.return_value = track
        serializer.fields["program_id"].queryset = Mock()
        serializer.fields["program_id"].queryset.get.return_value = program

        self.assertTrue(serializer.is_valid(), serializer.errors)
        self.assertEqual(serializer.validated_data["track"], track)
        self.assertEqual(serializer.validated_data["program"], program)

    def test_song_request_create_serializer_rejects_unavailable_tracks(self):
        track = SimpleNamespace(status="недоступен")
        program = SimpleNamespace(accepts_song_requests=True)
        serializer = SongRequestCreateSerializer(
            data={"track_id": 1, "program_id": 2}
        )
        serializer.fields["track_id"].queryset = Mock()
        serializer.fields["track_id"].queryset.get.return_value = track
        serializer.fields["program_id"].queryset = Mock()
        serializer.fields["program_id"].queryset.get.return_value = program

        self.assertFalse(serializer.is_valid())
        self.assertIn("track_id", serializer.errors)

    def test_non_completed_request_does_not_expose_a_fulfillment_date(self):
        request = SimpleNamespace(
            song_request_id=1,
            track=SimpleNamespace(
                name="Example",
                trackartist_set=SimpleNamespace(all=lambda: []),
            ),
            program=SimpleNamespace(name="Morning"),
            listener=SimpleNamespace(name="Listener"),
            request_comment=None,
            created_at=timezone.now(),
            fulfilled_at=timezone.now(),
            status="отменена",
        )

        data = SongRequestSerializer(request).data

        self.assertIsNone(data["fulfilled_at"])

    def test_anonymous_user_cannot_access_song_request_list(self):
        request = APIRequestFactory().get("/api/song-requests/")

        response = SongRequestListView.as_view()(request)

        self.assertEqual(response.status_code, 403)

    def test_request_action_urls_are_registered(self):
        routes = {
            "/api/song-requests/1/process/": "song-request-process",
            "/api/song-requests/1/cancel/": "song-request-cancel",
            "/api/song-requests/1/reject/": "song-request-reject",
            "/api/song-requests/1/complete/": "song-request-complete",
        }

        for path, route_name in routes.items():
            with self.subTest(path=path):
                self.assertEqual(resolve(path).url_name, route_name)

    def test_admin_can_move_new_request_to_processing(self):
        request = APIRequestFactory().post("/api/song-requests/1/process/")
        force_authenticate(
            request,
            user=SimpleNamespace(is_authenticated=True, is_staff=True, pk=1),
        )
        song_request = Mock(status="новая")

        with patch.object(
            SongRequestProcessView,
            "get_song_request",
            return_value=song_request,
        ), patch.object(
            SongRequestProcessView,
            "serialize_song_request",
            return_value={"status": "в обработке"},
        ), patch(
            "radio.views.transaction.atomic",
            return_value=nullcontext(),
        ):
            response = SongRequestProcessView.as_view()(request, pk=1)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(song_request.status, "в обработке")
        song_request.save.assert_called_once_with(
            update_fields=("status", "fulfilled_at")
        )

    def test_admin_can_cancel_only_completed_requests(self):
        request = APIRequestFactory().post("/api/song-requests/1/cancel/")
        force_authenticate(
            request,
            user=SimpleNamespace(is_authenticated=True, is_staff=True, pk=1),
        )
        song_request = Mock(status="выполнена")

        with patch.object(
            SongRequestCancelView,
            "get_song_request",
            return_value=song_request,
        ), patch.object(
            SongRequestCancelView,
            "serialize_song_request",
            return_value={"status": "отменена"},
        ), patch(
            "radio.views.transaction.atomic",
            return_value=nullcontext(),
        ):
            response = SongRequestCancelView.as_view()(request, pk=1)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(song_request.status, "отменена")
        self.assertIsNone(song_request.fulfilled_at)

    def test_action_response_serialization_does_not_require_generic_api_view_context(self):
        view = SongRequestActionMixin()
        song_request = object()

        with patch("radio.views.SongRequestSerializer") as serializer_class:
            serializer_class.return_value.data = {"status": "отменена"}
            data = view.serialize_song_request(song_request)

        self.assertEqual(data, {"status": "отменена"})
        serializer_class.assert_called_once_with(song_request)

    def test_regular_user_cannot_reject_song_requests(self):
        request = APIRequestFactory().post("/api/song-requests/1/reject/")
        force_authenticate(
            request,
            user=SimpleNamespace(is_authenticated=True, is_staff=False, pk=1),
        )

        with patch.object(SongRequestRejectView, "get_song_request") as get_request:
            response = SongRequestRejectView.as_view()(request, pk=1)

        self.assertEqual(response.status_code, 403)
        get_request.assert_not_called()

    def test_admin_can_reject_a_pending_request(self):
        request = APIRequestFactory().post("/api/song-requests/1/reject/")
        force_authenticate(
            request,
            user=SimpleNamespace(is_authenticated=True, is_staff=True, pk=1),
        )
        song_request = Mock(status="новая")

        with patch.object(
            SongRequestRejectView,
            "get_song_request",
            return_value=song_request,
        ), patch.object(
            SongRequestRejectView,
            "serialize_song_request",
            return_value={"status": "отклонена"},
        ), patch(
            "radio.views.transaction.atomic",
            return_value=nullcontext(),
        ):
            response = SongRequestRejectView.as_view()(request, pk=1)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(song_request.status, "отклонена")
        song_request.save.assert_called_once_with(
            update_fields=("status", "fulfilled_at")
        )

    def test_admin_completion_calls_database_function_with_parameterized_id(self):
        request = APIRequestFactory().post("/api/song-requests/17/complete/")
        force_authenticate(
            request,
            user=SimpleNamespace(is_authenticated=True, is_staff=True, pk=1),
        )
        song_request = Mock(status="в обработке")

        with patch.object(
            SongRequestCompleteView,
            "get_song_request",
            return_value=song_request,
        ), patch.object(
            SongRequestCompleteView,
            "serialize_song_request",
            return_value={"status": "выполнена"},
        ), patch(
            "radio.views.complete_song_request_service",
            return_value=True,
        ) as complete_request, patch(
            "radio.views.transaction.atomic",
            return_value=nullcontext(),
        ):
            response = SongRequestCompleteView.as_view()(request, pk=17)

        self.assertEqual(response.status_code, 200)
        complete_request.assert_called_once_with(17)
        song_request.refresh_from_db.assert_called_once_with()

    def test_completion_database_error_is_translated_to_user_message(self):
        message = SongRequestCompleteView.get_completion_error(
            DatabaseError("Трек уже добавлен в последний выпуск")
        )

        self.assertEqual(message, "Трек уже добавлен в последний выпуск.")


class AuthApiTests(SimpleTestCase):
    def test_csrf_endpoint_sets_cookie(self):
        client = Client(enforce_csrf_checks=True)

        response = client.get("/api/auth/csrf/")

        self.assertEqual(response.status_code, 200)
        self.assertIn("csrftoken", response.cookies)

    def test_login_rejects_post_without_csrf_token(self):
        client = Client(enforce_csrf_checks=True)

        response = client.post(
            "/api/auth/login/",
            data=json.dumps({"username": "operator", "password": "secret"}),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 403)

    def test_registration_rejects_post_without_csrf_token(self):
        client = Client(enforce_csrf_checks=True)

        response = client.post(
            "/api/auth/register/",
            data=json.dumps(
                {"username": "new-user", "password1": "a-strong-password", "password2": "a-strong-password"}
            ),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 403)

    def test_registration_returns_form_validation_errors(self):
        client = Client(enforce_csrf_checks=True)
        csrf_response = client.get("/api/auth/csrf/")
        csrf_token = csrf_response.cookies["csrftoken"].value

        with patch("radio.views.RegistrationForm") as user_creation_form:
            form = user_creation_form.return_value
            form.is_valid.return_value = False
            form.errors = {"username": ["A user with that username already exists."]}

            response = client.post(
                "/api/auth/register/",
                data=json.dumps(
                    {
                        "username": "existing-user",
                        "first_name": "Ирина",
                        "password1": "a-strong-password",
                        "password2": "a-strong-password",
                    }
                ),
                content_type="application/json",
                HTTP_X_CSRFTOKEN=csrf_token,
            )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            response.json(),
            {"username": ["A user with that username already exists."]},
        )
        form.save.assert_not_called()

    def test_registration_logs_in_user_after_creating_account(self):
        client = Client(enforce_csrf_checks=True)
        csrf_response = client.get("/api/auth/csrf/")
        csrf_token = csrf_response.cookies["csrftoken"].value
        user = get_user_model()(username="new-user")
        payload = {
            "username": "new-user",
            "first_name": "Ирина",
            "password1": "a-strong-password",
            "password2": "a-strong-password",
        }

        with patch("radio.views.RegistrationForm") as user_creation_form, patch(
            "radio.views.login"
        ) as login_user:
            form = user_creation_form.return_value
            form.is_valid.return_value = True
            form.save.return_value = user

            response = client.post(
                "/api/auth/register/",
                data=json.dumps(payload),
                content_type="application/json",
                HTTP_X_CSRFTOKEN=csrf_token,
            )

        self.assertEqual(response.status_code, 201)
        user_creation_form.assert_called_once_with(data=payload)
        form.save.assert_called_once_with()
        login_user.assert_called_once_with(response.wsgi_request, user)

    @patch("radio.views.authenticate", return_value=None)
    def test_login_accepts_vite_origins_with_csrf_token(self, authenticate_user):
        for origin in ("http://localhost:5173", "http://127.0.0.1:5173"):
            client = Client(enforce_csrf_checks=True)
            csrf_response = client.get("/api/auth/csrf/")
            csrf_token = csrf_response.cookies["csrftoken"].value

            response = client.post(
                "/api/auth/login/",
                data=json.dumps({"username": "operator", "password": "secret"}),
                content_type="application/json",
                HTTP_ORIGIN=origin,
                HTTP_X_CSRFTOKEN=csrf_token,
            )

            self.assertEqual(response.status_code, 401, origin)
        authenticate_user.assert_called()

    def test_logout_rejects_post_without_csrf_token(self):
        client = Client(enforce_csrf_checks=True)

        response = client.post("/api/auth/logout/")

        self.assertEqual(response.status_code, 403)

    @patch("radio.views.login")
    @patch("radio.views.authenticate")
    def test_login_uses_django_auth_with_csrf_token(
        self, authenticate_user, login_user
    ):
        client = Client(enforce_csrf_checks=True)
        csrf_response = client.get("/api/auth/csrf/")
        csrf_token = csrf_response.cookies["csrftoken"].value
        user = get_user_model()(username="operator")
        authenticate_user.return_value = user

        response = client.post(
            "/api/auth/login/",
            data=json.dumps({"username": "operator", "password": "secret"}),
            content_type="application/json",
            HTTP_X_CSRFTOKEN=csrf_token,
        )

        self.assertEqual(response.status_code, 200)
        authenticate_user.assert_called_once()
        login_user.assert_called_once()

    def test_current_user_response_does_not_expose_identifiers(self):
        user = get_user_model()(username="operator", is_staff=False)
        user.pk = 42
        request = APIRequestFactory().get("/api/auth/me/")
        force_authenticate(request, user=user)

        with patch("radio.views.Listener.objects") as listener_manager:
            listener_manager.filter.return_value.values_list.return_value.first.return_value = (
                "Иван"
            )
            response = CurrentUserView.as_view()(request)

        self.assertEqual(
            response.data,
            {
                "username": "operator",
                "role": "user",
                "is_admin": False,
                "listener_name": "Иван",
            },
        )

    def test_current_user_requires_authentication(self):
        response = Client().get("/api/auth/me/")

        self.assertEqual(response.status_code, 403)

    def test_song_request_access_denies_anonymous_users(self):
        permission = IsSongRequestOwner()
        request = SimpleNamespace(
            user=SimpleNamespace(is_authenticated=False, pk=None)
        )
        song_request = SimpleNamespace(
            listener=SimpleNamespace(user_id=7)
        )

        self.assertFalse(permission.has_permission(request, view=None))
        self.assertFalse(
            permission.has_object_permission(request, view=None, obj=song_request)
        )
