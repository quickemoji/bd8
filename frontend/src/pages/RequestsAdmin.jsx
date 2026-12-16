import { useCallback, useEffect, useState } from 'react'
import { ListMusic, Music2, Plus, RotateCw } from 'lucide-react'
import { useAuth } from '../context/useAuth'
import {
  cancelSongRequest,
  completeSongRequest,
  createSongRequest,
  fetchActiveMusicPrograms,
  fetchSongRequests,
  processSongRequest,
  rejectSongRequest,
  searchSongRequestCatalog,
} from '../api'

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('ru-RU', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date)
}

function getErrorMessage(requestError) {
  const data = requestError.response?.data
  if (typeof data?.detail === 'string') return data.detail
  if (data && typeof data === 'object') {
    const firstError = Object.values(data).flat()[0]
    if (typeof firstError === 'string') return firstError
  }
  return requestError.message || 'Не удалось выполнить запрос. Попробуйте ещё раз.'
}

function getPageData(data) {
  if (Array.isArray(data)) {
    return { results: data, count: data.length, next: null, previous: null }
  }
  if (!Array.isArray(data?.results)) {
    throw new Error('Сервер вернул заявки в неожиданном формате.')
  }
  return data
}

function getStatusClass(status) {
  if (status === 'выполнена') return 'request-status-success'
  if (['отклонена', 'отменена'].includes(status)) return 'request-status-inactive'
  return 'request-status-pending'
}

function CatalogChoice({ endpoint, label, value, onChange }) {
  const [search, setSearch] = useState('')
  const [options, setOptions] = useState([])
  const [selectedLabel, setSelectedLabel] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (endpoint !== 'programs') return

    let active = true

    const loadPrograms = async () => {
      setLoading(true)
      setError('')

      try {
        const programs = []
        let page = 1

        while (active) {
          const data = await fetchActiveMusicPrograms({ page })
          const results = Array.isArray(data) ? data : data?.results

          if (!Array.isArray(results)) {
            throw new Error('Сервер вернул программы в неожиданном формате.')
          }

          programs.push(...results)

          if (Array.isArray(data) || !data.next) break
          page += 1
        }

        if (active) setOptions(programs)
      } catch (requestError) {
        if (active) setError(getErrorMessage(requestError))
      } finally {
        if (active) setLoading(false)
      }
    }

    loadPrograms()

    return () => {
      active = false
    }
  }, [endpoint])

  useEffect(() => {
    if (endpoint === 'programs') return

    let active = true
    const timer = setTimeout(async () => {
      setLoading(true)
      setError('')

      try {
        const data = await searchSongRequestCatalog(endpoint, search, { available: 'true' })
        const results = Array.isArray(data.results) ? data.results : data
        if (active) setOptions(results)
      } catch (requestError) {
        if (active) setError(getErrorMessage(requestError))
      } finally {
        if (active) setLoading(false)
      }
    }, 250)

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [endpoint, search])

  const idField = endpoint === 'programs' ? 'program_id' : 'track_id'
  const nameField = 'name'
  const visibleOptions = endpoint === 'programs'
    ? options.filter((option) => (
        option[nameField]?.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
      ))
    : options

  return (
    <label className="request-form-field">
      <span>{label}</span>
      <input
        autoComplete="off"
        onChange={(event) => setSearch(event.target.value)}
        placeholder={`Поиск: ${label.toLowerCase()}`}
        type="search"
        value={search}
      />
      <select
        onChange={(event) => {
          const selected = visibleOptions.find((option) => String(option[idField]) === event.target.value)
          onChange(event.target.value)
          setSelectedLabel(selected?.[nameField] || '')
        }}
        required
        value={value}
      >
        <option value="">Выберите {label.toLowerCase()}</option>
        {value && !visibleOptions.some((option) => String(option[idField]) === value) && (
          <option value={value}>{selectedLabel}</option>
        )}
        {visibleOptions.map((option) => (
          <option key={option[idField]} value={option[idField]}>
            {option[nameField]}
          </option>
        ))}
      </select>
      {value && selectedLabel && <small>Выбрано: {selectedLabel}</small>}
      {loading && <small>{endpoint === 'programs' ? 'Загрузка программ…' : 'Поиск…'}</small>}
      {error && <small className="request-inline-error">{error}</small>}
    </label>
  )
}

function UserSongRequestsPage() {
  const [page, setPage] = useState(1)
  const [requests, setRequests] = useState([])
  const [count, setCount] = useState(0)
  const [hasNext, setHasNext] = useState(false)
  const [hasPrevious, setHasPrevious] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [programId, setProgramId] = useState('')
  const [trackId, setTrackId] = useState('')
  const [comment, setComment] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [busyRequestId, setBusyRequestId] = useState(null)

  const loadRequests = useCallback(async (requestedPage = page) => {
    setIsLoading(true)
    setError('')
    try {
      const data = getPageData(await fetchSongRequests({ page: requestedPage }))
      setRequests(data.results)
      setCount(data.count)
      setHasNext(Boolean(data.next))
      setHasPrevious(Boolean(data.previous))
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setIsLoading(false)
    }
  }, [page])

  useEffect(() => {
    let active = true
    fetchSongRequests({ page })
      .then((response) => {
        const data = getPageData(response)
        if (!active) return
        setRequests(data.results)
        setCount(data.count)
        setHasNext(Boolean(data.next))
        setHasPrevious(Boolean(data.previous))
        setError('')
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [page])

  const submitRequest = async (event) => {
    event.preventDefault()
    setIsSaving(true)
    setNotice('')
    setError('')
    try {
      await createSongRequest({
        track_id: Number(trackId),
        program_id: Number(programId),
        request_comment: comment,
      })
      setNotice('Заявка отправлена.')
      setShowForm(false)
      setProgramId('')
      setTrackId('')
      setComment('')
      setPage(1)
      await loadRequests(1)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setIsSaving(false)
    }
  }

  const cancelRequest = async (id) => {
    setBusyRequestId(id)
    setNotice('')
    setError('')
    try {
      const updatedRequest = await cancelSongRequest(id)
      setRequests((current) => current.map((request) => (
        request.song_request_id === id ? updatedRequest : request
      )))
      setNotice('Заявка отменена.')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setBusyRequestId(null)
    }
  }

  const firstItem = count === 0 ? 0 : (page - 1) * 10 + 1
  const lastItem = Math.min(page * 10, count)

  return (
    <section className="page-content">
      <div className="page-heading">
        <div>
          <h1>Мои заявки</h1>
          <p className="page-subtitle">Отправляйте музыкальные заявки и следите за их состоянием.</p>
        </div>
        <div className="request-heading-actions">
          <button
            className="button button-secondary refresh-button"
            disabled={isLoading}
            onClick={() => loadRequests(page)}
            type="button"
          >
            <RotateCw size={16} />
            Обновить
          </button>
          <button
            className="button button-primary"
            onClick={() => setShowForm((isShown) => !isShown)}
            type="button"
          >
            <Plus size={16} />
            Оставить заявку
          </button>
        </div>
      </div>

      {notice && <div className="catalog-notice catalog-notice-success" role="status">{notice}</div>}
      {error && <div className="catalog-notice catalog-notice-error" role="alert">{error}</div>}

      {showForm && (
        <form className="request-form-card" onSubmit={submitRequest}>
          <div className="request-form-heading">
            <div>
              <h2>Новая музыкальная заявка</h2>
              <p>Выберите доступный трек и программу, которая принимает заявки.</p>
            </div>
          </div>
          <div className="request-form-grid">
            <CatalogChoice
              endpoint="programs"
              label="Программа"
              onChange={setProgramId}
              value={programId}
            />
            <CatalogChoice
              endpoint="tracks"
              label="Трек"
              onChange={setTrackId}
              value={trackId}
            />
            <label className="request-form-field request-comment-field">
              <span>Комментарий</span>
              <textarea
                onChange={(event) => setComment(event.target.value)}
                rows="3"
                value={comment}
              />
            </label>
          </div>
          <div className="request-form-actions">
            <button
              className="button button-secondary"
              onClick={() => setShowForm(false)}
              type="button"
            >
              Закрыть
            </button>
            <button className="button button-primary" disabled={isSaving} type="submit">
              {isSaving ? 'Отправляем…' : 'Отправить заявку'}
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="requests-state" aria-live="polite">
          <span className="loading-mark" aria-hidden="true" />
          <p>Загружаем заявки…</p>
        </div>
      ) : requests.length === 0 ? (
        <div className="requests-state">
          <span className="empty-mark" aria-hidden="true"><ListMusic size={22} /></span>
          <strong>Заявок пока нет</strong>
          <p>Новые заявки появятся здесь после отправки.</p>
        </div>
      ) : (
        <div className="requests-list">
          {requests.map((request) => (
            <article className="request-card" key={request.song_request_id}>
              <div className="request-card-main">
                <div className="request-track">
                  <span className="request-track-icon" aria-hidden="true"><Music2 size={17} /></span>
                  <div>
                    <h2>{request.track_name}</h2>
                    <p
                      className="request-artist-name"
                      title={request.artist_name || 'Исполнитель не указан'}
                    >
                      {request.artist_name || 'Исполнитель не указан'}
                    </p>
                    <p>{request.program_name}</p>
                  </div>
                </div>
                <span className={`request-status ${getStatusClass(request.status)}`}>{request.status}</span>
              </div>
              {request.request_comment && <p className="request-comment">{request.request_comment}</p>}
              <div className="request-meta">
                <span>Создана {formatDate(request.created_at)}</span>
                {request.status === 'выполнена' && request.fulfilled_at && (
                  <span>Выполнена {formatDate(request.fulfilled_at)}</span>
                )}
              </div>
              {['новая', 'в обработке'].includes(request.status) && (
                <div className="request-card-actions">
                  <button
                    className="button button-secondary"
                    disabled={busyRequestId === request.song_request_id}
                    onClick={() => cancelRequest(request.song_request_id)}
                    type="button"
                  >
                    {busyRequestId === request.song_request_id ? 'Отменяем…' : 'Отменить заявку'}
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {!isLoading && count > 0 && (
        <nav aria-label="Страницы заявок" className="catalog-pagination">
          <span className="catalog-pagination-count">Показано {firstItem}–{lastItem} из {count}</span>
          <div className="catalog-pagination-controls">
            <button
              className="button button-secondary"
              disabled={!hasPrevious}
              onClick={() => {
                setIsLoading(true)
                setPage((current) => Math.max(1, current - 1))
              }}
              type="button"
            >
              Назад
            </button>
            <span>Страница {page}</span>
            <button
              className="button button-secondary"
              disabled={!hasNext}
              onClick={() => {
                setIsLoading(true)
                setPage((current) => current + 1)
              }}
              type="button"
            >
              Далее
            </button>
          </div>
        </nav>
      )}
    </section>
  )
}

const requestStatuses = ['новая', 'в обработке', 'выполнена', 'отклонена', 'отменена']

function RequestsAdminPage() {
  const [page, setPage] = useState(1)
  const [requests, setRequests] = useState([])
  const [count, setCount] = useState(0)
  const [hasNext, setHasNext] = useState(false)
  const [hasPrevious, setHasPrevious] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [busyRequestId, setBusyRequestId] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [filters, setFilters] = useState({
    status: '',
    program: '',
    listener: '',
    date: '',
  })
  const [appliedFilters, setAppliedFilters] = useState({})

  const loadRequests = useCallback(async (requestedPage = page, params = appliedFilters) => {
    setIsLoading(true)
    setError('')
    try {
      const data = await fetchSongRequests({ page: requestedPage, ...params })
      if (!Array.isArray(data.results)) {
        throw new Error('Сервер вернул заявки в неожиданном формате.')
      }
      setRequests(data.results)
      setCount(data.count)
      setHasNext(Boolean(data.next))
      setHasPrevious(Boolean(data.previous))
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setIsLoading(false)
    }
  }, [appliedFilters, page])

  useEffect(() => {
    let active = true
    fetchSongRequests({ page, ...appliedFilters })
      .then((data) => {
        if (!Array.isArray(data.results)) {
          throw new Error('Сервер вернул заявки в неожиданном формате.')
        }
        if (!active) return
        setRequests(data.results)
        setCount(data.count)
        setHasNext(Boolean(data.next))
        setHasPrevious(Boolean(data.previous))
        setError('')
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [appliedFilters, page])

  const applyFilters = (event) => {
    event.preventDefault()
    const nextFilters = Object.fromEntries(
      Object.entries(filters).filter(([, value]) => value !== ''),
    )
    setAppliedFilters(nextFilters)
    setPage(1)
  }

  const performAction = async (request, action) => {
    const id = request.song_request_id
    setBusyRequestId(id)
    setError('')
    setNotice('')
    try {
      let updatedRequest
      if (action === 'process') updatedRequest = await processSongRequest(id)
      if (action === 'complete') updatedRequest = await completeSongRequest(id)
      if (action === 'reject') updatedRequest = await rejectSongRequest(id)
      if (action === 'cancel') updatedRequest = await cancelSongRequest(id)
      setRequests((current) => current.map((item) => (
        item.song_request_id === id ? updatedRequest : item
      )))
      setNotice(
        action === 'complete'
          ? 'Заявка выполнена.'
          : action === 'reject'
            ? 'Заявка отклонена.'
            : action === 'cancel'
              ? 'Заявка отменена.'
              : 'Заявка переведена в обработку.',
      )
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setBusyRequestId(null)
    }
  }

  const firstItem = count === 0 ? 0 : (page - 1) * 10 + 1
  const lastItem = Math.min(page * 10, count)

  return (
    <section className="page-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">РАБОТА С ЭФИРОМ</p>
          <h1>Заявки слушателей</h1>
          <p className="page-subtitle">Просмотр и обработка музыкальных заявок.</p>
        </div>
        <button
          className="button button-secondary refresh-button"
          disabled={isLoading}
          onClick={() => loadRequests(page)}
          type="button"
        >
          <RotateCw size={16} />
          Обновить
        </button>
      </div>

      {notice && <div className="catalog-notice catalog-notice-success" role="status">{notice}</div>}
      {error && <div className="catalog-notice catalog-notice-error" role="alert">{error}</div>}

      <form className="request-filters" onSubmit={applyFilters}>
        <label>
          <span>Статус</span>
          <select
            onChange={(event) => setFilters({ ...filters, status: event.target.value })}
            value={filters.status}
          >
            <option value="">Все статусы</option>
            {requestStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
        <label>
          <span>Программа</span>
          <input
            onChange={(event) => setFilters({ ...filters, program: event.target.value })}
            placeholder="Название"
            value={filters.program}
          />
        </label>
        <label>
          <span>Слушатель</span>
          <input
            onChange={(event) => setFilters({ ...filters, listener: event.target.value })}
            placeholder="Имя"
            value={filters.listener}
          />
        </label>
        <label>
          <span>Дата создания</span>
          <input
            onChange={(event) => setFilters({ ...filters, date: event.target.value })}
            type="date"
            value={filters.date}
          />
        </label>
        <div className="request-filter-actions">
          <button className="button button-primary" type="submit">Применить</button>
          <button
            className="button button-secondary"
            onClick={() => {
              const clearedFilters = { status: '', program: '', listener: '', date: '' }
              setFilters(clearedFilters)
              setAppliedFilters({})
              setPage(1)
            }}
            type="button"
          >
            Сбросить
          </button>
        </div>
      </form>

      {isLoading ? (
        <div className="requests-state" aria-live="polite">
          <span className="loading-mark" aria-hidden="true" />
          <p>Загружаем заявки…</p>
        </div>
      ) : requests.length === 0 ? (
        <div className="requests-state">
          <strong>Заявок не найдено</strong>
          <p>Измените параметры фильтрации или проверьте список позже.</p>
        </div>
      ) : (
        <div className="catalog-table-card">
          <div className="catalog-table-scroll">
            <table className="catalog-table request-admin-table">
              <thead>
                <tr>
                  <th>Слушатель</th>
                  <th>Трек / исполнитель</th>
                  <th>Программа</th>
                  <th>Дата</th>
                  <th>Статус</th>
                  <th className="catalog-actions-column">Действия</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((request) => {
                  const isNew = request.status === 'новая'
                  const isProcessing = request.status === 'в обработке'
                  const isCompleted = request.status === 'выполнена'
                  const busy = busyRequestId === request.song_request_id
                  return (
                    <tr key={request.song_request_id}>
                      <td>{request.listener_name || '—'}</td>
                      <td>
                        <strong>{request.track_name}</strong>
                        <small
                          className="request-table-secondary"
                          title={request.artist_name || 'Исполнитель не указан'}
                        >
                          {request.artist_name || 'Исполнитель не указан'}
                        </small>
                      </td>
                      <td>{request.program_name}</td>
                      <td>{formatDate(request.created_at)}</td>
                      <td>
                        <span className={`request-status ${getStatusClass(request.status)}`}>
                          {request.status}
                        </span>
                      </td>
                      <td className="request-admin-actions">
                        {isNew ? (
                          <>
                            <button
                              className="button button-secondary"
                              disabled={busy}
                              onClick={() => performAction(request, 'process')}
                              type="button"
                            >
                              В обработку
                            </button>
                            <button
                              className="button button-secondary request-action-danger"
                              disabled={busy}
                              onClick={() => performAction(request, 'reject')}
                              type="button"
                            >
                              Отклонить
                            </button>
                          </>
                        ) : isProcessing ? (
                          <>
                            <button
                              className="button button-secondary"
                              disabled={busy}
                              onClick={() => performAction(request, 'complete')}
                              type="button"
                            >
                              Выполнить
                            </button>
                            <button
                              className="button button-secondary request-action-danger"
                              disabled={busy}
                              onClick={() => performAction(request, 'reject')}
                              type="button"
                            >
                              Отклонить
                            </button>
                          </>
                        ) : isCompleted ? (
                          <button
                            className="button button-secondary request-action-danger"
                            disabled={busy}
                            onClick={() => performAction(request, 'cancel')}
                            type="button"
                          >
                            Отменить
                          </button>
                        ) : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!isLoading && count > 0 && (
        <nav aria-label="Страницы заявок" className="catalog-pagination">
          <span className="catalog-pagination-count">Показано {firstItem}–{lastItem} из {count}</span>
          <div className="catalog-pagination-controls">
            <button
              className="button button-secondary"
              disabled={!hasPrevious}
              onClick={() => {
                setIsLoading(true)
                setPage((current) => Math.max(1, current - 1))
              }}
              type="button"
            >
              Назад
            </button>
            <span>Страница {page}</span>
            <button
              className="button button-secondary"
              disabled={!hasNext}
              onClick={() => {
                setIsLoading(true)
                setPage((current) => current + 1)
              }}
              type="button"
            >
              Далее
            </button>
          </div>
        </nav>
      )}
    </section>
  )
}

export default function SongRequestsPage() {
  const { user } = useAuth()

  return user?.is_admin
    ? <RequestsAdminPage />
    : <UserSongRequestsPage />
}
