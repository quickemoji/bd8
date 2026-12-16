import { useEffect, useState } from 'react'
import { Search, RotateCcw } from 'lucide-react'
import { fetchTrackSearch, searchCatalogRecords } from '../api'

function getErrorMessage(error) {
  const data = error.response?.data
  if (typeof data?.detail === 'string') return data.detail
  if (data && typeof data === 'object') {
    const messages = Object.values(data)
      .flatMap((value) => (Array.isArray(value) ? value : [value]))
      .filter((value) => typeof value === 'string')
    if (messages.length) return messages.join(' ')
  }
  return error.message || 'Не удалось выполнить поиск.'
}

function formatDate(value) {
  if (!value) return '—'
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  return match ? `${match[3]}.${match[2]}.${match[1]}` : value
}

function formatDuration(value) {
  if (!value) return '—'
  return String(value).split(' ').pop().split('.')[0]
}

function SearchCatalogField({ endpoint, idField, label, onChange, value }) {
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState([])
  const [selectedLabel, setSelectedLabel] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(async () => {
      setIsLoading(true)
      setError('')
      try {
        const data = await searchCatalogRecords(endpoint, query.trim())
        if (active) setOptions(Array.isArray(data.results) ? data.results : data)
      } catch (requestError) {
        if (active) setError(getErrorMessage(requestError))
      } finally {
        if (active) setIsLoading(false)
      }
    }, 200)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [endpoint, query])

  const getLabel = (record) => (
    endpoint === 'artists' ? record.pseudonym : record.name || record.address
  )

  return (
    <label className="track-search-field">
      <span>{label}</span>
      <input
        autoComplete="off"
        onChange={(event) => setQuery(event.target.value)}
        placeholder={`Найти: ${label.toLowerCase()}`}
        type="search"
        value={query}
      />
      <select
        onChange={(event) => {
          const option = options.find((record) => String(record[idField]) === event.target.value)
          onChange(event.target.value)
          setSelectedLabel(option ? getLabel(option) : '')
        }}
        value={value}
      >
        <option value="">Не выбрано</option>
        {value && !options.some((record) => String(record[idField]) === value) && (
          <option value={value}>{selectedLabel || 'Выбрана запись'}</option>
        )}
        {options.map((record) => (
          <option key={record[idField]} value={record[idField]}>
            {getLabel(record)}
          </option>
        ))}
      </select>
      {isLoading && <small>Загружаем варианты…</small>}
      {error && <small className="report-field-error">{error}</small>}
    </label>
  )
}

function Appearances({ appearances }) {
  if (!appearances.length) return <span className="track-search-muted">Нет данных о выпусках</span>

  return (
    <details className="track-appearances">
      <summary>Где звучала композиция ({appearances.length})</summary>
      <div className="track-appearances-list">
        {appearances.map((appearance, index) => (
          <article key={`${appearance.episode_number}-${appearance.air_date}-${index}`}>
            <strong>{appearance.program} · выпуск №{appearance.episode_number}</strong>
            <span>{formatDate(appearance.air_date)} · {appearance.station}</span>
            <span>Ведущие: {appearance.hosts.length ? appearance.hosts.join(', ') : 'не указаны'}</span>
          </article>
        ))}
      </div>
    </details>
  )
}

export default function TrackSearchPage() {
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState({
    genre_id: '',
    artist_id: '',
    program_id: '',
    station_id: '',
    date_from: '',
    date_to: '',
  })
  const [submitted, setSubmitted] = useState(null)
  const [resetRevision, setResetRevision] = useState(0)
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')

  useEffect(() => {
    if (!submitted) return undefined

    let active = true
    fetchTrackSearch({ ...submitted, page })
      .then((data) => {
        if (active) {
          setResult(data)
          setError('')
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(getErrorMessage(requestError))
          setResult(null)
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [page, submitted])

  const setFilter = (field) => (value) => {
    setFilters((current) => ({ ...current, [field]: value }))
  }

  const submit = (event) => {
    event.preventDefault()
    setError('')
    setFormError('')

    const term = query.trim()
    if (term.length === 1) {
      setFormError('Для текстового поиска введите не менее двух символов.')
      return
    }
    if (
      !term
      && !Object.values(filters).some(Boolean)
    ) {
      setFormError('Введите запрос или выберите хотя бы один фильтр.')
      return
    }
    if (filters.date_from && filters.date_to && filters.date_from > filters.date_to) {
      setFormError('Дата «с» не может быть позже даты «по».')
      return
    }

    const params = Object.fromEntries(
      Object.entries({ q: term, ...filters }).filter(([, value]) => value),
    )
    setIsLoading(true)
    setPage(1)
    setResult(null)
    setSubmitted(params)
  }

  const reset = () => {
    setQuery('')
    setFilters({
      genre_id: '',
      artist_id: '',
      program_id: '',
      station_id: '',
      date_from: '',
      date_to: '',
    })
    setSubmitted(null)
    setPage(1)
    setResult(null)
    setIsLoading(false)
    setError('')
    setFormError('')
    setResetRevision((current) => current + 1)
  }

  const changePage = (nextPage) => {
    setIsLoading(true)
    setPage(nextPage)
  }

  return (
    <section className="page-content track-search-page">
      <div className="page-heading">
        <div>
          <h1>Поиск трека</h1>
          <p className="page-subtitle">
            Ищите композиции по названию и связанным данным о музыке и эфире.
          </p>
        </div>
      </div>

      <form className="track-search-form" onSubmit={submit}>
        <label className="track-search-field track-search-query">
          <span>Общий поиск</span>
          <input
            maxLength={100}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Трек, исполнитель, жанр, программа, ведущий или адрес"
            type="search"
            value={query}
          />
          <small>Не менее двух символов</small>
        </label>
        <div className="track-search-grid">
          <SearchCatalogField
            endpoint="genres"
            idField="genre_id"
            key={`genre-${resetRevision}`}
            label="Жанр"
            onChange={setFilter('genre_id')}
            value={filters.genre_id}
          />
          <SearchCatalogField
            endpoint="artists"
            idField="artist_id"
            key={`artist-${resetRevision}`}
            label="Исполнитель"
            onChange={setFilter('artist_id')}
            value={filters.artist_id}
          />
          <SearchCatalogField
            endpoint="programs"
            idField="program_id"
            key={`program-${resetRevision}`}
            label="Программа"
            onChange={setFilter('program_id')}
            value={filters.program_id}
          />
          <SearchCatalogField
            endpoint="radio-stations"
            idField="radio_station_id"
            key={`station-${resetRevision}`}
            label="Радиостанция"
            onChange={setFilter('station_id')}
            value={filters.station_id}
          />
          <label className="track-search-field">
            <span>Дата выпуска с</span>
            <input
              onChange={(event) => setFilter('date_from')(event.target.value)}
              type="date"
              value={filters.date_from}
            />
          </label>
          <label className="track-search-field">
            <span>Дата выпуска по</span>
            <input
              onChange={(event) => setFilter('date_to')(event.target.value)}
              type="date"
              value={filters.date_to}
            />
          </label>
        </div>
        {(formError || error) && (
          <div className="catalog-notice catalog-notice-error" role="alert">
            {formError || error}
          </div>
        )}
        <div className="track-search-actions">
          <button className="button button-secondary" onClick={reset} type="button">
            <RotateCcw size={15} />
            Сбросить
          </button>
          <button className="button button-primary" disabled={isLoading} type="submit">
            <Search size={16} />
            {isLoading ? 'Ищем…' : 'Найти треки'}
          </button>
        </div>
      </form>

      {isLoading && (
        <div className="catalog-state" aria-live="polite">
          <span className="loading-mark" aria-hidden="true" />
          <p>Ищем композиции…</p>
        </div>
      )}

      {!isLoading && !submitted && (
        <div className="catalog-state">
          <p>Задайте поисковый запрос или выберите фильтр.</p>
        </div>
      )}

      {!isLoading && result && result.results.length === 0 && (
        <div className="catalog-state">
          <strong>Ничего не найдено</strong>
          <p>Попробуйте изменить запрос или сбросить часть фильтров.</p>
        </div>
      )}

      {!isLoading && result?.results?.length > 0 && (
        <>
          <div className="catalog-table-card">
            <div className="catalog-table-scroll">
              <table className="catalog-table track-search-table">
                <thead>
                  <tr>
                    <th>Название</th>
                    <th>Исполнители</th>
                    <th>Жанры</th>
                    <th>Длительность</th>
                    <th>Статус</th>
                    <th>Выпуски</th>
                  </tr>
                </thead>
                <tbody>
                  {result.results.map((track, index) => (
                    <tr key={`${track.name}-${track.release_date}-${track.duration}-${index}`}>
                      <td>
                        <strong>{track.name}</strong>
                        <small>{formatDate(track.release_date)}</small>
                      </td>
                      <td>{track.artists.length ? track.artists.join(', ') : '—'}</td>
                      <td>{track.genres.length ? track.genres.join(', ') : '—'}</td>
                      <td>{formatDuration(track.duration)}</td>
                      <td>{track.status}</td>
                      <td><Appearances appearances={track.appearances} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <nav className="catalog-pagination" aria-label="Страницы результатов поиска">
            <span className="catalog-pagination-count">Найдено: {result.count}</span>
            <div className="catalog-pagination-controls">
              <button
                className="button button-secondary"
                disabled={!result.previous || isLoading}
                onClick={() => changePage(page - 1)}
                type="button"
              >
                Назад
              </button>
              <span>Страница {page}</span>
              <button
                className="button button-secondary"
                disabled={!result.next || isLoading}
                onClick={() => changePage(page + 1)}
                type="button"
              >
                Далее
              </button>
            </div>
          </nav>
        </>
      )}
    </section>
  )
}
