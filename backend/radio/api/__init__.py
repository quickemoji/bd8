from rest_framework.routers import DefaultRouter

from .artist import ArtistViewSet
from .episode import EpisodeViewSet
from .genre import GenreViewSet
from .host import HostViewSet
from .listener import ListenerViewSet
from .program import ProgramViewSet
from .radio_station import RadioStationViewSet
from .schedule import ScheduleViewSet
from .track import TrackViewSet

router = DefaultRouter()
work_router = DefaultRouter()
router.register("radio-stations", RadioStationViewSet, basename="radio-station")
router.register("programs", ProgramViewSet, basename="program")
router.register("hosts", HostViewSet, basename="host")
router.register("tracks", TrackViewSet, basename="track")
router.register("genres", GenreViewSet, basename="genre")
router.register("artists", ArtistViewSet, basename="artist")
router.register("listeners", ListenerViewSet, basename="listener")
work_router.register("schedules", ScheduleViewSet, basename="schedule")
work_router.register("episodes", EpisodeViewSet, basename="episode")
