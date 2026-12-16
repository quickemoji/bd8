import { useEffect, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import { useParams } from 'react-router-dom'
import RelationshipChecklist from '../components/RelationshipChecklist'
import {
  fetchRelationshipSet,
  fetchResourceRecord,
  replaceRelationshipSet,
} from '../api'
import { useAuth } from '../context/useAuth'

function getErrorMessage(error) {
  const data = error.response?.data
  if (typeof data?.detail === 'string') return data.detail
  if (data && typeof data === 'object') {
    const messages = Object.values(data)
      .flatMap((value) => (Array.isArray(value) ? value : [value]))
      .filter((value) => typeof value === 'string')
    if (messages.length) return messages.join(' ')
  }
  return 'Не удалось загрузить данные. Проверьте соединение и попробуйте ещё раз.'
}

function formatAirDate(value) {
  if (!value) return 'Дата не указана'
  const [year, month, day] = value.split('-').map(Number)
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month - 1, day))
}

function RelationshipPageState({ loading, error }) {
  if (loading) {
    return (
      <div className="requests-state" aria-live="polite">
        <span className="loading-mark" aria-hidden="true" />
        <p>Загружаем связанные данные…</p>
      </div>
    )
  }
  if (error) {
    return (
      <div className="requests-state requests-error" role="alert">
        <AlertCircle size={20} />
        <p>{error}</p>
      </div>
    )
  }
  return null
}

export function EpisodeDetailPage() {
  const { episodeId } = useParams()
  const { user } = useAuth()
  const [pageState, setPageState] = useState({
    id: null,
    data: null,
    error: '',
    isLoading: true,
  })

  useEffect(() => {
    let active = true
    Promise.all([
      fetchResourceRecord('episodes', episodeId),
      fetchRelationshipSet('episodes', episodeId, 'hosts'),
      fetchRelationshipSet('episodes', episodeId, 'tracks'),
    ])
      .then(([episode, hosts, tracks]) => {
        if (active) {
          setPageState({
            id: episodeId,
            data: { episode, hosts, tracks },
            error: '',
            isLoading: false,
          })
        }
      })
      .catch((requestError) => {
        if (active) {
          setPageState({
            id: episodeId,
            data: null,
            error: getErrorMessage(requestError),
            isLoading: false,
          })
        }
      })
    return () => {
      active = false
    }
  }, [episodeId])

  const isCurrentPage = pageState.id === episodeId
  const data = isCurrentPage ? pageState.data : null
  const error = isCurrentPage ? pageState.error : ''
  const isLoading = !isCurrentPage || pageState.isLoading

  if (isLoading || error || !data) {
    return (
      <section className="page-content">
        <RelationshipPageState loading={isLoading} error={error} />
      </section>
    )
  }

  const { episode, hosts, tracks } = data
  const scheduleTime = [episode.schedule_start_time, episode.schedule_end_time]
    .filter(Boolean)
    .map((time) => time.slice(0, 5))
    .join('–')

  return (
    <section className="page-content relationship-detail-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">КАРТОЧКА ВЫПУСКА</p>
          <h1>Выпуск №{episode.episode_number}</h1>
          <p className="page-subtitle">
            {episode.program_name} · {formatAirDate(episode.air_date)}
          </p>
        </div>
      </div>

      <div className="episode-summary-card">
        <div>
          <span>Радиостанция</span>
          <strong>{episode.station_address || '—'}</strong>
        </div>
        <div>
          <span>Время эфира</span>
          <strong>{scheduleTime || '—'}</strong>
        </div>
        <div>
          <span>Описание</span>
          <strong>{episode.description || '—'}</strong>
        </div>
      </div>

      <div className="relationship-grid">
        <RelationshipChecklist
          canEdit={user.is_admin}
          endpoint="catalogs/hosts"
          idField="host_id"
          initialRecords={hosts.hosts}
          key={`episode-${episodeId}-hosts`}
          labelFor={(host) => host.full_name}
          onSave={(hostIds) => replaceRelationshipSet(
            'episodes',
            episodeId,
            'hosts',
            { host_ids: hostIds },
          )}
          searchLabel="Найти ведущего"
          title="Ведущие выпуска"
        />
        <RelationshipChecklist
          canEdit={user.is_admin}
          endpoint="catalogs/tracks"
          idField="track_id"
          initialRecords={tracks.tracks}
          key={`episode-${episodeId}-tracks`}
          labelFor={(track) => (
            <span className="relationship-item-copy">
              <strong>{track.name}</strong>
              {track.artist_names?.length > 0 && (
                <small>{track.artist_names.join(', ')}</small>
              )}
            </span>
          )}
          onSave={(trackIds) => replaceRelationshipSet(
            'episodes',
            episodeId,
            'tracks',
            { track_ids: trackIds },
          )}
          searchLabel="Найти трек"
          title="Музыка выпуска"
        />
      </div>
    </section>
  )
}

export function TrackRelationshipsPage() {
  const { trackId } = useParams()
  const { user } = useAuth()
  const [pageState, setPageState] = useState({
    id: null,
    data: null,
    error: '',
    isLoading: true,
  })

  useEffect(() => {
    let active = true
    Promise.all([
      fetchResourceRecord('catalogs/tracks', trackId),
      fetchRelationshipSet('tracks', trackId, 'genres'),
      fetchRelationshipSet('tracks', trackId, 'artists'),
    ])
      .then(([track, genres, artists]) => {
        if (active) {
          setPageState({
            id: trackId,
            data: { track, genres, artists },
            error: '',
            isLoading: false,
          })
        }
      })
      .catch((requestError) => {
        if (active) {
          setPageState({
            id: trackId,
            data: null,
            error: getErrorMessage(requestError),
            isLoading: false,
          })
        }
      })
    return () => {
      active = false
    }
  }, [trackId])

  const isCurrentPage = pageState.id === trackId
  const data = isCurrentPage ? pageState.data : null
  const error = isCurrentPage ? pageState.error : ''
  const isLoading = !isCurrentPage || pageState.isLoading

  if (isLoading || error || !data) {
    return (
      <section className="page-content">
        <RelationshipPageState loading={isLoading} error={error} />
      </section>
    )
  }

  const { track, genres, artists } = data
  return (
    <section className="page-content relationship-detail-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">КАРТОЧКА ТРЕКА</p>
          <h1>{track.name}</h1>
          <p className="page-subtitle">
            {track.duration || 'Длительность не указана'}
            {track.status ? ` · ${track.status}` : ''}
          </p>
        </div>
      </div>

      <div className="relationship-grid">
        <RelationshipChecklist
          canEdit={user.is_admin}
          endpoint="catalogs/genres"
          idField="genre_id"
          initialRecords={genres.genres}
          key={`track-${trackId}-genres`}
          labelFor={(genre) => genre.name}
          onSave={(genreIds) => replaceRelationshipSet(
            'tracks',
            trackId,
            'genres',
            { genre_ids: genreIds },
          )}
          searchLabel="Найти жанр"
          title="Жанры"
        />
        <RelationshipChecklist
          canEdit={user.is_admin}
          endpoint="catalogs/artists"
          idField="artist_id"
          initialRecords={artists.artists}
          key={`track-${trackId}-artists`}
          labelFor={(artist) => artist.pseudonym}
          onSave={(artistIds) => replaceRelationshipSet(
            'tracks',
            trackId,
            'artists',
            { artist_ids: artistIds },
          )}
          searchLabel="Найти исполнителя"
          title="Исполнители"
        />
      </div>
      <p className="relationship-view-hint">
        {user.is_admin
          ? 'Отметьте нужные значения и сохраните каждую связь.'
          : 'Связи доступны только для просмотра.'}
      </p>
    </section>
  )
}
