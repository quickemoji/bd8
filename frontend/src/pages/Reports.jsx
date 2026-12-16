import { useEffect, useState } from 'react'
import { BarChart3, FileText } from 'lucide-react'
import Plot from 'react-plotly.js'
import {
  fetchReport,
  fetchResourcePage,
  searchCatalogRecords,
  refreshGenreRating,
} from '../api'

const reports = [
  { key: 'requests-by-status', title: 'Заявки по статусу', description: 'Количество заявок программы за период.' },
  { key: 'tracks-by-genre', title: 'Треки по жанру', description: 'Композиции выбранного жанра.' },
  { key: 'program-tracks', title: 'Треки программы', description: 'Количество треков в выпусках за период.' },
  { key: 'episode-hosts', title: 'Ведущие выпуска', description: 'Ведущие выбранного выпуска.' },
  { key: 'station-programs', title: 'Программы радиостанции', description: 'Программы, выходящие на радиостанции.' },

  { key: 'program-rating', title: 'Рейтинг программ', description: 'Количество заявок по каждой программе.' },
  { key: 'genre-rating', title: 'Рейтинг жанров', description: 'Популярность музыкальных жанров по заявкам.' },
  { key: 'artist-rating', title: 'Рейтинг исполнителей', description: 'Популярность исполнителей по заявкам.' },
  { key: 'genre-details', title: 'Рейтинг композиций', description: 'Количество заявок по каждой композиции в жанре.' },
]

const requestStatuses = [
  { value: 'в обработке', label: 'В обработке' },
  { value: 'выполнена', label: 'Выполнена' },
  { value: 'отменена', label: 'Отменена' },
  { value: 'отклонена', label: 'Отклонена' },
]

const ratingConfigs = {
  'program-rating': {
    nameField: 'program_name',
    nameLabel: 'Программа',
    chartTitle: 'Количество заявок по программам',
  },
  'genre-rating': {
    nameField: 'genre_name',
    nameLabel: 'Жанр',
    chartTitle: 'Количество заявок по жанрам',
  },
  'artist-rating': {
    nameField: 'artist_name',
    nameLabel: 'Исполнитель',
    chartTitle: 'Количество заявок по исполнителям',
  },
}

function getErrorMessage(error) {
  const data = error.response?.data
  if (typeof data?.detail === 'string') return data.detail
  if (data && typeof data === 'object') {
    const messages = Object.values(data)
      .flatMap((value) => (Array.isArray(value) ? value : [value]))
      .filter((value) => typeof value === 'string')
    if (messages.length) return messages.join(' ')
  }
  return error.message || 'Не удалось сформировать отчёт.'
}

function formatDate(value) {
  if (!value) return '—'
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  return match ? `${match[3]}.${match[2]}.${match[1]}` : value
}

function formatDuration(value) {
  if (!value) return '—'
  return String(value).split(' ').pop()
}

function ReportOptionSelect({ endpoint, label, idField, value, onChange, formatLabel }) {
  const [search, setSearch] = useState('')
  const [options, setOptions] = useState([])
  const [selectedLabel, setSelectedLabel] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const timer = setTimeout(async () => {
      setIsLoading(true)
      setError('')
      try {
        const data = endpoint === 'episodes'
          ? await fetchResourcePage(endpoint, 1, search)
          : await searchCatalogRecords(endpoint, search)
        const records = Array.isArray(data.results) ? data.results : data
        if (active) setOptions(records)
      } catch (requestError) {
        if (active) setError(getErrorMessage(requestError))
      } finally {
        if (active) setIsLoading(false)
      }
    }, 200)

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [endpoint, search])

  return (
    <label className="report-field">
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
          const option = options.find((record) => String(record[idField]) === event.target.value)
          onChange(event.target.value)
          setSelectedLabel(option ? formatLabel(option) : '')
        }}
        required
        value={value}
      >
        <option value="">Выберите {label.toLowerCase()}</option>
        {value && !options.some((record) => String(record[idField]) === value) && (
          <option value={value}>{selectedLabel}</option>
        )}
        {options.map((record) => (
          <option key={record[idField]} value={record[idField]}>
            {formatLabel(record)}
          </option>
        ))}
      </select>
      {value && selectedLabel && <small>Выбрано: {selectedLabel}</small>}
      {isLoading && <small>Поиск…</small>}
      {error && <small className="report-field-error">{error}</small>}
    </label>
  )
}

function ReportTable({ columns, rows, emptyMessage, getRowKey }) {
  if (!rows.length) {
    return <div className="catalog-state"><p>{emptyMessage}</p></div>
  }

  return (
    <div className="catalog-table-card">
      <div className="catalog-table-scroll">
        <table className="catalog-table">
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.key}>{column.label}</th>
              ))}
            </tr>
          </thead>

          <tbody>
            {rows.map((row, index) => (
              <tr
                key={
                  getRowKey
                    ? getRowKey(row, index)
                    : row.track_id ?? row.program_id ?? row.genre_id ?? row.artist_id ?? index
                }
              >
                {columns.map((column) => (
                  <td key={column.key}>
                    {column.render
                      ? column.render(row)
                      : row[column.key] ?? '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default function ReportsPage() {
  const [reportKey, setReportKey] = useState(reports[0].key)
  const [values, setValues] = useState({
    program_id: '',
    genre_id: '',
    episode_id: '',
    radio_station_id: '',
    start_date: '',
    end_date: '',
    status: 'в обработке',
  })
  const [submitted, setSubmitted] = useState(null)
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [isRefreshing, setIsRefreshing] = useState(false)

  useEffect(() => {
    if (!submitted) return undefined

    let active = true
    fetchReport(reportKey, { ...submitted, page })
      .then((data) => {
        if (active) {
          setResult(data)
          setError('')
        }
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
  }, [page, reportKey, submitted])

  const currentReport = reports.find((report) => report.key === reportKey)

  const ratingConfig = ratingConfigs[reportKey]

  const resultRows = Array.isArray(result)
    ? result
    : Array.isArray(result?.results)
      ? result.results
      : []

  const setField = (field) => (value) => {
    setValues((current) => ({ ...current, [field]: value }))
  }

  const selectReport = (key) => {
    setReportKey(key)
    setSubmitted(null)
    setResult(null)
    setError('')
    setPage(1)
  }

  const submit = (event) => {
    event.preventDefault()
    const fieldMap = {
      'requests-by-status': ['program_id', 'start_date', 'end_date', 'status'],
      'tracks-by-genre': ['genre_id'],
      'program-tracks': ['program_id', 'start_date', 'end_date'],
      'episode-hosts': ['episode_id'],
      'station-programs': ['radio_station_id'],

      'program-rating': [],
      'genre-rating': [],
      'artist-rating': [],
      'genre-details': [],
    }
    const params = Object.fromEntries(
      fieldMap[reportKey].map((field) => [field, values[field]]),
    )
    setError('')
    setResult(null)
    setIsLoading(true)
    setPage(1)
    setSubmitted(params)
  }

  const changePage = (nextPage) => {
    setIsLoading(true)
    setPage(nextPage)
  }

  const refreshGenreDetails = async () => {
  try {
    setIsRefreshing(true)
    setError('')

    await refreshGenreRating()

    const data = await fetchReport('genre-details', { page })

    setResult(data)
  } catch (requestError) {
    setError(getErrorMessage(requestError))
  } finally {
    setIsRefreshing(false)
  }
}

  const formatRange = (data) => `${formatDate(data.start_date)} — ${formatDate(data.end_date)}`

  return (
    <section className="page-content reports-page">
      <div className="page-heading">
        <div>
          <h1>Отчёты</h1>
          <p className="page-subtitle">Сводные данные о заявках, треках, выпусках и программах.</p>
        </div>
      </div>

      <div className="report-type-grid" role="tablist" aria-label="Выбор отчёта">
        {reports.map((report) => (
          <button
            aria-selected={report.key === reportKey}
            className={`report-type-card${report.key === reportKey ? ' active' : ''}`}
            key={report.key}
            onClick={() => selectReport(report.key)}
            role="tab"
            type="button"
          >
            <strong>{report.title}</strong>
            <span>{report.description}</span>
          </button>
        ))}
      </div>

      <form className="report-form-card" onSubmit={submit}>
        <div className="report-form-heading">
          <div>
            <h2>{currentReport.title}</h2>
            <p>{currentReport.description}</p>
          </div>
        </div>

        <div className="report-form-grid">
          {(reportKey === 'requests-by-status' || reportKey === 'program-tracks') && (
            <ReportOptionSelect
              endpoint="programs"
              formatLabel={(program) => program.name}
              idField="program_id"
              label="Программа"
              onChange={setField('program_id')}
              value={values.program_id}
            />
          )}
          {reportKey === 'tracks-by-genre' && (
            <ReportOptionSelect
              endpoint="genres"
              formatLabel={(genre) => genre.name}
              idField="genre_id"
              label="Жанр"
              onChange={setField('genre_id')}
              value={values.genre_id}
            />
          )}
          {reportKey === 'episode-hosts' && (
            <ReportOptionSelect
              endpoint="episodes"
              formatLabel={(episode) => (
                `${episode.program_name} · №${episode.episode_number} · ${formatDate(episode.air_date)}`
              )}
              idField="episode_id"
              label="Выпуск"
              onChange={setField('episode_id')}
              value={values.episode_id}
            />
          )}
          {reportKey === 'station-programs' && (
            <ReportOptionSelect
              endpoint="radio-stations"
              formatLabel={(station) => station.address}
              idField="radio_station_id"
              label="Радиостанция"
              onChange={setField('radio_station_id')}
              value={values.radio_station_id}
            />
          )}
          {(reportKey === 'requests-by-status' || reportKey === 'program-tracks') && (
            <>
              <label className="report-field">
                <span>Начальная дата</span>
                <input
                  onChange={(event) => setField('start_date')(event.target.value)}
                  required
                  type="date"
                  value={values.start_date}
                />
              </label>
              <label className="report-field">
                <span>Конечная дата</span>
                <input
                  onChange={(event) => setField('end_date')(event.target.value)}
                  required
                  type="date"
                  value={values.end_date}
                />
              </label>
            </>
          )}
          {reportKey === 'requests-by-status' && (
            <label className="report-field">
              <span>Статус заявки</span>
              <select
                onChange={(event) => setField('status')(event.target.value)}
                value={values.status}
              >
                {requestStatuses.map((status) => (
                  <option key={status.value} value={status.value}>{status.label}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="report-form-actions">
          <button className="button button-primary" disabled={isLoading} type="submit">
            {isLoading ? 'Формируем…' : 'Сформировать отчёт'}
          </button>
        </div>
      </form>

      {error && <div className="catalog-notice catalog-notice-error" role="alert">{error}</div>}

      {isLoading && (
        <div className="requests-state" aria-live="polite">
          <span className="loading-mark" aria-hidden="true" />
          <p>Формируем отчёт…</p>
        </div>
      )}

      {!isLoading && result && (reportKey === 'requests-by-status' || reportKey === 'program-tracks') && (
        <article className="report-summary-card">
          <span>{result.program_name}</span>
          <p>
            {formatRange(result)}
            {result.status ? ` · ${result.status}` : ''}
          </p>
          <strong>{reportKey === 'requests-by-status' ? result.requests_count : result.tracks_count}</strong>
          <small>{reportKey === 'requests-by-status' ? 'Заявок' : 'Размещений треков'}</small>
        </article>
      )}

      {!isLoading && result && reportKey === 'episode-hosts' && (
        <section className="report-results-card">
          <div className="report-results-heading">
            <h2>Ведущие выпуска</h2>
            <p>
              {result.program_name} · Выпуск №{result.episode_number} · {formatDate(result.air_date)}
            </p>
          </div>
          {result.hosts.length ? (
            <ul className="report-host-list">
              {result.hosts.map((host) => <li key={host.host_id}>{host.full_name}</li>)}
            </ul>
          ) : <p className="report-empty">Для выпуска ведущие не назначены.</p>}
        </section>
      )}

      {!isLoading && result && reportKey === 'tracks-by-genre' && (
        <>
          <ReportTable
            columns={[
              { key: 'name', label: 'Название' },
              { key: 'release_date', label: 'Дата выпуска', render: (track) => formatDate(track.release_date) },
              { key: 'duration', label: 'Длительность', render: (track) => formatDuration(track.duration) },
              { key: 'status', label: 'Статус' },
            ]}
            emptyMessage="Для выбранного жанра треков не найдено."
            rows={result.results}
          />
          {result.count > 0 && (
            <nav className="catalog-pagination" aria-label="Страницы треков">
              <span className="catalog-pagination-count">Найдено: {result.count}</span>
              <div className="catalog-pagination-controls">
                <button
                  className="button button-secondary"
                  disabled={!result.previous}
                  onClick={() => changePage(page - 1)}
                  type="button"
                >
                  Назад
                </button>
                <span>Страница {page}</span>
                <button
                  className="button button-secondary"
                  disabled={!result.next}
                  onClick={() => changePage(page + 1)}
                  type="button"
                >
                  Далее
                </button>
              </div>
            </nav>
          )}
        </>
      )}

      {!isLoading && result && reportKey === 'station-programs' && (
        <>
          <ReportTable
            columns={[
              { key: 'name', label: 'Программа' },
              { key: 'description', label: 'Описание' },
              { key: 'status', label: 'Статус' },
              { key: 'accepts_song_requests', label: 'Принимает заявки', render: (program) => program.accepts_song_requests ? 'Да' : 'Нет' },
            ]}
            emptyMessage="У радиостанции нет программ в расписании."
            rows={result.results}
          />
          {result.count > 0 && (
            <nav className="catalog-pagination" aria-label="Страницы программ">
              <span className="catalog-pagination-count">Найдено: {result.count}</span>
              <div className="catalog-pagination-controls">
                <button
                  className="button button-secondary"
                  disabled={!result.previous}
                  onClick={() => changePage(page - 1)}
                  type="button"
                >
                  Назад
                </button>
                <span>Страница {page}</span>
                <button
                  className="button button-secondary"
                  disabled={!result.next}
                  onClick={() => changePage(page + 1)}
                  type="button"
                >
                  Далее
                </button>
              </div>
            </nav>
          )}
        </>
      )}
    {!isLoading && result && ratingConfig && (
      <section className="report-results-card">
        <div className="report-results-heading">
          <h2>{currentReport.title}</h2>
        </div>

        {reportKey === 'genre-rating' && resultRows.length > 0 && (
          <Plot
            data={[
              {
                type: 'bar',
                x: resultRows.map((row) => row[ratingConfig.nameField]),
                y: resultRows.map((row) => row.request_count),
                hovertemplate: '%{x}<br>Заявок: %{y}<extra></extra>',
              },
            ]}
            layout={{
              title: ratingConfig.chartTitle,
              xaxis: {
                title: ratingConfig.nameLabel,
                automargin: true,
              },
              yaxis: {
                title: 'Количество заявок',
                rangemode: 'tozero',
              },
              margin: {
                l: 55,
                r: 20,
                t: 55,
                b: 100,
              },
              autosize: true,
            }}
            config={{
              responsive: true,
              displayModeBar: false,
            }}
            style={{
              width: '100%',
              height: '360px',
            }}
          />
        )}

        <ReportTable
          columns={[
            {
              key: ratingConfig.nameField,
              label: ratingConfig.nameLabel,
            },
            {
              key: 'request_count',
              label: 'Количество заявок',
            },
          ]}
          rows={resultRows}
          emptyMessage="Данных для этого рейтинга пока нет."
        />
      </section>
    )}
    {!isLoading && result && reportKey === 'genre-details' && (
      <section className="report-results-card">
        <div className="report-results-heading">
          <div>
            <h2>Рейтинг композиций</h2>
            <p>Количество заявок по каждой композиции в жанре.</p>
          </div>

          <button
            className="button button-secondary"
            disabled={isRefreshing}
            onClick={refreshGenreDetails}
            type="button"
          >
            {isRefreshing ? 'Обновление…' : 'Обновить данные'}
          </button>
        </div>

        <ReportTable
          columns={[
            {
              key: 'genre_name',
              label: 'Жанр',
            },
            {
              key: 'track_name',
              label: 'Композиция',
            },
            {
              key: 'request_count',
              label: 'Количество заявок',
            },
          ]}
          rows={resultRows}
          getRowKey={(row, index) =>
            `${row.genre_name}-${row.track_name ?? 'без композиции'}-${index}`
          }
          emptyMessage="Детализация пока отсутствует."
        />
      </section>
    )}
    </section>
  )
}
