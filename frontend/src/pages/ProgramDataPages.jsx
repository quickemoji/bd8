import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, Check, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import {
  createResourceRecord,
  deleteResourceRecord,
  fetchResourcePage,
  fetchResourceRecord,
  searchCatalogRecords,
  updateResourceRecord,
} from '../api'
import { catalogPageSize } from '../catalogs'
import { useAuth } from '../context/useAuth'

function scheduleLabel(schedule) {
  const timeRange = [schedule.start_time || schedule.schedule_start_time, schedule.end_time || schedule.schedule_end_time]
    .filter(Boolean)
    .map((time) => time.slice(0, 5))
    .join('–')
  return [
    schedule.program_name,
    schedule.station_address,
    timeRange,
  ].filter(Boolean).join(' · ')
}

const pageConfigs = {
  schedules: {
    title: 'Расписание программ',
    endpoint: 'schedules',
    primaryKey: 'schedule_id',
    singular: 'расписание',
    columns: [
      { key: 'program_name', label: 'Программа' },
      {
        key: 'station_frequency_mhz',
        label: 'Радиостанция',
        type: 'frequency',
        value: (record) => record.station_frequency_mhz ?? record.station_address,
      },
      { key: 'regularity', label: 'Периодичность' },
      { key: 'start_time', label: 'Начало', value: (record) => record.start_time.slice(0, 5) },
      { key: 'end_time', label: 'Окончание', value: (record) => record.end_time.slice(0, 5) },
      { key: 'status', label: 'Статус', type: 'status' },
    ],
    fields: [
      {
        key: 'program',
        label: 'Программа',
        kind: 'related',
        endpoint: 'programs',
        idField: 'program_id',
        errorKey: 'program_id',
        labelFor: (record) => record.name || record.program_name,
      },
      {
        key: 'radioStation',
        label: 'Радиостанция',
        kind: 'related',
        endpoint: 'radio-stations',
        idField: 'radio_station_id',
        errorKey: 'radio_station_id',
        labelFor: (record) => record.address || record.station_address,
      },
      { key: 'regularity', label: 'Периодичность', type: 'text', required: true, maxLength: 100 },
      { key: 'start_time', label: 'Начало', type: 'time', required: true },
      { key: 'end_time', label: 'Окончание', type: 'time', required: true },
      {
        key: 'status',
        label: 'Статус',
        type: 'select',
        required: true,
        options: ['активно', 'неактивно'],
      },
    ],
    relationFromRecord: (record, field) => {
      if (field.key === 'program') {
        return { program_id: record.program_id, name: record.program_name }
      }
      return { radio_station_id: record.radio_station_id, address: record.station_address }
    },
    toPayload: (values) => ({
      program_id: values.program?.program_id,
      radio_station_id: values.radioStation?.radio_station_id,
      regularity: values.regularity,
      start_time: values.start_time,
      end_time: values.end_time,
      status: values.status,
    }),
    activeStatus: 'активно',
    addLabel: 'Добавить расписание',
  },
  episodes: {
    title: 'Выпуски программ',
    endpoint: 'episodes',
    primaryKey: 'episode_id',
    singular: 'выпуск',
    contextual: true,
    columns: [
      { key: 'program_name', label: 'Программа' },
      { key: 'episode_number', label: 'Выпуск' },
      { key: 'air_date', label: 'Дата', type: 'date' },
      { key: 'description', label: 'Описание', type: 'empty' },
    ],
    fields: [
      {
        key: 'schedule',
        label: 'Расписание',
        kind: 'related',
        endpoint: 'schedules',
        idField: 'schedule_id',
        errorKey: 'schedule_id',
        labelFor: scheduleLabel,
      },
      { key: 'episode_number', label: 'Номер выпуска', type: 'number', required: true, min: 1, step: 1 },
      { key: 'air_date', label: 'Дата выхода', type: 'date', required: true },
      { key: 'description', label: 'Описание', type: 'textarea' },
    ],
    relationFromRecord: (record) => ({
      schedule_id: record.schedule_id,
      program_name: record.program_name,
      station_address: record.station_address,
      schedule_start_time: record.schedule_start_time,
      schedule_end_time: record.schedule_end_time,
    }),
    toPayload: (values) => ({
      schedule_id: values.schedule?.schedule_id,
      episode_number: Number(values.episode_number),
      air_date: values.air_date,
      description: values.description || null,
    }),
    addLabel: 'Добавить выпуск',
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
  return 'Не удалось выполнить запрос. Проверьте соединение и попробуйте ещё раз.'
}

function formatValue(value, type) {
  if (value === null || value === undefined || value === '') return '—'
  if (type === 'frequency' && Number.isFinite(Number(value))) {
    return `${new Intl.NumberFormat('ru-RU', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }).format(Number(value))} МГц`
  }
  if (type === 'date') {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
    return match ? `${match[3]}.${match[2]}.${match[1]}` : value
  }
  if (type === 'empty') return value || '—'
  return value
}

function RelatedRecordPicker({ field, value, onChange, error }) {
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [searchError, setSearchError] = useState('')

  useEffect(() => {
    let active = true
    const term = query.trim()
    if (term.length < 2) {
      return () => {
        active = false
      }
    }

    const timer = window.setTimeout(async () => {
      setIsLoading(true)
      setSearchError('')
      try {
        const page = field.endpoint === 'schedules'
          ? await fetchResourcePage('schedules', 1, term)
          : await searchCatalogRecords(field.endpoint, term)
        if (active) setOptions(page.results || [])
      } catch (error) {
        if (active) setSearchError(getErrorMessage(error))
      } finally {
        if (active) setIsLoading(false)
      }
    }, 250)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [field.endpoint, query])

  const selectRecord = (record) => {
    onChange(record)
    setQuery('')
    setOptions([])
    setSearchError('')
  }

  return (
    <div className="related-picker">
      {value ? (
        <div className="related-picker-selected">
          <span>{field.labelFor(value)}</span>
          <button onClick={() => onChange(null)} type="button">Изменить</button>
        </div>
      ) : (
        <>
          <input
            aria-label={`Поиск: ${field.label}`}
            onChange={(event) => {
              setQuery(event.target.value)
              setOptions([])
              setSearchError('')
              setIsLoading(false)
              onChange(null)
            }}
            placeholder="Введите не менее двух символов"
            type="search"
            value={query}
          />
          {isLoading && <span className="related-picker-hint">Ищем…</span>}
          {searchError && <span className="catalog-field-error">{searchError}</span>}
          {!isLoading && query.trim().length >= 2 && !searchError && options.length === 0 && (
            <span className="related-picker-hint">Ничего не найдено</span>
          )}
          {options.length > 0 && (
            <div className="related-picker-options" role="listbox">
              {options.map((record) => (
                <button
                  key={record[field.idField]}
                  onClick={() => selectRecord(record)}
                  role="option"
                  type="button"
                >
                  {field.labelFor(record)}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {error && <span className="catalog-field-error">{error}</span>}
    </div>
  )
}

function emptyValues(config) {
  return Object.fromEntries(config.fields.map((field) => [
    field.key,
    field.kind === 'related' ? null : field.type === 'select' ? field.options[0] : '',
  ]))
}

function RecordForm({ config, values, fieldErrors, formError, isSaving, editingRecord, onChange, onClose, onSubmit }) {
  return (
    <div className="catalog-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section aria-labelledby="work-form-title" aria-modal="true" className="catalog-modal" role="dialog">
        <div className="catalog-modal-heading">
          <div>
            <p className="eyebrow">{editingRecord ? 'РЕДАКТИРОВАНИЕ' : 'НОВАЯ ЗАПИСЬ'}</p>
            <h2 id="work-form-title">{editingRecord ? 'Изменить запись' : config.addLabel}</h2>
          </div>
          <button aria-label="Закрыть форму" className="icon-button" disabled={isSaving} onClick={onClose} type="button">
            <X size={19} />
          </button>
        </div>
        {formError && <p className="catalog-form-error" role="alert">{formError}</p>}
        <form className="catalog-form" onSubmit={onSubmit}>
          {config.fields.map((field) => (
            <label className="catalog-field" key={field.key}>
              <span>{field.label}{field.required && <span className="required-mark"> *</span>}</span>
              {field.kind === 'related' ? (
                <RelatedRecordPicker
                  error={fieldErrors[field.key]}
                  field={field}
                  onChange={(value) => onChange(field.key, value)}
                  value={values[field.key]}
                />
              ) : field.type === 'select' ? (
                <select
                  onChange={(event) => onChange(field.key, event.target.value)}
                  required={field.required}
                  value={values[field.key]}
                >
                  {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              ) : field.type === 'textarea' ? (
                <textarea
                  onChange={(event) => onChange(field.key, event.target.value)}
                  rows={3}
                  value={values[field.key]}
                />
              ) : (
                <input
                  maxLength={field.maxLength}
                  min={field.min}
                  onChange={(event) => onChange(field.key, event.target.value)}
                  required={field.required}
                  step={field.step}
                  type={field.type}
                  value={values[field.key]}
                />
              )}
              {fieldErrors[field.key] && field.kind !== 'related' && (
                <span className="catalog-field-error">{fieldErrors[field.key]}</span>
              )}
            </label>
          ))}
          <div className="catalog-form-actions">
            <button className="button button-secondary" disabled={isSaving} onClick={onClose} type="button">
              Отмена
            </button>
            <button className="button button-primary" disabled={isSaving} type="submit">
              {isSaving ? 'Сохраняем…' : editingRecord ? 'Сохранить' : 'Добавить'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

function WorkRecordsPage({ config }) {
  const { user } = useAuth()
  const { scheduleId } = useParams()
  const contextId = config.contextual ? scheduleId : null
  const endpoint = contextId ? `schedules/${contextId}/episodes` : config.endpoint
  const [records, setRecords] = useState([])
  const [currentPage, setCurrentPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [contextResult, setContextResult] = useState({ id: null, schedule: null, error: '' })
  const contextSchedule = contextId && contextResult.id === contextId ? contextResult.schedule : null
  const contextError = contextId && contextResult.id === contextId ? contextResult.error : ''
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [formError, setFormError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState(null)
  const [values, setValues] = useState(() => emptyValues(config))
  const [isSaving, setIsSaving] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const requestId = useRef(0)

  const loadRecords = useCallback(async () => {
    const activeRequest = ++requestId.current
    setIsLoading(true)
    setLoadError('')
    try {
      const page = await fetchResourcePage(endpoint, currentPage)
      if (!Array.isArray(page.results) || typeof page.count !== 'number') {
        throw new Error('Сервер вернул данные в неожиданном формате.')
      }
      if (requestId.current === activeRequest) {
        setRecords(page.results)
        setTotalCount(page.count)
      }
    } catch (error) {
      if (requestId.current === activeRequest) setLoadError(getErrorMessage(error))
    } finally {
      if (requestId.current === activeRequest) setIsLoading(false)
    }
  }, [currentPage, endpoint])

  useEffect(() => {
    const activeRequest = ++requestId.current
    let active = true
    fetchResourcePage(endpoint, currentPage)
      .then((page) => {
        if (!Array.isArray(page.results) || typeof page.count !== 'number') {
          throw new Error('Сервер вернул данные в неожиданном формате.')
        }
        if (active && requestId.current === activeRequest) {
          setRecords(page.results)
          setTotalCount(page.count)
        }
      })
      .catch((error) => {
        if (active && requestId.current === activeRequest) setLoadError(getErrorMessage(error))
      })
      .finally(() => {
        if (active && requestId.current === activeRequest) setIsLoading(false)
      })
    return () => {
      active = false
      requestId.current += 1
    }
  }, [currentPage, endpoint])

  useEffect(() => {
    let active = true
    if (!contextId) return () => { active = false }
    fetchResourceRecord('schedules', contextId)
      .then((schedule) => {
        if (active) setContextResult({ id: contextId, schedule, error: '' })
      })
      .catch((error) => {
        if (active) setContextResult({ id: contextId, schedule: null, error: getErrorMessage(error) })
      })
    return () => {
      active = false
    }
  }, [contextId])

  const openCreateForm = () => {
    const nextValues = emptyValues(config)
    if (config.contextual && contextSchedule) nextValues.schedule = contextSchedule
    setEditingRecord(null)
    setValues(nextValues)
    setFieldErrors({})
    setFormError('')
    setNotice('')
    setIsFormOpen(true)
  }

  const openEditForm = (record) => {
    setEditingRecord(record)
    setValues(Object.fromEntries(config.fields.map((field) => [
      field.key,
      field.kind === 'related'
        ? config.relationFromRecord(record, field)
        : record[field.key] ?? '',
    ])))
    setFieldErrors({})
    setFormError('')
    setNotice('')
    setIsFormOpen(true)
  }

  const closeForm = () => {
    if (isSaving) return
    setIsFormOpen(false)
    setEditingRecord(null)
    setFormError('')
    setFieldErrors({})
  }

  const changeField = (key, value) => {
    setValues((current) => ({ ...current, [key]: value }))
    setFieldErrors((current) => ({ ...current, [key]: '' }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setIsSaving(true)
    setFormError('')
    setFieldErrors({})
    const missingRelation = config.fields.find(
      (field) => field.kind === 'related' && field.required !== false && !values[field.key],
    )
    if (missingRelation) {
      setFieldErrors({ [missingRelation.key]: 'Выберите значение из результатов поиска.' })
      setIsSaving(false)
      return
    }

    const payload = config.toPayload(values)
    for (const field of config.fields) {
      if (field.type === 'number' && payload[field.key] !== undefined) {
        payload[field.key] = Number(payload[field.key])
      }
      if (field.type === 'textarea' && !payload[field.key]) payload[field.key] = null
    }

    try {
      if (editingRecord) {
        await updateResourceRecord(config.endpoint, editingRecord[config.primaryKey], payload)
        setNotice('Изменения сохранены.')
      } else {
        await createResourceRecord(config.endpoint, payload)
        setNotice('Запись добавлена.')
      }
      setIsFormOpen(false)
      setEditingRecord(null)
      if (!editingRecord && currentPage !== 1) setCurrentPage(1)
      else await loadRecords()
    } catch (error) {
      const data = error.response?.data
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        const messages = {}
        for (const [key, value] of Object.entries(data)) {
          const field = config.fields.find((item) => item.key === key || item.errorKey === key)
          if (field && Array.isArray(value)) messages[field.key] = value.join(' ')
          else if (field && typeof value === 'string') messages[field.key] = value
        }
        setFieldErrors(messages)
      }
      setFormError(getErrorMessage(error))
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async (record) => {
    const recordId = record[config.primaryKey]
    if (!window.confirm(`Удалить ${config.singular}? Это действие нельзя отменить.`)) return
    setDeletingId(recordId)
    setNotice('')
    setLoadError('')
    try {
      await deleteResourceRecord(config.endpoint, recordId)
      setNotice('Запись удалена.')
      if (currentPage > 1 && records.length === 1) setCurrentPage(currentPage - 1)
      else await loadRecords()
    } catch (error) {
      setLoadError(getErrorMessage(error))
    } finally {
      setDeletingId(null)
    }
  }

  const changePage = (page) => {
    if (page < 1 || page > totalPages) return
    setLoadError('')
    setIsLoading(true)
    setCurrentPage(page)
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / catalogPageSize))
  const firstItem = totalCount === 0 ? 0 : (currentPage - 1) * catalogPageSize + 1
  const lastItem = Math.min(currentPage * catalogPageSize, totalCount)
  const pageTitle = config.contextual && contextSchedule
    ? `Выпуски: ${scheduleLabel(contextSchedule)}`
    : config.title

  return (
    <section className="page-content catalog-page">
      <div className="page-heading catalog-heading">
        <div>
          <h1>{pageTitle}</h1>
          <p className="page-subtitle">
            {user.is_admin ? 'Просмотр и управление записями.' : 'Список записей радиостанции.'}
          </p>
        </div>
        <div className="catalog-actions">
          <button
            className="button button-secondary refresh-button"
            disabled={isLoading}
            onClick={loadRecords}
            type="button"
          >
            <RefreshCw size={16} className={isLoading ? 'refresh-icon spinning' : 'refresh-icon'} />
            Обновить
          </button>
          {user.is_admin && (
            <button
              className="button button-primary add-record-button"
              disabled={Boolean(contextId && !contextSchedule)}
              onClick={openCreateForm}
              type="button"
            >
              <Plus size={17} />
              Добавить
            </button>
          )}
        </div>
      </div>

      {notice && <div className="catalog-notice catalog-notice-success" role="status"><Check size={17} />{notice}</div>}
      {(loadError || contextError) && (
        <div className="catalog-notice catalog-notice-error" role="alert">
          <AlertCircle size={17} />
          <span>{loadError || contextError}</span>
          <button className="notice-retry" onClick={loadRecords} type="button">Повторить</button>
        </div>
      )}

      <div className="catalog-table-card">
        {isLoading ? (
          <div className="catalog-state" aria-live="polite"><span className="loading-mark" /><p>Загружаем записи…</p></div>
        ) : records.length === 0 ? (
          <div className="catalog-state">
            <strong>Записей пока нет</strong>
            <p>{user.is_admin ? 'Добавьте первую запись.' : 'В этом списке пока нет записей.'}</p>
          </div>
        ) : (
          <div className="catalog-table-scroll">
            <table className="catalog-table">
              <thead>
                <tr>
                  {config.columns.map((column) => <th key={column.key}>{column.label}</th>)}
                  {user.is_admin && <th className="catalog-actions-column">Действия</th>}
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record[config.primaryKey]}>
                    {config.columns.map((column) => (
                      <td key={column.key}>
                        {column.type === 'status' ? (
                          <span className={`catalog-status ${record[column.key] === config.activeStatus ? 'catalog-status-active' : 'catalog-status-inactive'}`}>
                            {record[column.key]}
                          </span>
                        ) : config === pageConfigs.schedules && column.key === 'program_name' ? (
                          <Link className="table-link" to={`/schedules/${record.schedule_id}/episodes`}>
                            {record.program_name}
                          </Link>
                        ) : config === pageConfigs.episodes && column.key === 'episode_number' ? (
                          <Link className="table-link" to={`/episodes/${record.episode_id}`}>
                            №{record.episode_number}
                          </Link>
                        ) : formatValue(column.value ? column.value(record) : record[column.key], column.type)}
                      </td>
                    ))}
                    {user.is_admin && (
                      <td className="catalog-row-actions">
                        <button aria-label="Изменить запись" className="icon-button" onClick={() => openEditForm(record)} type="button">
                          <Pencil size={16} />
                        </button>
                        <button
                          aria-label="Удалить запись"
                          className="icon-button icon-button-danger"
                          disabled={deletingId === record[config.primaryKey]}
                          onClick={() => handleDelete(record)}
                          type="button"
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!isLoading && totalPages > 1 && (
        <nav aria-label="Страницы записей" className="catalog-pagination">
          <span className="catalog-pagination-count">Показано {firstItem}–{lastItem} из {totalCount}</span>
          <div className="catalog-pagination-controls">
            <button className="button button-secondary" disabled={currentPage === 1} onClick={() => changePage(currentPage - 1)} type="button">Назад</button>
            <span>Страница {currentPage} из {totalPages}</span>
            <button className="button button-secondary" disabled={currentPage === totalPages} onClick={() => changePage(currentPage + 1)} type="button">Далее</button>
          </div>
        </nav>
      )}

      {user.is_admin && isFormOpen && (
        <RecordForm
          config={config}
          editingRecord={editingRecord}
          fieldErrors={fieldErrors}
          formError={formError}
          isSaving={isSaving}
          onChange={changeField}
          onClose={closeForm}
          onSubmit={handleSubmit}
          values={values}
        />
      )}
    </section>
  )
}

export function SchedulesPage() {
  return <WorkRecordsPage config={pageConfigs.schedules} />
}

export function EpisodesPage() {
  return <WorkRecordsPage config={pageConfigs.episodes} />
}
