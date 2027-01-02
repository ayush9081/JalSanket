import { useEffect, useId, useRef, useState } from 'react'
import { Loader2, MapPin, Search, TriangleAlert, X } from 'lucide-react'
import api from '../../api/client'
import { useLanguage } from '../../context/LanguageContext'
import { placeFullLabel, placeSourceLabelKey } from '../../utils/places'

const DEFAULT_DEBOUNCE_MS = 280
const DEFAULT_MIN_LENGTH = 2
const DEFAULT_LIMIT = 8

/**
 * India-wide place autocomplete (villages, hamlets, localities, towns, cities).
 *
 * Uses the shared `/places/search` endpoint (OpenStreetMap Nominatim +
 * Open-Meteo, India-filtered and ranked) and is a controlled combobox:
 * free text stays editable, suggestions are keyboard accessible, and picking
 * one calls `onSelect(place)` so callers can update coordinates or filters.
 */
export default function PlaceAutocomplete({
  id,
  value,
  onChange,
  onSelect,
  placeholder = '',
  className = '',
  inputClassName = '',
  containerClassName = '',
  showIcon = true,
  clearable = true,
  clearLabel,
  minLength = DEFAULT_MIN_LENGTH,
  debounceMs = DEFAULT_DEBOUNCE_MS,
  limit = DEFAULT_LIMIT,
  maxLength = 120,
  getDisplayValue,
  onClear,
  ariaInvalid = false,
  ariaDescribedBy,
  autoFocus = false,
  listZIndexClass = 'z-40',
}) {
  const { t, language } = useLanguage()
  const uid = useId()
  const listboxId = `${id || uid}-place-listbox`
  const inputRef = useRef(null)
  const wrapRef = useRef(null)

  const [active, setActive] = useState(false)
  const [requestState, setRequestState] = useState({
    key: '',
    status: 'idle',
    results: null,
  })
  const [activeIndex, setActiveIndex] = useState(-1)

  const trimmed = value.trim()
  const queryReady = trimmed.length >= minLength
  const requestKey = `${trimmed}|${language}|${limit}`

  // Debounced lookup. Only runs while the user is interacting with the field
  // (active) so pre-filled area names do not fire unsolicited requests.
  useEffect(() => {
    if (!active || !queryReady) return undefined
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      api
        .get('/places/search', {
          params: { q: trimmed, lang: language, limit },
          signal: controller.signal,
        })
        .then(({ data }) => {
          if (controller.signal.aborted) return
          setRequestState({
            key: requestKey,
            status: 'done',
            results: Array.isArray(data?.results) ? data.results : [],
          })
        })
        .catch((error) => {
          if (controller.signal.aborted || error?.code === 'ERR_CANCELED') return
          setRequestState({ key: requestKey, status: 'error', results: null })
        })
    }, debounceMs)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [active, queryReady, trimmed, language, limit, debounceMs, requestKey])

  // Close the suggestion panel when clicking/tapping elsewhere.
  useEffect(() => {
    if (!active) return undefined
    const handlePointerDown = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) {
        setActive(false)
        setActiveIndex(-1)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('touchstart', handlePointerDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('touchstart', handlePointerDown)
    }
  }, [active])

  const showList = active && queryReady
  const matchedState = requestState.key === requestKey ? requestState : null
  const searchState = !showList ? 'idle' : matchedState ? matchedState.status : 'loading'
  const results = matchedState?.status === 'done' ? matchedState.results : null
  const options = Array.isArray(results) ? results : []
  const safeActiveIndex =
    activeIndex >= 0 && activeIndex < options.length ? activeIndex : -1

  // Keep the keyboard-highlighted suggestion visible in a scrollable list.
  useEffect(() => {
    if (!active || safeActiveIndex < 0) return
    const node = document.getElementById(`${listboxId}-option-${safeActiveIndex}`)
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ block: 'nearest' })
    }
  }, [active, safeActiveIndex, listboxId])

  const closeList = () => {
    setActive(false)
    setActiveIndex(-1)
  }

  const choosePlace = (place) => {
    if (!place) return
    const display = getDisplayValue
      ? getDisplayValue(place)
      : placeFullLabel(place, value)
    closeList()
    onChange(display)
    if (onSelect) onSelect(place)
  }

  const handleChange = (event) => {
    setActive(true)
    setActiveIndex(-1)
    onChange(event.target.value)
  }

  const handleClear = () => {
    closeList()
    onChange('')
    if (onClear) onClear()
    inputRef.current?.focus()
  }

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (!active) {
        setActive(true)
        return
      }
      if (options.length === 0) return
      setActiveIndex((index) =>
        index >= options.length - 1 ? 0 : Math.max(0, index + 1),
      )
    } else if (event.key === 'ArrowUp') {
      if (!showList || options.length === 0) return
      event.preventDefault()
      setActiveIndex((index) =>
        index <= 0 ? options.length - 1 : Math.min(options.length - 1, index - 1),
      )
    } else if (event.key === 'Enter') {
      if (!showList || options.length === 0) return
      // Pick the highlighted suggestion (or the first one) instead of
      // submitting a parent form while suggestions are visible.
      event.preventDefault()
      choosePlace(options[safeActiveIndex >= 0 ? safeActiveIndex : 0])
    } else if (event.key === 'Escape' && (active || showList)) {
      event.preventDefault()
      closeList()
    } else if (event.key === 'Tab') {
      closeList()
    }
  }

  const handleBlur = (event) => {
    if (wrapRef.current && !wrapRef.current.contains(event.relatedTarget)) {
      closeList()
    }
  }

  const handleFocus = (event) => {
    setActive(true)
    if (event.target && typeof event.target.select === 'function' && !value) {
      event.target.select()
    }
  }

  const activeOptionId =
    showList && safeActiveIndex >= 0
      ? `${listboxId}-option-${safeActiveIndex}`
      : undefined

  const resolvedClearLabel = clearLabel || t('placeSearch.clear')

  return (
    <div ref={wrapRef} className={`relative ${containerClassName}`}>
      {showIcon ? (
        <Search
          size={15}
          className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-ink-600"
          aria-hidden="true"
        />
      ) : null}
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        aria-expanded={showList}
        aria-controls={showList ? listboxId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={activeOptionId}
        aria-invalid={ariaInvalid || undefined}
        aria-describedby={ariaDescribedBy || undefined}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
        onBlur={handleBlur}
        placeholder={placeholder}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        maxLength={maxLength}
        autoFocus={autoFocus}
        className={`input-field min-h-[44px] py-2 text-sm ${
          showIcon ? 'pl-9' : 'pl-3'
        } ${clearable && value ? 'pr-10' : 'pr-3'} ${className} ${inputClassName}`}
      />
      {searchState === 'loading' ? (
        <Loader2
          size={15}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-brand-700"
          aria-hidden="true"
        />
      ) : clearable && value ? (
        <button
          type="button"
          onClick={handleClear}
          aria-label={resolvedClearLabel}
          title={resolvedClearLabel}
          className="absolute right-0.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-ink-600 transition hover:bg-ink-950/[0.05] hover:text-ink-950"
        >
          <X size={15} aria-hidden="true" />
        </button>
      ) : null}

      {showList ? (
        <div
          className={`absolute inset-x-0 top-[calc(100%+6px)] ${listZIndexClass} overflow-hidden rounded-2xl border border-brand-600/25 bg-paper-light/95 shadow-card-deep backdrop-blur-xl`}
        >
          {options.length > 0 ? (
            <ul
              id={listboxId}
              role="listbox"
              aria-label={t('placeSearch.resultsLabel')}
              className="max-h-72 overflow-y-auto p-1.5"
            >
              {options.map((place, index) => {
                const highlighted = index === safeActiveIndex
                const sourceKey = placeSourceLabelKey(place)
                return (
                  <li
                    key={`${place.place_id || `${place.lat},${place.lng}`}-${index}`}
                    role="presentation"
                  >
                    <button
                      id={`${listboxId}-option-${index}`}
                      type="button"
                      role="option"
                      aria-selected={highlighted}
                      tabIndex={-1}
                      onMouseEnter={() => setActiveIndex(index)}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => choosePlace(place)}
                      className={`flex min-h-[48px] w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left transition ${
                        highlighted ? 'bg-brand-600/15 text-ink-950' : 'hover:bg-white/85'
                      }`}
                    >
                      <MapPin
                        size={15}
                        className={`mt-0.5 shrink-0 ${
                          highlighted ? 'text-brand-700' : 'text-brand-700/80'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="break-words text-sm font-semibold text-ink-950">
                            {place.name}
                          </span>
                          {place.type ? (
                            <span className="rounded-full border border-ink-950/10 bg-white/70 px-1.5 py-0.5 text-[10px] font-semibold capitalize text-ink-600">
                              {String(place.type).replace(/_/g, ' ')}
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-ink-600 [overflow-wrap:anywhere]">
                          {place.label}
                        </span>
                        {sourceKey ? (
                          <span className="mt-1 block text-[10px] font-medium text-ink-500">
                            {t(sourceKey)}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : searchState === 'error' ? (
            <p
              id={listboxId}
              role="alert"
              className="flex items-start gap-2 px-3.5 py-3 text-xs leading-relaxed text-amber-800"
            >
              <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{t('placeSearch.error')}</span>
            </p>
          ) : searchState === 'done' ? (
            <p
              id={listboxId}
              role="status"
              className="px-3.5 py-3 text-xs leading-relaxed text-ink-700"
            >
              {t('placeSearch.empty')}
            </p>
          ) : (
            <p
              id={listboxId}
              role="status"
              className="flex items-center gap-2 px-3.5 py-3 text-xs leading-relaxed text-ink-700"
            >
              <Loader2 size={14} className="animate-spin text-brand-700" aria-hidden="true" />
              {t('placeSearch.searching')}
            </p>
          )}
        </div>
      ) : null}
    </div>
  )
}
