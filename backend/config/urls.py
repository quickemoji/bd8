from django.contrib import admin
from django.urls import include, path

from radio.views import (
    CsrfCookieView,
    CurrentUserView,
    LoginView,
    LogoutView,
    RegistrationView,
    SongRequestCancelView,
    SongRequestCompleteView,
    SongRequestDetailView,
    SongRequestListView,
    SongRequestProcessView,
    SongRequestRejectView,
    ProgramRatingView,
    GenreRatingView,
    ArtistRatingView,
    RequestsProgramsView,
    ActiveMusicProgramsView,
    ActiveMusicProgramCreateView,
    GenreRatingDetailsView,
    RefreshGenreRatingView,
)
from radio.api import router as catalog_router, work_router
from radio.api.episode import ScheduleEpisodeListView
from radio.api.relationships import (
    EpisodeHostsView,
    EpisodeTracksView,
    TrackArtistsView,
    TrackGenresView,
)
from radio.api.reports import (
    EpisodeHostsReportView,
    ProgramTracksReportView,
    RequestsByStatusReportView,
    StationProgramsReportView,
    TracksByGenreReportView,
)
from radio.api.search import TrackSearchAPIView
from radio.api.schedule import ProgramScheduleListView, RadioStationScheduleListView

urlpatterns = [
    path('admin/', admin.site.urls),

    path('api/catalogs/', include(catalog_router.urls)),

    path(
        'api/programs/<int:pk>/schedules/',
        ProgramScheduleListView.as_view(),
        name='program-schedules',
    ),
    path(
        'api/radio-stations/<int:pk>/schedules/',
        RadioStationScheduleListView.as_view(),
        name='radio-station-schedules',
    ),
    path(
        'api/schedules/<int:pk>/episodes/',
        ScheduleEpisodeListView.as_view(),
        name='schedule-episodes',
    ),
    path(
        'api/episodes/<int:pk>/hosts/',
        EpisodeHostsView.as_view(),
        name='episode-hosts',
    ),
    path(
        'api/episodes/<int:pk>/tracks/',
        EpisodeTracksView.as_view(),
        name='episode-tracks',
    ),
    path(
        'api/tracks/<int:pk>/genres/',
        TrackGenresView.as_view(),
        name='track-genres',
    ),
    path(
        'api/tracks/<int:pk>/artists/',
        TrackArtistsView.as_view(),
        name='track-artists',
    ),

    path('api/search/tracks/', TrackSearchAPIView.as_view(), name='track-search'),

    path('api/', include(work_router.urls)),
    path('api/auth/csrf/', CsrfCookieView.as_view(), name='auth-csrf'),
    path('api/auth/login/', LoginView.as_view(), name='auth-login'),
    path('api/auth/register/', RegistrationView.as_view(), name='auth-register'),
    path('api/auth/logout/', LogoutView.as_view(), name='auth-logout'),
    path('api/auth/me/', CurrentUserView.as_view(), name='auth-me'),
    path(
        'api/reports/requests-by-status/',
        RequestsByStatusReportView.as_view(),
        name='report-requests-by-status',
    ),
    path(
        'api/reports/tracks-by-genre/',
        TracksByGenreReportView.as_view(),
        name='report-tracks-by-genre',
    ),
    path(
        'api/reports/program-tracks/',
        ProgramTracksReportView.as_view(),
        name='report-program-tracks',
    ),
    path(
        'api/reports/episode-hosts/',
        EpisodeHostsReportView.as_view(),
        name='report-episode-hosts',
    ),
    path(
        'api/reports/station-programs/',
        StationProgramsReportView.as_view(),
        name='report-station-programs',
    ),
    path(
        'api/reports/program-rating/',
        ProgramRatingView.as_view(),
        name='program-rating',
    ),
    path(
        'api/reports/genre-rating/',
        GenreRatingView.as_view(),
        name='genre-rating',
    ),
    path(
        'api/reports/artist-rating/',
        ArtistRatingView.as_view(),
        name='artist-rating',
    ),
    path(
        'api/reports/genre-details/',
        GenreRatingDetailsView.as_view(),
        name='genre-rating-details',
    ),
    path(
        'api/reports/genre-details/refresh/',
        RefreshGenreRatingView.as_view(),
        name='refresh-genre-rating',
    ),
    path(
        'api/views/requests-programs/',
        RequestsProgramsView.as_view(),
        name='requests-programs',
    ),
    path(
        'api/views/active-music-programs/',
        ActiveMusicProgramsView.as_view(),
        name='active-music-programs',
    ),
    path(
        'api/views/active-music-programs/create/',
        ActiveMusicProgramCreateView.as_view(),
        name='create-active-music-program',
    ),
    path('api/song-requests/', SongRequestListView.as_view(), name='song-request-list'),
    path(
        'api/song-requests/<int:pk>/',
        SongRequestDetailView.as_view(),
        name='song-request-detail',
    ),
    path(
        'api/song-requests/<int:pk>/process/',
        SongRequestProcessView.as_view(),
        name='song-request-process',
    ),
    path(
        'api/song-requests/<int:pk>/cancel/',
        SongRequestCancelView.as_view(),
        name='song-request-cancel',
    ),
    path(
        'api/song-requests/<int:pk>/reject/',
        SongRequestRejectView.as_view(),
        name='song-request-reject',
    ),
    path(
        'api/song-requests/<int:pk>/complete/',
        SongRequestCompleteView.as_view(),
        name='song-request-complete',
    ),
]