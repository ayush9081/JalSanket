import { useEffect, useId, useRef, useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  Loader2,
  LocateFixed,
  MapPin,
  Save,
  Search,
  Star,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react'
import api from '../../api/client'
import {
  PRESET_LOCATIONS,
  locationAreaName,
  locationDisplayLabel,
} from '../../config/locations'
import { useLanguage } from '../../context/LanguageContext'
import { useLocation } from '../../context/LocationContext'
import { formatCoordinates } from '../../utils/format'
import { placeSourceLabelKey } from '../../utils/places'

const MAX_SAVED = 20
const GENERIC_PLACE_TYPES = new Set(['yes', 'no', 'unclassified', 'unknown', 'other'])
const SEARCH_DEBOUNCE_MS = 300
const MIN_SEARCH_LENGTH = 2
const SEARCH_LIMIT = 8

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Unified location selector shared by the dashboard, flood map and shelter
 * locator: one searchable combobox with grouped presets (Patna areas, other
 * cities, saved places), live India-wide geocoding results, device GPS and
 * saving.
 */
export default function LocationBar({ compact = false, className = '' }) {
  const { t, language } = useLanguage()
  const {
    activeLocation,
    savedLocations,
    savedLoading,
    savedError,
    gpsState,
    selectPreset,
    selectSavedLocation,
    selectSearchPlace,
    requestGps,
    clearGpsState,
    saveLocation,
    removeSavedLocation,
    makePrimarySaved,
  } = useLocation()

  const uid = useId()
  const pickerWrapRef = useRef(null)
  const triggerRef = useRef(null)
  const searchInputRef = useRef(null)
  const saveInputRef = useRef(null)
  const listboxId = `${uid}-location-listbox`

  // Unified searchable location picker
  const [pickerOpen, setPickerOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(-1)
  const [requestState, setRequestState] = useState({
    key: '',
    status: 'idle',
    results: null,
  })

  // Save-location panel
  const [saveOpen, setSaveOpen] = useState(false)
  const [saveLabel, setSaveLabel] = useState('')
  const [makePrimary, setMakePrimary] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saveSuccess, setSaveSuccess] = useState('')

  const [busy, setBusy] = useState('')
  const [savedActionError, setSavedActionError] = useState('')

  const activeLabel = locationDisplayLabel(activeLocation, t)
  const lat = Number(activeLocation.lat)
  const lng = Number(activeLocation.lng)

  const patnaPresets = PRESET_LOCATIONS.filter((preset) => preset.local)
  const cityPresets = PRESET_LOCATIONS.filter((preset) => !preset.local)

  const trimmedQuery = query.trim()
  const queryReady = trimmedQuery.length >= MIN_SEARCH_LENGTH
  const requestKey = `${trimmedQuery}|${language}|${SEARCH_LIMIT}`

  const closePicker = () => {
    setPickerOpen(false)
    setQuery('')
    setActiveIndex(-1)
  }

  // Auto-hide the saved confirmation after a few seconds.
  useEffect(() => {
    if (!saveSuccess) return undefined
    const timer = window.setTimeout(() => setSaveSuccess(''), 5000)
    return () => window.clearTimeout(timer)
  }, [saveSuccess])

  useEffect(() => {
    if (saveOpen) saveInputRef.current?.focus()
  }, [saveOpen])

  // Focus the live search field as soon as the picker opens.
  useEffect(() => {
    if (!pickerOpen) return undefined
    const frame = window.requestAnimationFrame(() => searchInputRef.current?.focus())
    return () => window.cancelAnimationFrame(frame)
  }, [pickerOpen])

  // Debounced live geocoding lookup (Photon primary + OSM fallback via backend).
  useEffect(() => {
    if (!pickerOpen || !queryReady) return undefined
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      api
        .get('/places/search', {
          params: { q: trimmedQuery, lang: language, limit: SEARCH_LIMIT },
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
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [pickerOpen, queryReady, trimmedQuery, language, requestKey])

  // Outside click / tap closes the dropdown.
  useEffect(() => {
    if (!pickerOpen) return undefined
    const handlePointerDown = (event) => {
      if (pickerWrapRef.current && !pickerWrapRef.current.contains(event.target)) {
        setPickerOpen(false)
        setQuery('')
        setActiveIndex(-1)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('touchstart', handlePointerDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('touchstart', handlePointerDown)
    }
  }, [pickerOpen])

  const matchedState = requestState.key === requestKey ? requestState : null
  const searchState = !pickerOpen || !queryReady
    ? 'idle'
    : matchedState
      ? matchedState.status
      : 'loading'
  const liveResults =
    searchState === 'done' && Array.isArray(matchedState?.results)
      ? matchedState.results
      : []

  // Filter presets and saved places locally while typing.
  const normalizedQuery = normalizeText(query)
  const matchesQuery = (...values) =>
    !normalizedQuery ||
    values.some((value) => normalizeText(value).includes(normalizedQuery))

  const savedItems = savedLocations
    .filter((saved) => matchesQuery(saved.label, saved.area_name))
    .map((saved) => ({
      key: `saved:${saved.id}`,
      kind: 'saved',
      label: saved.label,
      sublabel: saved.area_name,
      saved,
    }))

  const patnaItems = patnaPresets
    .filter((preset) =>
      matchesQuery(t(`location.presets.${preset.id}`), preset.areaName, preset.id),
    )
    .map((preset) => ({
      key: `preset:${preset.id}`,
      kind: 'preset',
      id: preset.id,
      label: t(`location.presets.${preset.id}`),
    }))

  const cityItems = cityPresets
    .filter((preset) =>
      matchesQuery(t(`location.presets.${preset.id}`), preset.areaName, preset.id),
    )
    .map((preset) => ({
      key: `preset:${preset.id}`,
      kind: 'preset',
      id: preset.id,
      label: t(`location.presets.${preset.id}`),
    }))

  const placeItems = liveResults.map((place, index) => ({
    key: `place:${place.place_id || `${place.lat},${place.lng}`}-${index}`,
    kind: 'place',
    place,
    label: place.name || place.label,
    sublabel: place.label,
  }))

  const groups = []
  if (savedItems.length > 0) {
    groups.push({ key: 'saved', label: t('location.bar.groupSaved'), items: savedItems })
  }
  if (patnaItems.length > 0) {
    groups.push({ key: 'patna', label: t('location.bar.groupPatna'), items: patnaItems })
  }
  if (cityItems.length > 0) {
    groups.push({ key: 'cities', label: t('location.bar.groupCities'), items: cityItems })
  }
  if (placeItems.length > 0) {
    groups.push({
      key: 'places',
      label: t('location.picker.results'),
      items: placeItems,
    })
  }
  const allOptions = groups.flatMap((group) => group.items)
  const safeActiveIndex =
    activeIndex >= 0 && activeIndex < allOptions.length ? activeIndex : -1
  const activeOptionId =
    pickerOpen && safeActiveIndex >= 0
      ? `${listboxId}-option-${safeActiveIndex}`
      : undefined

  const chooseOption = (item) => {
    if (!item) return
    setSaveSuccess('')
    if (item.kind === 'preset') {
      selectPreset(item.id)
    } else if (item.kind === 'saved' && item.saved) {
      selectSavedLocation(item.saved)
    } else if (item.kind === 'place' && item.place) {
      selectSearchPlace(item.place)
    }
    closePicker()
    window.requestAnimationFrame(() => triggerRef.current?.focus())
  }

  const togglePicker = () => {
    setSaveSuccess('')
    setSaveOpen(false)
    if (pickerOpen) {
      closePicker()
      return
    }
    setQuery('')
    setActiveIndex(-1)
    setPickerOpen(true)
  }

  const toggleSave = () => {
    closePicker()
    setSaveOpen((open) => !open)
    setSaveError('')
  }

  const handleClearQuery = () => {
    setQuery('')
    setActiveIndex(-1)
    searchInputRef.current?.focus()
  }

  const handleSearchKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (allOptions.length === 0) return
      setActiveIndex((index) =>
        index < 0 || index >= allOptions.length - 1 ? 0 : index + 1,
      )
    } else if (event.key === 'ArrowUp') {
      if (allOptions.length === 0) return
      event.preventDefault()
      setActiveIndex((index) =>
        index <= 0 ? allOptions.length - 1 : index - 1,
      )
    } else if (event.key === 'Enter') {
      if (allOptions.length === 0) return
      event.preventDefault()
      chooseOption(allOptions[safeActiveIndex >= 0 ? safeActiveIndex : 0])
    } else if (event.key === 'Escape') {
      if (!pickerOpen) return
      event.preventDefault()
      closePicker()
      window.requestAnimationFrame(() => triggerRef.current?.focus())
    } else if (event.key === 'Tab') {
      closePicker()
    }
  }

  const handleTriggerKeyDown = (event) => {
    if (event.key === 'ArrowDown' && !pickerOpen) {
      event.preventDefault()
      setQuery('')
      setActiveIndex(-1)
      setPickerOpen(true)
    }
  }

  const handleGps = async () => {
    setSaveSuccess('')
    const result = await requestGps()
    if (result) closePicker()
  }

  const handleSave = async (event) => {
    event.preventDefault()
    const label = saveLabel.trim()
    if (!label) {
      setSaveError(t('location.bar.labelRequired'))
      return
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setSaveError(t('location.bar.savedError'))
      return
    }
    setSaving(true)
    setSaveError('')
    try {
      const created = await saveLocation({
        label,
        areaName: locationAreaName(activeLocation),
        lat,
        lng,
        isPrimary: makePrimary || savedLocations.length === 0,
      })
      setSaveOpen(false)
      setSaveLabel('')
      setMakePrimary(false)
      setSaveSuccess(t('location.bar.savedSuccess', { label: created.label }))
    } catch (error) {
      const detail = error?.response?.data?.detail
      setSaveError(typeof detail === 'string' && detail ? detail : t('location.bar.savedError'))
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteSaved = async (saved) => {
    const confirmed = window.confirm(t('location.bar.deleteConfirm', { label: saved.label }))
    if (!confirmed) return
    setBusy(`delete:${saved.id}`)
    setSavedActionError('')
    try {
      await removeSavedLocation(saved.id)
    } catch {
      setSavedActionError(t('location.bar.deleteError'))
    } finally {
      setBusy('')
    }
  }

  const handleMakePrimary = async (saved) => {
    setBusy(`primary:${saved.id}`)
    setSavedActionError('')
    try {
      await makePrimarySaved(saved.id)
    } catch {
      setSavedActionError(t('location.bar.primaryError'))
    } finally {
      setBusy('')
    }
  }

  const gpsBusy = gpsState.status === 'requesting'
  const gpsMessageKey =
    gpsState.status === 'denied'
      ? 'location.gps.denied'
      : gpsState.status === 'timeout'
        ? 'location.gps.timeout'
        : gpsState.status === 'unavailable'
          ? 'location.gps.unavailable'
          : gpsState.status === 'granted'
            ? 'location.gps.ready'
            : null
  const gpsIsError = gpsMessageKey && gpsState.status !== 'granted'

  let runningOptionIndex = -1

  return (
    <section
      aria-labelledby={`${uid}-title`}
      data-testid="location-bar"
      className={`glass-card relative p-3 sm:p-5 ${className}`}
    >
      <div className="flex flex-col gap-0.5 sm:gap-1">
        <p
          id={`${uid}-title`}
          className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-[0.12em] text-ink-600 sm:gap-1.5 sm:text-[10px] sm:tracking-[0.18em]"
        >
          <MapPin size={12} className="text-brand-700 sm:hidden" aria-hidden="true" />
          <MapPin size={13} className="hidden text-brand-700 sm:block" aria-hidden="true" />
          {t('location.bar.eyebrow')}
        </p>
        <p
          data-testid="location-active-label"
          className="font-display text-base font-bold leading-snug text-ink-950 sm:text-xl"
        >
          {activeLabel}
        </p>
        {Number.isFinite(lat) && Number.isFinite(lng) ? (
          <p className="text-[10px] font-medium text-ink-600 sm:text-[11px]">
            {formatCoordinates(lat, lng)}
            {activeLocation.kind === 'gps' ? ` · ${t('location.kind.gps')}` : ''}
          </p>
        ) : null}
      </div>

      {/* Unified searchable location picker (combobox) */}
      <div ref={pickerWrapRef} className="relative mt-2 sm:mt-3">
        <button
          ref={triggerRef}
          type="button"
          id={`${uid}-trigger`}
          data-testid="location-picker-trigger"
          aria-haspopup="listbox"
          aria-expanded={pickerOpen}
          aria-controls={pickerOpen ? listboxId : undefined}
          aria-label={`${t('location.bar.selectLabel')}: ${activeLabel}`}
          onClick={togglePicker}
          onKeyDown={handleTriggerKeyDown}
          className={`input-field flex min-h-[48px] w-full cursor-pointer items-center gap-2 py-2 pl-3.5 pr-10 text-left text-sm font-semibold ${
            pickerOpen ? 'border-brand-600/40 ring-2 ring-brand-600/15' : ''
          }`}
        >
          <Search size={15} className="shrink-0 text-brand-700" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">{activeLabel}</span>
        </button>
        <ChevronDown
          size={16}
          className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-600 transition-transform duration-200 ${
            pickerOpen ? 'rotate-180 text-brand-800' : ''
          }`}
          aria-hidden="true"
        />

        {pickerOpen ? (
          <div
            id={`${uid}-panel`}
            data-testid="location-picker-panel"
            className="location-picker-panel absolute inset-x-0 top-[calc(100%+6px)] z-40 overflow-hidden rounded-2xl border"
          >
            <div className="relative p-2">
              <label htmlFor={`${uid}-query`} className="sr-only">
                {t('location.picker.placeholder')}
              </label>
              <Search
                size={15}
                className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-ink-600"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                id={`${uid}-query`}
                data-testid="location-picker-search"
                type="text"
                role="combobox"
                aria-expanded={pickerOpen}
                aria-controls={listboxId}
                aria-autocomplete="list"
                aria-activedescendant={activeOptionId}
                aria-label={t('location.picker.placeholder')}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setActiveIndex(-1)
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder={t('location.picker.placeholder')}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                maxLength={120}
                className={`input-field min-h-[44px] py-2 pl-9 text-sm ${
                  searchState === 'loading' || query ? 'pr-10' : 'pr-3'
                }`}
              />
              {searchState === 'loading' ? (
                <Loader2
                  size={15}
                  className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2 animate-spin text-brand-700"
                  aria-hidden="true"
                />
              ) : query ? (
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={handleClearQuery}
                  aria-label={t('placeSearch.clear')}
                  title={t('placeSearch.clear')}
                  className="absolute right-2 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-ink-600 transition hover:bg-ink-950/[0.05] hover:text-ink-950"
                >
                  <X size={15} aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <div
              id={listboxId}
              role="listbox"
              aria-label={t('location.bar.selectLabel')}
              className="max-h-[min(46vh,288px)] overflow-y-auto border-t border-ink-950/[0.08] p-1.5"
            >
              {groups.map((group) => (
                <div
                  key={group.key}
                  role="group"
                  aria-label={group.label}
                  className="mb-0.5 last:mb-0"
                >
                  <p
                    role="presentation"
                    className="px-2.5 pb-1 pt-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-ink-600"
                  >
                    {group.label}
                  </p>
                  {group.items.map((item) => {
                    runningOptionIndex += 1
                    const optionIndex = runningOptionIndex
                    const highlighted = optionIndex === safeActiveIndex
                    const sourceKey =
                      item.kind === 'place' ? placeSourceLabelKey(item.place) : null
                    return (
                      <button
                        key={item.key}
                        id={`${listboxId}-option-${optionIndex}`}
                        type="button"
                        role="option"
                        aria-selected={highlighted}
                        tabIndex={-1}
                        onMouseDown={(event) => event.preventDefault()}
                        onMouseEnter={() => setActiveIndex(optionIndex)}
                        onClick={() => chooseOption(item)}
                        className={`flex min-h-[44px] w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                          highlighted
                            ? 'bg-brand-600/15 text-ink-950'
                            : 'hover:bg-ink-950/[0.04]'
                        }`}
                      >
                        {item.kind === 'saved' && item.saved?.is_primary ? (
                          <Star
                            size={15}
                            className="mt-0.5 shrink-0 fill-amber-700 text-amber-700"
                            aria-hidden="true"
                          />
                        ) : (
                          <MapPin
                            size={15}
                            className={`mt-0.5 shrink-0 ${
                              highlighted ? 'text-brand-700' : 'text-brand-700/80'
                            }`}
                            aria-hidden="true"
                          />
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="break-words text-sm font-semibold text-ink-950">
                              {item.label}
                            </span>
                            {item.kind === 'place' &&
                            item.place?.type &&
                            !GENERIC_PLACE_TYPES.has(String(item.place.type).toLowerCase()) ? (
                              <span className="rounded-full border border-ink-950/10 bg-white/70 px-1.5 py-0.5 text-[10px] font-semibold capitalize text-ink-600">
                                {String(item.place.type).replace(/_/g, ' ')}
                              </span>
                            ) : null}
                          </span>
                          {item.sublabel && item.sublabel !== item.label ? (
                            <span className="mt-0.5 block text-[11px] leading-snug text-ink-600 [overflow-wrap:anywhere]">
                              {item.sublabel}
                            </span>
                          ) : null}
                          {sourceKey ? (
                            <span className="mt-0.5 block text-[10px] font-medium text-ink-500">
                              {t(sourceKey)}
                            </span>
                          ) : null}
                        </span>
                      </button>
                    )
                  })}
                </div>
              ))}

              {queryReady && searchState === 'loading' ? (
                <p
                  role="status"
                  className="flex items-center gap-2 px-2.5 py-2.5 text-xs text-ink-700"
                >
                  <Loader2 size={14} className="animate-spin text-brand-700" aria-hidden="true" />
                  {t('placeSearch.searching')}
                </p>
              ) : null}
              {queryReady && searchState === 'error' ? (
                <p
                  role="alert"
                  className="flex items-start gap-2 px-2.5 py-2.5 text-xs leading-relaxed text-amber-800"
                >
                  <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{t('placeSearch.error')}</span>
                </p>
              ) : null}
              {queryReady && searchState === 'done' && placeItems.length === 0 ? (
                <p role="status" className="px-2.5 py-2.5 text-xs leading-relaxed text-ink-700">
                  {t('placeSearch.empty')}
                </p>
              ) : null}
              {trimmedQuery.length === 1 ? (
                <p role="status" className="px-2.5 py-2.5 text-xs leading-relaxed text-ink-600">
                  {t('location.picker.hint')}
                </p>
              ) : null}
            </div>

            <p className="border-t border-ink-950/[0.08] px-3 py-2 text-[10px] leading-snug text-ink-500">
              {t('placeSearch.attribution')}
            </p>
          </div>
        ) : null}
      </div>

      {/* Actions: GPS + Save side by side */}
      <div className="mt-1.5 grid grid-cols-2 items-stretch gap-1.5 sm:mt-2 sm:gap-2">
        <button
          type="button"
          onClick={handleGps}
          disabled={gpsBusy}
          aria-label={t('location.bar.gps')}
          title={t('location.bar.gps')}
          className="btn btn-secondary min-h-[44px] min-w-0 whitespace-normal px-2 py-1.5 text-center text-[11px] leading-tight sm:px-3 sm:py-2 sm:text-xs"
        >
          {gpsBusy ? (
            <Loader2 size={14} className="shrink-0 animate-spin" aria-hidden="true" />
          ) : (
            <LocateFixed size={14} className="shrink-0" aria-hidden="true" />
          )}
          <span className="min-w-0">
            {gpsBusy ? t('location.bar.gpsRequesting') : t('location.bar.gps')}
          </span>
        </button>
        <button
          type="button"
          onClick={toggleSave}
          aria-expanded={saveOpen}
          aria-controls={`${uid}-save`}
          disabled={savedLocations.length >= MAX_SAVED && !saveOpen}
          className={`btn min-h-[44px] min-w-0 whitespace-normal border px-2 py-1.5 text-center text-[11px] leading-tight sm:px-3 sm:py-2 sm:text-xs ${
            saveOpen
              ? 'neu-inset-sm border-brand-600/30 text-brand-800'
              : 'neu-raised-sm border-white/60 text-ink-900 hover:border-white/85'
          }`}
        >
          <Save size={14} className="shrink-0" aria-hidden="true" />
          <span className="min-w-0">{t('location.bar.save')}</span>
        </button>
      </div>

      {/* GPS status */}
      {gpsMessageKey ? (
        <div
          role="status"
          className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs leading-relaxed ${
            gpsIsError
              ? 'border-amber-600/30 bg-amber-600/10 text-amber-800'
              : 'border-emerald-600/30 bg-emerald-600/10 text-emerald-800'
          }`}
        >
          {gpsIsError ? (
            <TriangleAlert size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          )}
          <span className="min-w-0 flex-1">{t(gpsMessageKey)}</span>
          <button
            type="button"
            onClick={clearGpsState}
            aria-label={t('location.dismiss')}
            className="-m-2 inline-flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-current opacity-80 transition hover:bg-ink-950/[0.06] hover:opacity-100"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {saveSuccess ? (
        <p
          role="status"
          className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-600/30 bg-emerald-600/10 px-3 py-2 text-xs font-medium leading-relaxed text-emerald-800"
        >
          <CheckCircle2 size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{saveSuccess}</span>
        </p>
      ) : null}

      {/* Save panel */}
      {saveOpen ? (
        <form
          id={`${uid}-save`}
          onSubmit={handleSave}
          className="mt-3 rounded-2xl border border-ink-950/10 bg-white/75 p-3"
        >
          <p className="text-xs font-semibold text-ink-900">
            {t('location.bar.saveFor', { label: activeLabel })}
          </p>
          <label htmlFor={`${uid}-label`} className="mt-2 block text-[11px] font-medium text-ink-600">
            {t('location.bar.saveLabel')}
          </label>
          <input
            ref={saveInputRef}
            id={`${uid}-label`}
            type="text"
            value={saveLabel}
            onChange={(event) => setSaveLabel(event.target.value)}
            placeholder={t('location.bar.saveLabelPlaceholder')}
            maxLength={40}
            autoComplete="off"
            className="input-field mt-1 min-h-[44px] py-2 text-sm"
          />
          <label className="mt-2 flex min-h-[44px] cursor-pointer items-center gap-2.5 text-xs text-ink-700">
            <input
              type="checkbox"
              checked={makePrimary || savedLocations.length === 0}
              disabled={savedLocations.length === 0}
              onChange={(event) => setMakePrimary(event.target.checked)}
              className="h-4 w-4 rounded border-ink-950/15 bg-paper-light accent-brand-600"
            />
            <span>
              {savedLocations.length === 0
                ? t('location.bar.firstIsPrimary')
                : t('location.bar.savePrimary')}
            </span>
          </label>
          {saveError ? (
            <p role="alert" className="mt-1 text-xs leading-relaxed text-rose-700">
              {saveError}
            </p>
          ) : null}
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="submit" disabled={saving} className="btn btn-primary min-h-[44px] px-3 py-2 text-sm">
              {saving ? (
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              ) : (
                <Save size={15} aria-hidden="true" />
              )}
              {saving ? t('location.bar.saving') : t('location.bar.saveSubmit')}
            </button>
            <button
              type="button"
              onClick={() => {
                setSaveOpen(false)
                setSaveError('')
              }}
              className="btn btn-ghost min-h-[44px] border border-ink-950/10 px-3 py-2 text-sm"
            >
              {t('location.bar.cancel')}
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-ink-600">
            {t('location.bar.savedLimitNote', { count: savedLocations.length, max: MAX_SAVED })}
          </p>
        </form>
      ) : null}

      {/* Saved location chips */}
      {!compact && savedLocations.length > 0 ? (
        <div className="mt-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-600">
            {t('location.bar.savedTitle')}
          </p>
          <ul className="mt-1.5 flex flex-wrap gap-2">
            {savedLocations.map((saved) => {
              const isActive = activeLocation.kind === 'saved' && activeLocation.id === saved.id
              return (
                <li
                  key={saved.id}
                  className={`inline-flex max-w-full items-center overflow-hidden rounded-xl border ${
                    isActive
                      ? 'neu-inset-sm border-brand-600/30'
                      : 'neu-raised-sm border-white/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectSavedLocation(saved)}
                    aria-pressed={isActive}
                    className="inline-flex min-h-[44px] min-w-0 items-center gap-1.5 px-3 text-xs font-semibold text-ink-950 transition hover:text-ink-950"
                  >
                    {saved.is_primary ? (
                      <Star size={13} className="shrink-0 fill-amber-700 text-amber-700" aria-hidden="true" />
                    ) : (
                      <MapPin size={13} className="shrink-0 text-ink-600" aria-hidden="true" />
                    )}
                    <span className="max-w-[130px] truncate">{saved.label}</span>
                    {saved.is_primary ? (
                      <span className="sr-only">({t('location.bar.primary')})</span>
                    ) : null}
                  </button>
                  {!saved.is_primary ? (
                    <button
                      type="button"
                      onClick={() => handleMakePrimary(saved)}
                      disabled={busy === `primary:${saved.id}`}
                      aria-label={t('location.bar.makePrimaryAria', { label: saved.label })}
                      title={t('location.bar.makePrimaryAria', { label: saved.label })}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center border-l border-ink-950/10 text-ink-600 transition hover:bg-amber-600/10 hover:text-amber-800 disabled:opacity-50"
                    >
                      {busy === `primary:${saved.id}` ? (
                        <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <Star size={14} aria-hidden="true" />
                      )}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => handleDeleteSaved(saved)}
                    disabled={busy === `delete:${saved.id}`}
                    aria-label={t('location.bar.deleteAria', { label: saved.label })}
                    title={t('location.bar.deleteAria', { label: saved.label })}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center border-l border-ink-950/10 text-ink-600 transition hover:bg-rose-600/10 hover:text-rose-800 disabled:opacity-50"
                  >
                    {busy === `delete:${saved.id}` ? (
                      <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Trash2 size={14} aria-hidden="true" />
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}

      {savedLoading && savedLocations.length === 0 ? (
        <p className="mt-2 text-[11px] text-ink-600">{t('location.bar.savedLoading')}</p>
      ) : null}
      {savedError ? (
        <p className="mt-2 text-[11px] leading-relaxed text-amber-800/90">
          {t('location.bar.savedLoadError')}
        </p>
      ) : null}
      {savedActionError ? (
        <p role="alert" className="mt-2 text-[11px] leading-relaxed text-rose-700">
          {savedActionError}
        </p>
      ) : null}
    </section>
  )
}
