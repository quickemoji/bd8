import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, Check, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import {
  createCatalogRecord,
  deleteCatalogRecord,
  fetchCatalog,
  fetchRequestsPrograms,
  updateCatalogRecord,
} from '../api'
import { catalogPageSize, catalogs } from '../catalogs'
import { useAuth } from '../context/useAuth'

function createEmptyForm(config) {
  return Object.fromEntries(
    config.fields.map((field) => [
      field.key,
      field.type === 'checkbox' ? false : field.type === 'select' ? field.options[0] : '',
    ]),
  )
}

function formatCell(value, type) {
  if (value === null || value === undefined || value === '') return '—'
  if (type === 'frequency') {
    return `${new Intl.NumberFormat('ru-RU', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }).format(Number(value))} МГц`
  }
  if (type === 'date') {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
    return match ? `${match[3]}.${match[2]}.${match[1]}` : value
  }
  if (type === 'boolean') return value ? 'Да' : 'Нет'
  if (type === 'empty') return value || '—'
  return value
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

function getCatalogPage(data) {
  if (Array.isArray(data)) {
    return { results: data, count: data.length }
  }
  if (!data || !Array.isArray(data.results) || typeof data.count !== 'number') {
    throw new Error('Сервер вернул данные справочника в неожиданном формате.')
  }
  return data
}

function CatalogRoutePage() {
  const { catalogKey } = useParams()
  const config = catalogs[catalogKey]
  if (!config) return <p className="catalog-page-error">Справочник не найден.</p>
  return <CatalogPage key={catalogKey} config={config} />
}

function CatalogPage({ config }) {
  const { user } = useAuth()
  const isAdmin = user.is_admin
  const isProgramCatalog = config.endpoint === 'programs'
  const [isRequestsProgramsView, setIsRequestsProgramsView] = useState(false)
  const [records, setRecords] = useState([])
  const [currentPage, setCurrentPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [formError, setFormError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState(null)
  const [formValues, setFormValues] = useState(() => createEmptyForm(config))
  const [isSaving, setIsSaving] = useState(false)
  const [deletingId, setDeletingId] = useState(null)

  const loadCurrentRecords = useCallback(async () => {
    const response = isProgramCatalog && isRequestsProgramsView
      ? await fetchRequestsPrograms(currentPage)
      : await fetchCatalog(config.endpoint, currentPage)
    return getCatalogPage(response)
  }, [config.endpoint, currentPage, isProgramCatalog, isRequestsProgramsView])

  const refreshRecords = useCallback(async () => {
    setIsLoading(true)
    setLoadError('')
    try {
      const data = await loadCurrentRecords()
      setRecords(data.results)
      setTotalCount(data.count)
    } catch (error) {
      setLoadError(getErrorMessage(error))
    } finally {
      setIsLoading(false)
    }
  }, [loadCurrentRecords])

  useEffect(() => {
    let active = true
    setIsLoading(true)
    setLoadError('')
    loadCurrentRecords()
      .then((data) => {
        if (active) {
          setRecords(data.results)
          setTotalCount(data.count)
        }
      })
      .catch((error) => {
        if (active) setLoadError(getErrorMessage(error))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [loadCurrentRecords])

  const changePage = (page) => {
    if (page < 1 || page > Math.ceil(totalCount / catalogPageSize)) return
    setLoadError('')
    setIsLoading(true)
    setCurrentPage(page)
  }

  const toggleProgramsView = () => {
    setIsRequestsProgramsView((current) => !current)
    setCurrentPage(1)
    setLoadError('')
    setNotice('')
    setIsFormOpen(false)
    setEditingRecord(null)
    setIsLoading(true)
  }

  const openCreateForm = () => {
    setEditingRecord(null)
    const values = createEmptyForm(config)
    if (isProgramCatalog && isRequestsProgramsView) {
      values.status = config.activeStatus || 'активна'
      values.accepts_song_requests = true
    }
    setFormValues(values)
    setFieldErrors({})
    setFormError('')
    setNotice('')
    setIsFormOpen(true)
  }

  const openEditForm = (record) => {
    setEditingRecord(record)
    setFormValues(
      Object.fromEntries(
        config.fields.map((field) => [
          field.key,
          field.type === 'checkbox'
            ? Boolean(record[field.key])
            : field.type === 'text' && field.key === 'duration'
              ? String(record[field.key] || '').replace(/^0\s+/, '')
              : record[field.key] ?? '',
        ]),
      ),
    )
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

  const handleFieldChange = (event, field) => {
    const value = field.type === 'checkbox' ? event.target.checked : event.target.value
    setFormValues((current) => ({ ...current, [field.key]: value }))
    setFieldErrors((current) => ({ ...current, [field.key]: '' }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setIsSaving(true)
    setFormError('')
    setFieldErrors({})
    const wasEditing = Boolean(editingRecord)
    const values = { ...formValues }
    if (!wasEditing && isProgramCatalog && isRequestsProgramsView) {
      values.status = config.activeStatus || 'активна'
      values.accepts_song_requests = true
    }
    for (const field of config.fields) {
      if (field.type === 'date' && !values[field.key]) values[field.key] = null
      if (field.type === 'textarea' && !values[field.key]) values[field.key] = null
      if (field.type === 'number' && values[field.key] !== '') {
        values[field.key] = Number(values[field.key])
      }
    }

    try {
      if (editingRecord) {
        await updateCatalogRecord(
          config.endpoint,
          editingRecord[config.primaryKey],
          values,
        )
        setNotice('Изменения сохранены.')
      } else {
        await createCatalogRecord(config.endpoint, values)
        setNotice('Запись добавлена.')
      }
      setIsFormOpen(false)
      setEditingRecord(null)
      if (!wasEditing && currentPage !== 1) {
        setIsLoading(true)
        setLoadError('')
        setCurrentPage(1)
      } else {
        await refreshRecords()
      }
    } catch (error) {
      const data = error.response?.data
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        const messages = {}
        for (const [key, value] of Object.entries(data)) {
          if (Array.isArray(value)) messages[key] = value.join(' ')
          else if (typeof value === 'string' && key !== 'detail') messages[key] = value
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
      await deleteCatalogRecord(config.endpoint, recordId)
      setNotice('Запись удалена.')
      const nextPage = currentPage > 1 && records.length === 1 ? currentPage - 1 : currentPage
      if (nextPage !== currentPage) {
        setIsLoading(true)
        setCurrentPage(nextPage)
      } else {
        await refreshRecords()
      }
    } catch (error) {
      setLoadError(getErrorMessage(error))
    } finally {
      setDeletingId(null)
    }
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / catalogPageSize))
  const firstItem = totalCount === 0 ? 0 : (currentPage - 1) * catalogPageSize + 1
  const lastItem = Math.min(currentPage * catalogPageSize, totalCount)

  return (
    <section className="page-content catalog-page">
      <div className="page-heading catalog-heading">
        <div>
          <h1>{config.title}</h1>
          <p className="page-subtitle">
            {isRequestsProgramsView
              ? 'Программы, в которых включён приём заявок.'
              : isAdmin ? 'Управление данными радиостанции.' : 'Данные радиостанции.'}
          </p>
        </div>
        <div className="catalog-actions">
          {isProgramCatalog && (
            <button
              aria-pressed={isRequestsProgramsView}
              className="button button-secondary"
              disabled={isLoading}
              onClick={toggleProgramsView}
              type="button"
            >
              {isRequestsProgramsView ? 'Показать все программы' : 'Показать принимающие заявки'}
            </button>
          )}
          <button
            className="button button-secondary refresh-button"
            disabled={isLoading}
            onClick={refreshRecords}
            type="button"
          >
            <RefreshCw size={16} className={isLoading ? 'refresh-icon spinning' : 'refresh-icon'} />
            Обновить
          </button>
          {isAdmin && (
            <button className="button button-primary add-record-button" onClick={openCreateForm} type="button">
              <Plus size={17} />
              {isRequestsProgramsView ? 'Добавить активную программу' : 'Добавить'}
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="catalog-notice catalog-notice-success" role="status">
          <Check size={17} />
          {notice}
        </div>
      )}
      {loadError && (
        <div className="catalog-notice catalog-notice-error" role="alert">
          <AlertCircle size={17} />
          <span>{loadError}</span>
          <button className="notice-retry" onClick={refreshRecords} type="button">
            Повторить
          </button>
        </div>
      )}

      <div className="catalog-table-card">
        {isLoading ? (
          <div className="catalog-state" aria-live="polite">
            <span className="loading-mark" aria-hidden="true" />
            <p>Загружаем справочник…</p>
          </div>
        ) : !loadError && records.length === 0 ? (
          <div className="catalog-state">
            <strong>{isRequestsProgramsView ? 'Нет программ, принимающих заявки' : 'Записей пока нет'}</strong>
            <p>{isRequestsProgramsView
              ? (isAdmin ? 'Добавьте активную программу с включённым приёмом заявок.' : 'Пока нет программ, в которые можно отправить заявку.')
              : isAdmin ? 'Добавьте первую запись в справочник.' : 'В этом справочнике пока нет записей.'}</p>
          </div>
        ) : records.length > 0 ? (
          <div className="catalog-table-scroll">
            <table className="catalog-table">
              <thead>
                <tr>
                  {config.columns.map((column) => <th key={column.key}>{column.label}</th>)}
                  {isAdmin && <th className="catalog-actions-column">Действия</th>}
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record[config.primaryKey]}>
                    {config.columns.map((column) => (
                      <td key={column.key}>
                        {column.type === 'status' ? (
                          <span
                            className={`catalog-status ${
                              record[column.key] === config.activeStatus
                                ? 'catalog-status-active'
                                : 'catalog-status-inactive'
                            }`}
                          >
                            {formatCell(record[column.key], column.type)}
                          </span>
                        ) : config.endpoint === 'tracks' && column.key === 'name' ? (
                          <Link
                            className="table-link"
                            to={`/tracks/${record.track_id}/relationships`}
                          >
                            {record.name}
                          </Link>
                        ) : (
                          formatCell(record[column.key], column.type)
                        )}
                      </td>
                    ))}
                    {isAdmin && (
                      <td className="catalog-row-actions">
                        <button
                          aria-label={`Изменить: ${record[config.columns[0].key] ?? config.singular}`}
                          className="icon-button"
                          onClick={() => openEditForm(record)}
                          type="button"
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          aria-label={`Удалить: ${record[config.columns[0].key] ?? config.singular}`}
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
        ) : null}
      </div>

      {!isLoading && totalPages > 1 && (
        <nav aria-label="Страницы справочника" className="catalog-pagination">
          <span className="catalog-pagination-count">
            Показано {firstItem}–{lastItem} из {totalCount}
          </span>
          <div className="catalog-pagination-controls">
            <button
              className="button button-secondary"
              disabled={currentPage === 1}
              onClick={() => changePage(currentPage - 1)}
              type="button"
            >
              Назад
            </button>
            <span>Страница {currentPage} из {totalPages}</span>
            <button
              className="button button-secondary"
              disabled={currentPage === totalPages}
              onClick={() => changePage(currentPage + 1)}
              type="button"
            >
              Далее
            </button>
          </div>
        </nav>
      )}

      {isAdmin && isFormOpen && (
        <div className="catalog-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeForm()
        }}>
          <section aria-labelledby="catalog-form-title" aria-modal="true" className="catalog-modal" role="dialog">
            <div className="catalog-modal-heading">
              <div>
                <p className="eyebrow">{editingRecord ? 'РЕДАКТИРОВАНИЕ' : 'НОВАЯ ЗАПИСЬ'}</p>
                <h2 id="catalog-form-title">
                  {editingRecord
                    ? 'Изменить запись'
                    : isRequestsProgramsView ? 'Добавить активную программу' : `Добавить ${config.singular}`}
                </h2>
              </div>
              <button aria-label="Закрыть форму" className="icon-button" disabled={isSaving} onClick={closeForm} type="button">
                <X size={19} />
              </button>
            </div>
            {formError && <p className="catalog-form-error" role="alert">{formError}</p>}
            <form className="catalog-form" onSubmit={handleSubmit}>
              {config.fields.map((field) => (
                <label className={field.type === 'checkbox' ? 'catalog-checkbox-field' : 'catalog-field'} key={field.key}>
                  {field.type === 'checkbox' ? (
                    <>
                      <input
                        checked={isProgramCatalog && isRequestsProgramsView && !editingRecord && field.key === 'accepts_song_requests'
                          ? true
                          : Boolean(formValues[field.key])}
                        disabled={isProgramCatalog && isRequestsProgramsView && !editingRecord && field.key === 'accepts_song_requests'}
                        onChange={(event) => handleFieldChange(event, field)}
                        type="checkbox"
                      />
                      <span>{field.label}</span>
                    </>
                  ) : (
                    <>
                      <span>{field.label}{field.required && <span className="required-mark"> *</span>}</span>
                      {field.type === 'select' ? (
                        <select
                          disabled={isProgramCatalog && isRequestsProgramsView && !editingRecord && field.key === 'status'}
                          onChange={(event) => handleFieldChange(event, field)}
                          required={field.required}
                          value={formValues[field.key]}
                        >
                          {(isProgramCatalog && isRequestsProgramsView && !editingRecord && field.key === 'status'
                            ? [config.activeStatus || 'активна']
                            : field.options
                          ).map((option) => <option key={option} value={option}>{option}</option>)}
                        </select>
                      ) : field.type === 'textarea' ? (
                        <textarea
                          maxLength={field.maxLength}
                          onChange={(event) => handleFieldChange(event, field)}
                          required={field.required}
                          rows={3}
                          value={formValues[field.key]}
                        />
                      ) : (
                        <input
                          max={field.max}
                          maxLength={field.maxLength}
                          min={field.min}
                          onChange={(event) => handleFieldChange(event, field)}
                          pattern={field.pattern}
                          placeholder={field.placeholder}
                          required={field.required}
                          step={field.step}
                          title={field.title}
                          type={field.type}
                          value={formValues[field.key]}
                        />
                      )}
                      {fieldErrors[field.key] && (
                        <span className="catalog-field-error">{fieldErrors[field.key]}</span>
                      )}
                    </>
                  )}
                </label>
              ))}
              <div className="catalog-form-actions">
                <button className="button button-secondary" disabled={isSaving} onClick={closeForm} type="button">
                  Отмена
                </button>
                <button className="button button-primary" disabled={isSaving} type="submit">
                  {isSaving ? 'Сохраняем…' : editingRecord ? 'Сохранить' : 'Добавить'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  )
}

export default CatalogRoutePage
