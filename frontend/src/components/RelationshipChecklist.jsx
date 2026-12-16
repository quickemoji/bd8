import { useEffect, useState } from 'react'
import { Check, Save } from 'lucide-react'
import { fetchResourcePage } from '../api'
import { catalogPageSize } from '../catalogs'

function getErrorMessage(error) {
  const data = error.response?.data
  if (typeof data?.detail === 'string') return data.detail
  if (data && typeof data === 'object') {
    const messages = Object.values(data)
      .flatMap((value) => (Array.isArray(value) ? value : [value]))
      .filter((value) => typeof value === 'string')
    if (messages.length) return messages.join(' ')
  }
  return 'Не удалось сохранить связи. Проверьте соединение и попробуйте ещё раз.'
}

export default function RelationshipChecklist({
  title,
  searchLabel,
  endpoint,
  idField,
  labelFor,
  initialRecords,
  canEdit,
  onSave,
}) {
  const [selected, setSelected] = useState(
    () => new Map(initialRecords.map((record) => [record[idField], record])),
  )
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [results, setResults] = useState([])
  const [resultCount, setResultCount] = useState(0)
  const [isSearching, setIsSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    const term = query.trim()
    if (!canEdit || term.length < 2) return () => { active = false }

    const timer = window.setTimeout(async () => {
      setIsSearching(true)
      setSearchError('')
      try {
        const data = await fetchResourcePage(endpoint, page, term)
        if (active) {
          setResults(data.results || [])
          setResultCount(data.count || 0)
        }
      } catch (error) {
        if (active) setSearchError(getErrorMessage(error))
      } finally {
        if (active) setIsSearching(false)
      }
    }, 250)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [canEdit, endpoint, page, query])

  const toggle = (record) => {
    const id = record[idField]
    setSelected((current) => {
      const updated = new Map(current)
      if (updated.has(id)) updated.delete(id)
      else updated.set(id, record)
      return updated
    })
    setNotice('')
    setSaveError('')
  }

  const handleSave = async () => {
    setIsSaving(true)
    setNotice('')
    setSaveError('')
    try {
      await onSave(Array.from(selected.keys()))
      setNotice('Связи сохранены.')
    } catch (error) {
      setSaveError(getErrorMessage(error))
    } finally {
      setIsSaving(false)
    }
  }

  const selectedRecords = Array.from(selected.values())
  const candidateRecords = results.filter((record) => !selected.has(record[idField]))
  const totalPages = Math.max(1, Math.ceil(resultCount / catalogPageSize))

  return (
    <section className="relationship-card">
      <header className="relationship-card-heading">
        <div>
          <h2>{title}</h2>
          <p>{selectedRecords.length} выбрано</p>
        </div>
        {canEdit && (
          <button
            className="button button-primary relationship-save-button"
            disabled={isSaving}
            onClick={handleSave}
            type="button"
          >
            <Save size={16} />
            {isSaving ? 'Сохраняем…' : 'Сохранить'}
          </button>
        )}
      </header>

      {canEdit && (
        <div className="relationship-search">
          <label htmlFor={`search-${endpoint}`}>{searchLabel}</label>
          <input
            id={`search-${endpoint}`}
            onChange={(event) => {
              setQuery(event.target.value)
              setPage(1)
              setResults([])
              setResultCount(0)
              setSearchError('')
              setIsSearching(false)
            }}
            placeholder="Введите не менее двух символов"
            type="search"
            value={query}
          />
          {isSearching && <span className="related-picker-hint">Ищем…</span>}
          {searchError && <p className="relationship-error" role="alert">{searchError}</p>}
        </div>
      )}

      <div className="relationship-options">
        {selectedRecords.map((record) => (
          <label className="relationship-option" key={record[idField]}>
            <input
              checked
              disabled={!canEdit || isSaving}
              onChange={() => toggle(record)}
              type="checkbox"
            />
            <span>{labelFor(record)}</span>
          </label>
        ))}
        {candidateRecords.map((record) => (
          <label className="relationship-option" key={record[idField]}>
            <input
              checked={false}
              disabled={isSaving}
              onChange={() => toggle(record)}
              type="checkbox"
            />
            <span>{labelFor(record)}</span>
          </label>
        ))}
        {!selectedRecords.length && !candidateRecords.length && (
          <p className="relationship-empty">
            {canEdit
              ? 'Нет выбранных записей. Найдите и отметьте нужные варианты.'
              : 'Связанные записи пока не выбраны.'}
          </p>
        )}
      </div>

      {canEdit && candidateRecords.length === 0 && query.trim().length >= 2 && !isSearching && !searchError && (
        <p className="related-picker-hint">Другие варианты не найдены.</p>
      )}
      {canEdit && totalPages > 1 && query.trim().length >= 2 && (
        <nav aria-label={`Страницы: ${title}`} className="relationship-pagination">
          <button
            className="button button-secondary"
            disabled={page === 1 || isSearching}
            onClick={() => setPage((current) => current - 1)}
            type="button"
          >
            Назад
          </button>
          <span>Страница {page} из {totalPages}</span>
          <button
            className="button button-secondary"
            disabled={page === totalPages || isSearching}
            onClick={() => setPage((current) => current + 1)}
            type="button"
          >
            Далее
          </button>
        </nav>
      )}

      {(saveError || notice) && (
        <p className={saveError ? 'relationship-error' : 'relationship-success'} role={saveError ? 'alert' : 'status'}>
          {saveError || <><Check size={15} />{notice}</>}
        </p>
      )}
    </section>
  )
}
