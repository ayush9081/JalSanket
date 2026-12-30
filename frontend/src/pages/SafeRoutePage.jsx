import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowLeftRight,
  CheckCircle2,
  Clock3,
  Flag,
  Info,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Route as RouteIcon,
  Search,
  ShieldAlert,
  TriangleAlert,
  X,
} from 'lucide-react'
import api from '../api/client'
import MapView from '../components/map/MapView'
import {
  buildRouteHazardPopupHtml,
  buildRoutePointPopupHtml,
} from '../components/map/mapUtils'
import { PRESET_LOCATIONS, getPreset } from '../config/locations'
import { ROUTE_COLORS, ROUTE_HAZARD_COLORS } from '../config/mapStyles'
import { useLanguage } from '../context/LanguageContext'
import { useLocation } from '../context/LocationContext'
import { extractApiError } from '../utils/apiError'
import { formatCoordinates, formatDateTime, formatDistance, haversineKm } from '../utils/format'

/** Wait this long after the last keystroke before asking the backend for suggestions. */
const SEARCH_DEBOUNCE_MS = 450
const MIN_SEARCH_LENGTH = 2

function endpointFromPreset(preset) {
  return { presetId: preset.id, label: preset.areaName, lat: preset.lat, lng: preset.lng }
}

function initialEndpoints(activeLocation) {
  const activePreset = activeLocation.kind === 'preset' ? getPreset(activeLocation.id) : null
  const startPreset = activePreset && activePreset.local ? activePreset : getPreset('patna')
  const destinationId = startPreset.id === 'kankarbagh' ? 'patna' : 'kankarbagh'
  return {
    start: endpointFromPreset(startPreset),
    destination: endpointFromPreset(getPreset(destinationId)),
  }
}

function displayLabel(endpoint, t) {
  if (!endpoint) return ''
  if (endpoint.presetId) return t(`location.presets.${endpoint.presetId}`)
  return endpoint.label || formatCoordinates(endpoint.lat, endpoint.lng)
}

function formatDuration(minutes, t) {
  const total = Math.max(1, Math.round(Number(minutes) || 0))
  if (total < 60) return t('routesPage.results.minutes', { n: total })
  return t('routesPage.results.hoursMinutes', {
    h: Math.floor(total / 60),
    m: total % 60,
  })
}

function formatKm(value, t) {
  return t('routesPage.results.km', { value: Number(value || 0).toFixed(1) })
}

function EndpointCard({
  which,
  endpoint,
  t,
  language,
  picking,
  onPresetChange,
  onSelectPlace,
  onPickToggle,
  onUseMyLocation,
  gpsBusy,
}) {
  const isStart = which === 'start'
  const inputId = `route-${which}-search`
  const listboxId = `${inputId}-listbox`
  const roleLabel = isStart ? t('routesPage.start') : t('routesPage.destination')
  const Icon = isStart ? Navigation : Flag
  const accent = isStart
    ? 'border-brand-600/25 bg-brand-600/10 text-brand-700'
    : 'border-indigo-600/25 bg-indigo-600/10 text-indigo-700'
  const pickLabel = isStart ? t('routesPage.pickStart') : t('routesPage.pickDestination')
  const currentLabel = displayLabel(endpoint, t)

  const wrapRef = useRef(null)
  const inputRef = useRef(null)
  const [text, setText] = useState(currentLabel)
  const [open, setOpen] = useState(false)
  const [options, setOptions] = useState([])
  const [searchState, setSearchState] = useState('idle')
  const [activeIndex, setActiveIndex] = useState(-1)

  // Keep the field in sync whenever the endpoint (preset, search pick, map pin,
  // GPS, swap) or the interface language changes.
  useEffect(() => {
    setText(currentLabel)
    setOpen(false)
    setOptions([])
    setSearchState('idle')
    setActiveIndex(-1)
  }, [currentLabel, endpoint.lat, endpoint.lng])

  const trimmed = text.trim()
  const query = trimmed !== currentLabel.trim() ? trimmed : ''
  const showList = open && query.length >= MIN_SEARCH_LENGTH
  const searching = searchState === 'loading'

  // Debounced free-text lookup (Nominatim via our backend proxy, so the
  // browser never talks to Nominatim directly and results can be cached).
  useEffect(() => {
    if (query.length < MIN_SEARCH_LENGTH) {
      setOptions([])
      setSearchState('idle')
      setActiveIndex(-1)
      return undefined
    }
    const controller = new AbortController()
    setOptions([])
    setActiveIndex(-1)
    setSearchState('loading')
    setOpen(true)
    const timer = window.setTimeout(() => {
      api
        .get('/routes/geocode', {
          params: { q: query, lang: language },
          signal: controller.signal,
        })
        .then(({ data }) => {
          if (controller.signal.aborted) return
          setOptions(Array.isArray(data?.results) ? data.results.slice(0, 6) : [])
          setSearchState('done')
        })
        .catch((err) => {
          if (controller.signal.aborted || err?.code === 'ERR_CANCELED') return
          setOptions([])
          setSearchState('error')
        })
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query, language])

  const closeAndReset = () => {
    setOpen(false)
    setOptions([])
    setSearchState('idle')
    setActiveIndex(-1)
    setText(currentLabel)
  }

  // Close the suggestion list when clicking/tapping outside this card block.
  useEffect(() => {
    if (!open) return undefined
    const handlePointerDown = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) {
        setOpen(false)
        setOptions([])
        setSearchState('idle')
        setActiveIndex(-1)
        setText(currentLabel)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('touchstart', handlePointerDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('touchstart', handlePointerDown)
    }
  }, [open, currentLabel])

  // Keep the keyboard-highlighted suggestion visible in a scrollable list.
  useEffect(() => {
    if (!showList || activeIndex < 0) return
    const node = document.getElementById(`${listboxId}-option-${activeIndex}`)
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ block: 'nearest' })
    }
  }, [showList, activeIndex, listboxId])

  const choosePlace = (place) => {
    if (!place) return
    const label = place.label || place.name || formatCoordinates(place.lat, place.lng)
    setText(label)
    setOpen(false)
    setOptions([])
    setSearchState('idle')
    setActiveIndex(-1)
    onSelectPlace(place)
  }

  const handleInputChange = (event) => {
    const value = event.target.value
    setText(value)
    setActiveIndex(-1)
    setOpen(value.trim().length > 0 && value.trim() !== currentLabel.trim())
  }

  const handleClear = () => {
    setText('')
    setOpen(false)
    setOptions([])
    setSearchState('idle')
    setActiveIndex(-1)
    inputRef.current?.focus()
  }

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (!open) {
        if (query.length >= MIN_SEARCH_LENGTH) setOpen(true)
        return
      }
      if (options.length === 0) return
      setActiveIndex((index) => (index >= options.length - 1 ? 0 : index + 1))
    } else if (event.key === 'ArrowUp') {
      if (!open || options.length === 0) return
      event.preventDefault()
      setActiveIndex((index) => (index <= 0 ? options.length - 1 : index - 1))
    } else if (event.key === 'Enter') {
      if (!open) return
      // Never submit the route form while the suggestion list is open.
      event.preventDefault()
      if (options.length > 0) {
        choosePlace(options[activeIndex >= 0 ? activeIndex : 0])
      }
    } else if (event.key === 'Escape' && open) {
      event.preventDefault()
      closeAndReset()
    }
  }

  const handleBlur = (event) => {
    if (wrapRef.current && !wrapRef.current.contains(event.relatedTarget)) {
      closeAndReset()
    }
  }

  const activeOptionId =
    showList && options.length > 0 && activeIndex >= 0
      ? `${listboxId}-option-${activeIndex}`
      : undefined

  const placeholder = isStart
    ? t('routesPage.startSearchPlaceholder')
    : t('routesPage.destinationSearchPlaceholder')

  return (
    <div
      data-endpoint={which}
      data-preset={endpoint.presetId || 'custom'}
      className={`rounded-2xl border bg-white/75 p-3 transition sm:p-3.5 ${
        picking ? 'border-amber-600/60 ring-1 ring-amber-600/30' : 'border-ink-950/10'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-ink-700">
          <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border ${accent}`}>
            <Icon size={14} aria-hidden="true" />
          </span>
          {roleLabel}
        </span>
        <span className="shrink-0 text-[11px] font-medium text-ink-600">
          {formatCoordinates(endpoint.lat, endpoint.lng)}
        </span>
      </div>

      <div ref={wrapRef} className="relative mt-2">
        <label htmlFor={inputId} className="sr-only">
          {isStart ? t('routesPage.startSearchLabel') : t('routesPage.destinationSearchLabel')}
        </label>
        <Search
          size={15}
          className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-brand-700/80"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={showList}
          aria-controls={showList ? listboxId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={activeOptionId}
          value={text}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
          onFocus={(event) => event.target.select()}
          placeholder={placeholder}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={120}
          className="input-field min-h-[48px] py-2 pl-10 pr-11 text-sm font-semibold"
        />
        {text ? (
          <button
            type="button"
            onClick={handleClear}
            aria-label={t('routesPage.searchClear')}
            title={t('routesPage.searchClear')}
            className="absolute right-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-ink-600 transition hover:bg-ink-950/[0.04] hover:text-ink-950"
          >
            {searching ? (
              <Loader2 size={15} className="animate-spin text-brand-700" aria-hidden="true" />
            ) : (
              <X size={16} aria-hidden="true" />
            )}
          </button>
        ) : null}

        {showList ? (
          <div className="absolute inset-x-0 top-[calc(100%+6px)] z-30 overflow-hidden rounded-2xl border border-brand-600/25 bg-paper-light/95 shadow-card-deep backdrop-blur-xl">
            {options.length > 0 ? (
              <ul
                id={listboxId}
                role="listbox"
                aria-label={t('routesPage.search.suggestions')}
                className="max-h-64 overflow-y-auto p-1.5"
              >
                {options.map((place, index) => {
                  const active = index === activeIndex
                  return (
                    <li key={`${place.place_id}-${index}`} role="presentation">
                      <button
                        id={`${listboxId}-option-${index}`}
                        type="button"
                        role="option"
                        aria-selected={active}
                        tabIndex={-1}
                        onMouseEnter={() => setActiveIndex(index)}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => choosePlace(place)}
                        className={`flex min-h-[48px] w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left transition ${
                          active ? 'bg-brand-600/15 text-ink-950' : 'hover:bg-white/85'
                        }`}
                      >
                        <MapPin
                          size={15}
                          className={`mt-0.5 shrink-0 ${active ? 'text-brand-700' : 'text-brand-700/80'}`}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-ink-950">
                            {place.name}
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-snug text-ink-600 [overflow-wrap:anywhere]">
                            {place.label}
                          </span>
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
                <span>{t('routesPage.search.error')}</span>
              </p>
            ) : searchState === 'done' ? (
              <p
                id={listboxId}
                role="status"
                className="px-3.5 py-3 text-xs leading-relaxed text-ink-700"
              >
                {t('routesPage.search.empty')}
              </p>
            ) : (
              <p
                id={listboxId}
                role="status"
                className="flex items-center gap-2 px-3.5 py-3 text-xs text-ink-700"
              >
                <Loader2 size={14} className="animate-spin text-brand-700" aria-hidden="true" />
                {t('routesPage.search.searching')}
              </p>
            )}
          </div>
        ) : null}
      </div>

      <div className="mt-2.5">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-600">
          {t('routesPage.quickLabel')}
        </p>
        <div
          role="group"
          aria-label={`${t('routesPage.quickLabel')} — ${roleLabel}`}
          className="mt-1.5 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin]"
        >
          {PRESET_LOCATIONS.map((preset) => {
            const active = endpoint.presetId === preset.id
            return (
              <button
                key={preset.id}
                type="button"
                data-preset-id={preset.id}
                aria-pressed={active}
                onClick={() => onPresetChange(preset.id)}
                className="chip-toggle px-3"
              >
                {t(`location.presets.${preset.id}`)}
              </button>
            )
          })}
        </div>
      </div>

      <div className="mt-1.5 grid grid-cols-1 gap-2">
        <button
          type="button"
          aria-pressed={picking}
          onClick={onPickToggle}
          className={`btn min-h-[44px] w-full border px-3 py-2 text-xs ${
            picking
              ? 'border-amber-600/60 bg-amber-600/15 text-amber-800'
              : 'border-ink-950/10 bg-white/80 text-ink-900 hover:border-brand-600/40 hover:text-ink-950'
          }`}
        >
          <MapPin size={14} aria-hidden="true" />
          {pickLabel}
        </button>
        {isStart ? (
          <button
            type="button"
            onClick={onUseMyLocation}
            disabled={gpsBusy}
            className="btn btn-secondary min-h-[44px] w-full px-3 py-2 text-xs"
          >
            {gpsBusy ? (
              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            ) : (
              <LocateFixed size={14} aria-hidden="true" />
            )}
            {gpsBusy ? t('routesPage.locating') : t('routesPage.useMyLocation')}
          </button>
        ) : null}
      </div>
      <p className="mt-2 text-[11px] font-medium leading-snug text-ink-600 [overflow-wrap:anywhere]">
        {currentLabel}
      </p>
    </div>
  )
}

export default function SafeRoutePage() {
  const { t, language } = useLanguage()
  const { activeLocation } = useLocation()
  const navigate = useNavigate()

  const [initial] = useState(() => initialEndpoints(activeLocation))

  const [start, setStart] = useState(initial.start)
  const [destination, setDestination] = useState(initial.destination)
  const [pickTarget, setPickTarget] = useState(null)
  const [result, setResult] = useState(null)
  const [selectedIndex, setSelectedIndex] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [gpsStatus, setGpsStatus] = useState('idle')
  const [fitToken, setFitToken] = useState(0)
  const [recenterToken, setRecenterToken] = useState(0)
  const [mapCenter, setMapCenter] = useState(() => ({
    lat: initial.start.lat,
    lng: initial.start.lng,
  }))

  const activeAlternative = useMemo(() => {
    if (!result || !Array.isArray(result.alternatives) || result.alternatives.length === 0) {
      return null
    }
    return (
      result.alternatives.find((item) => item.index === selectedIndex) || result.alternatives[0]
    )
  }, [result, selectedIndex])

  const hazardRadius = result?.hazard_radius_m ?? 250

  const markers = useMemo(() => {
    const items = []
    const pushPoint = (endpoint, which) => {
      if (!endpoint) return
      const isStart = which === 'start'
      const color = isStart ? ROUTE_COLORS.start : ROUTE_COLORS.destination
      const eyebrow = isStart ? t('routesPage.markers.start') : t('routesPage.markers.destination')
      items.push({
        key: `route-${which}`,
        kind: isStart ? 'start' : 'end',
        id: which,
        lat: endpoint.lat,
        lng: endpoint.lng,
        color,
        size: isStart ? 34 : 36,
        pulse: pickTarget === which,
        title: eyebrow,
        popup: buildRoutePointPopupHtml({
          t,
          eyebrow,
          title: displayLabel(endpoint, t),
          color,
        }),
      })
    }
    pushPoint(start, 'start')
    pushPoint(destination, 'destination')

    if (activeAlternative && Array.isArray(activeAlternative.hazards)) {
      const seen = new Set()
      activeAlternative.hazards.forEach((hazard) => {
        if (seen.has(hazard.id)) return
        seen.add(hazard.id)
        const color = ROUTE_HAZARD_COLORS[hazard.severity] || ROUTE_HAZARD_COLORS.low
        items.push({
          key: `route-hazard-${hazard.id}`,
          kind: 'hazard',
          id: hazard.id,
          lat: hazard.lat,
          lng: hazard.lng,
          color,
          size: hazard.severity === 'high' ? 32 : 28,
          title: hazard.title,
          popup: buildRouteHazardPopupHtml(hazard, t, language),
        })
      })
    }
    return items
  }, [start, destination, activeAlternative, pickTarget, t, language])

  const polylines = useMemo(() => {
    if (!result || !Array.isArray(result.alternatives)) return []
    return [...result.alternatives]
      .sort(
        (a, b) =>
          (a.index === selectedIndex ? 1 : 0) - (b.index === selectedIndex ? 1 : 0),
      )
      .map((alternative) => {
        const selected = alternative.index === selectedIndex
        const color = selected
          ? alternative.passes_near_hazard
            ? ROUTE_COLORS.selectedFlagged
            : ROUTE_COLORS.selected
          : ROUTE_COLORS.other
        return {
          key: `route-line-${alternative.index}`,
          positions: Array.isArray(alternative.geometry) ? alternative.geometry : [],
          color,
          weight: selected ? 6 : 4,
          opacity: selected ? 0.95 : 0.5,
          dashArray: selected ? null : '7 9',
        }
      })
  }, [result, selectedIndex])

  const clearResult = () => {
    setResult(null)
    setSelectedIndex(null)
    setError('')
  }

  const updateEndpoint = (which, endpoint) => {
    if (which === 'start') setStart(endpoint)
    else setDestination(endpoint)
    setPickTarget(null)
    clearResult()
  }

  const handlePresetChange = (which, presetId) => {
    const preset = getPreset(presetId)
    if (!preset) return
    setGpsStatus('idle')
    updateEndpoint(which, endpointFromPreset(preset))
    // Re-fit the map so both endpoints stay visible, even across cities.
    setFitToken((token) => token + 1)
  }

  const handlePlaceSelect = (which, place) => {
    const lat = Number(place?.lat)
    const lng = Number(place?.lng)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return
    const nextLat = Number(lat.toFixed(5))
    const nextLng = Number(lng.toFixed(5))
    const label =
      String(place.label || place.name || '').trim().slice(0, 120) ||
      formatCoordinates(nextLat, nextLng)
    setGpsStatus('idle')
    updateEndpoint(which, {
      presetId: null,
      label,
      lat: nextLat,
      lng: nextLng,
      source: 'search',
    })
    setFitToken((token) => token + 1)
  }

  const handleMapClick = ({ lat, lng }) => {
    if (!pickTarget) return
    const nextLat = Number(lat.toFixed(5))
    const nextLng = Number(lng.toFixed(5))
    const endpoint = {
      presetId: null,
      label: `${t('routesPage.mapPin')} · ${formatCoordinates(nextLat, nextLng)}`,
      lat: nextLat,
      lng: nextLng,
    }
    const target = pickTarget
    updateEndpoint(target, endpoint)
    if (target === 'start') setGpsStatus('idle')
  }

  const handleUseMyLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('unavailable')
      return
    }
    setGpsStatus('requesting')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(Number(position.coords.latitude).toFixed(5))
        const lng = Number(Number(position.coords.longitude).toFixed(5))
        setGpsStatus('idle')
        updateEndpoint('start', {
          presetId: null,
          label: `${t('location.myLocation')} · ${formatCoordinates(lat, lng)}`,
          lat,
          lng,
        })
        setMapCenter({ lat, lng })
        setRecenterToken((token) => token + 1)
      },
      (geoError) => {
        if (geoError && geoError.code === 1) setGpsStatus('denied')
        else if (geoError && geoError.code === 3) setGpsStatus('timeout')
        else setGpsStatus('unavailable')
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    )
  }

  const handleSwap = () => {
    setStart(destination)
    setDestination(start)
    setPickTarget(null)
    clearResult()
    setGpsStatus('idle')
  }

  const buildPoint = (endpoint) => ({
    lat: Number(endpoint.lat),
    lng: Number(endpoint.lng),
    label: displayLabel(endpoint, t),
  })

  const handleFind = async (event) => {
    event.preventDefault()
    if (loading) return
    setError('')
    if (!start) {
      setError(t('routesPage.errors.missingStart'))
      return
    }
    if (!destination) {
      setError(t('routesPage.errors.missingDestination'))
      return
    }
    if (haversineKm(start.lat, start.lng, destination.lat, destination.lng) * 1000 < 10) {
      setError(t('routesPage.errors.samePoint'))
      return
    }
    setPickTarget(null)
    setLoading(true)
    try {
      const { data } = await api.post('/routes/find', {
        start: buildPoint(start),
        destination: buildPoint(destination),
      })
      const alternatives = Array.isArray(data?.alternatives) ? data.alternatives : []
      const fallbackIndex = alternatives.length > 0 ? alternatives[0].index : null
      const recommended = Number.isInteger(data?.recommended_index)
        ? data.recommended_index
        : fallbackIndex
      setResult(data)
      setSelectedIndex(recommended)
      setFitToken((token) => token + 1)
    } catch (err) {
      setResult(null)
      setSelectedIndex(null)
      const { message } = extractApiError(err, '')
      if (/different places/i.test(message || '')) {
        setError(t('routesPage.errors.samePoint'))
      } else {
        setError(t('routesPage.errors.findFailed'))
      }
    } finally {
      setLoading(false)
    }
  }

  const gpsMessageKey =
    gpsStatus === 'denied'
      ? 'routesPage.gpsDenied'
      : gpsStatus === 'timeout'
        ? 'routesPage.gpsTimeout'
        : gpsStatus === 'unavailable'
          ? 'routesPage.gpsUnavailable'
          : null

  const pickMessage =
    pickTarget === 'start'
      ? t('routesPage.pickingStart')
      : pickTarget === 'destination'
        ? t('routesPage.pickingDestination')
        : null

  const sourceIsLive = result?.data_source === 'osrm_live'
  const startLabel = displayLabel(start, t)
  const destinationLabel = displayLabel(destination, t)
  const hazardsFlagged = activeAlternative?.hazards?.length || 0

  return (
    <div className="section-shell py-6 sm:py-8 lg:py-9">
      <nav
        aria-label={t('map.breadcrumbLabel')}
        className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-ink-600"
      >
        <Link
          to="/dashboard"
          className="inline-flex min-h-[44px] items-center rounded px-1 font-medium text-ink-600 transition hover:text-brand-700"
        >
          {t('common.dashboard')}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-semibold text-ink-700">{t('routesPage.title')}</span>
      </nav>

      <div className="max-w-3xl">
        <span className="eyebrow">
          <span className="h-1.5 w-1.5 rounded-full bg-blue-500" aria-hidden="true" />
          {t('routesPage.eyebrow')}
        </span>
        <h1 className="mt-3 font-display text-2xl font-bold leading-tight tracking-tight text-ink-950 sm:text-3xl lg:text-4xl">
          {t('routesPage.title')}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-700/90 sm:text-base">
          {t('routesPage.subtitle')}
        </p>
      </div>

      {/* Prominent honest disclaimer */}
      <div
        role="note"
        aria-labelledby="route-disclaimer-title"
        className="mt-4 rounded-2xl border border-amber-600/40 bg-gradient-to-br from-amber-600/[0.14] via-amber-600/[0.06] to-rose-600/[0.05] p-4 sm:p-5"
      >
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-amber-600/40 bg-amber-600/15 text-amber-800">
            <ShieldAlert size={21} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p
              id="route-disclaimer-title"
              className="font-display text-[11px] font-bold uppercase tracking-[0.16em] text-amber-800"
            >
              {t('routesPage.disclaimerTitle')}
            </p>
            <p className="mt-1 font-display text-base font-bold leading-snug text-amber-900 sm:text-lg">
              {t('routesPage.disclaimer')}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-amber-800/75">
              {t('routesPage.disclaimerNote', { radius: hazardRadius })}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start">
        {/* ---------------------------------------------------------- Planner */}
        <form
          noValidate
          onSubmit={handleFind}
          aria-labelledby="route-planner-title"
          className="glass-card min-w-0 p-4 sm:p-5 lg:col-start-1 lg:row-start-1"
        >
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink-600">
            {t('routesPage.planner.eyebrow')}
          </p>
          <h2
            id="route-planner-title"
            className="mt-1 font-display text-xl font-bold tracking-tight text-ink-950"
          >
            {t('routesPage.planner.title')}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-600">
            {t('routesPage.planner.hint')}
          </p>

          <div className="mt-3 space-y-2">
            <EndpointCard
              which="start"
              endpoint={start}
              t={t}
              language={language}
              picking={pickTarget === 'start'}
              onPresetChange={(presetId) => handlePresetChange('start', presetId)}
              onSelectPlace={(place) => handlePlaceSelect('start', place)}
              onPickToggle={() =>
                setPickTarget((current) => (current === 'start' ? null : 'start'))
              }
              onUseMyLocation={handleUseMyLocation}
              gpsBusy={gpsStatus === 'requesting'}
            />

            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={handleSwap}
                aria-label={t('routesPage.swap')}
                title={t('routesPage.swap')}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-ink-950/15 bg-white/85 text-ink-900 transition hover:border-brand-600/50 hover:bg-brand-600/10 hover:text-ink-950"
              >
                <ArrowLeftRight size={17} aria-hidden="true" />
              </button>
            </div>

            <EndpointCard
              which="destination"
              endpoint={destination}
              t={t}
              language={language}
              picking={pickTarget === 'destination'}
              onPresetChange={(presetId) => handlePresetChange('destination', presetId)}
              onSelectPlace={(place) => handlePlaceSelect('destination', place)}
              onPickToggle={() =>
                setPickTarget((current) =>
                  current === 'destination' ? null : 'destination',
                )
              }
            />
          </div>

          {gpsMessageKey ? (
            <p
              role="status"
              className="mt-3 flex items-start gap-2 rounded-xl border border-amber-600/30 bg-amber-600/10 px-3 py-2 text-xs leading-relaxed text-amber-800"
            >
              <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{t(gpsMessageKey)}</span>
            </p>
          ) : null}

          {pickMessage ? (
            <div
              role="status"
              className="mt-3 flex flex-col gap-2 rounded-xl border border-amber-600/35 bg-amber-600/10 px-3 py-2.5 text-xs leading-relaxed text-amber-800 min-[380px]:flex-row min-[380px]:items-center min-[380px]:justify-between"
            >
              <span className="flex items-start gap-2">
                <MapPin size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                {pickMessage}
              </span>
              <button
                type="button"
                onClick={() => setPickTarget(null)}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center self-start rounded-lg border border-ink-950/15 bg-white/80 px-3 text-[11px] font-semibold text-amber-900 transition hover:bg-ink-950/[0.06] min-[380px]:self-auto"
              >
                {t('routesPage.pickCancel')}
              </button>
            </div>
          ) : null}

          {error ? (
            <p
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-xl border border-rose-600/35 bg-rose-600/10 px-3 py-2.5 text-xs leading-relaxed text-rose-800"
            >
              <TriangleAlert size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </p>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary mt-3 w-full px-5 text-sm"
          >
            {loading ? (
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <RouteIcon size={16} aria-hidden="true" />
            )}
            {loading ? t('routesPage.finding') : t('routesPage.find')}
          </button>

          <p className="mt-3 flex items-start gap-2 rounded-xl border border-ink-950/10 bg-white/70 px-3 py-2 text-[11px] leading-relaxed text-ink-600">
            <Info size={14} className="mt-0.5 shrink-0 text-ink-700" aria-hidden="true" />
            <span>{t('routesPage.planner.sampleAreaNote')}</span>
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-x-1 text-[10px] leading-relaxed text-ink-600">
            <span>{t('routesPage.search.attribution')}</span>
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
              className="link-accent inline-flex min-h-[44px] items-center text-[10px]"
            >
              {t('routesPage.search.attributionLink')}
            </a>
          </p>
        </form>

        {/* -------------------------------------------------------------- Map */}
        <div className="min-w-0 space-y-3 lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1">
          <div className="relative isolate z-0 h-[360px] overflow-hidden rounded-3xl border border-brand-500/20 bg-paper-light shadow-card-deep sm:h-[440px] lg:h-[560px]">
            <MapView
              center={mapCenter}
              zoom={12}
              markers={markers}
              polylines={polylines}
              fitToMarkers
              fitToken={fitToken}
              recenterToken={recenterToken}
              onMapClick={handleMapClick}
              onNavigate={navigate}
              className={pickTarget ? 'is-picking' : ''}
              ariaLabel={t('routesPage.mapAria')}
            />

            {pickMessage ? (
              <div className="pointer-events-none absolute left-1/2 top-3 z-[750] w-max max-w-[88%] -translate-x-1/2 rounded-full border border-amber-600/45 bg-white/92 px-3.5 py-1.5 text-center text-[11px] font-semibold leading-snug text-amber-800 shadow-lg backdrop-blur">
                {pickMessage}
              </div>
            ) : loading ? (
              <div className="pointer-events-none absolute left-1/2 top-3 z-[750] flex -translate-x-1/2 items-center gap-2 rounded-full border border-brand-600/40 bg-white/92 px-3.5 py-1.5 text-[11px] font-semibold text-brand-800 shadow-lg backdrop-blur">
                <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                {t('routesPage.finding')}
              </div>
            ) : null}

            {!result && !loading ? (
              <div className="pointer-events-none absolute inset-x-3 bottom-6 z-[750] flex justify-center">
                <span className="max-w-full rounded-full border border-ink-950/15 bg-white/88 px-3.5 py-1.5 text-center text-[11px] font-medium leading-snug text-ink-900 backdrop-blur">
                  {t('routesPage.mapIdle')}
                </span>
              </div>
            ) : null}
          </div>

          {/* Legend */}
          <section
            aria-labelledby="route-legend-title"
            className="glass-card p-3.5 sm:p-4"
          >
            <p
              id="route-legend-title"
              className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink-600"
            >
              {t('routesPage.legend.title')}
            </p>
            <ul className="mt-2.5 grid grid-cols-1 gap-x-4 gap-y-2 min-[420px]:grid-cols-2">
              <li className="flex items-center gap-2.5 text-xs text-ink-700">
                <span
                  className="h-3 w-3 shrink-0 rounded-full ring-2 ring-ink-950/15"
                  style={{ backgroundColor: ROUTE_COLORS.start }}
                  aria-hidden="true"
                />
                {t('routesPage.legend.start')}
              </li>
              <li className="flex items-center gap-2.5 text-xs text-ink-700">
                <span
                  className="h-3 w-3 shrink-0 rounded-full ring-2 ring-ink-950/15"
                  style={{ backgroundColor: ROUTE_COLORS.destination }}
                  aria-hidden="true"
                />
                {t('routesPage.legend.destination')}
              </li>
              <li className="flex items-center gap-2.5 text-xs text-ink-700">
                <span
                  className="h-1 w-6 shrink-0 rounded-full"
                  style={{ backgroundColor: ROUTE_COLORS.selected }}
                  aria-hidden="true"
                />
                {t('routesPage.legend.selected')}
              </li>
              <li className="flex items-center gap-2.5 text-xs text-ink-700">
                <span
                  className="h-1 w-6 shrink-0 rounded-full"
                  style={{ backgroundColor: ROUTE_COLORS.selectedFlagged }}
                  aria-hidden="true"
                />
                {t('routesPage.legend.flaggedRoute')}
              </li>
              <li className="flex items-center gap-2.5 text-xs text-ink-700">
                <span
                  className="h-1 w-6 shrink-0 rounded-full opacity-70"
                  style={{
                    backgroundImage: `repeating-linear-gradient(90deg, ${ROUTE_COLORS.other} 0 5px, transparent 5px 8px)`,
                  }}
                  aria-hidden="true"
                />
                {t('routesPage.legend.other')}
              </li>
              <li className="flex items-center gap-2.5 text-xs text-ink-700">
                <span
                  className="h-3 w-3 shrink-0 rounded-full ring-2 ring-ink-950/10"
                  style={{ backgroundColor: ROUTE_COLORS.hazard }}
                  aria-hidden="true"
                />
                {t('routesPage.legend.hazards')}
              </li>
            </ul>
          </section>
        </div>

        {/* ---------------------------------------------------------- Results */}
        <section
          aria-labelledby="route-results-title"
          className="min-w-0 space-y-4 lg:col-start-1 lg:row-start-2"
        >
          {!result && !loading ? (
            <div className="glass-card flex items-start gap-3 p-4 sm:p-5">
              <span className="icon-tile border-blue-600/25 bg-blue-600/10 text-blue-700">
                <RouteIcon size={19} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="font-display text-base font-bold text-ink-950">
                  {t('routesPage.results.resetTitle')}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-ink-600">
                  {t('routesPage.results.recommendedNote')} {t('routesPage.disclaimerNote', { radius: hazardRadius })}
                </p>
              </div>
            </div>
          ) : null}

          {result ? (
            <>
              {/* Source + honesty meta */}
              <div
                role="status"
                className={`rounded-2xl border p-3.5 text-xs leading-relaxed sm:p-4 ${
                  sourceIsLive
                    ? 'border-emerald-600/30 bg-emerald-600/[0.07] text-emerald-900'
                    : 'border-amber-600/40 bg-amber-600/10 text-amber-900'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                      sourceIsLive
                        ? 'border-emerald-600/40 bg-emerald-600/15 text-emerald-800'
                        : 'border-amber-600/45 bg-amber-600/15 text-amber-800'
                    }`}
                  >
                    {sourceIsLive ? (
                      <Navigation size={11} aria-hidden="true" />
                    ) : (
                      <TriangleAlert size={11} aria-hidden="true" />
                    )}
                    {sourceIsLive ? t('routesPage.source.live') : t('routesPage.source.fallback')}
                  </span>
                  <span className="text-[11px] text-ink-600">
                    {t('routesPage.source.calculatedAt', {
                      time: formatDateTime(result.generated_at, language),
                    })}
                  </span>
                </div>
                <p className="mt-2">
                  {sourceIsLive ? t('routesPage.source.liveNote') : t('routesPage.source.fallbackNote')}
                </p>
                {result.fallback_reason ? (
                  <p className="mt-1.5 break-words text-[11px] text-amber-800/70">
                    {t('routesPage.source.technicalDetail')}: {result.fallback_reason}
                  </p>
                ) : null}
                <p className="mt-1.5 text-[11px] text-ink-600">
                  {t('routesPage.source.hazardsConsidered', {
                    count: result.hazards_considered ?? 0,
                    radius: hazardRadius,
                  })}
                </p>
              </div>

              <div className="glass-card min-w-0 p-4 sm:p-5">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink-600">
                  {t('routesPage.results.eyebrow')}
                </p>
                <h2
                  id="route-results-title"
                  className="mt-1 break-words font-display text-lg font-bold leading-snug tracking-tight text-ink-950 sm:text-xl"
                >
                  {t('routesPage.results.title', {
                    start: startLabel,
                    destination: destinationLabel,
                  })}
                </h2>
                <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
                  {t('routesPage.results.recommendedNote')}
                </p>

                {result.alternatives?.length > 0 ? (
                  <div
                    role="group"
                    aria-label={t('routesPage.results.eyebrow')}
                    className="mt-3 space-y-2.5"
                  >
                    {result.alternatives.map((alternative) => {
                      const selected = alternative.index === selectedIndex
                      const recommended = alternative.index === result.recommended_index
                      const flagged = Boolean(alternative.passes_near_hazard)
                      const count = alternative.hazards?.length || 0
                      const hazardText =
                        count === 0
                          ? t('routesPage.results.hazardsNone')
                          : count === 1
                            ? t('routesPage.results.hazardsOne', { count })
                            : t('routesPage.results.hazardsMany', { count })
                      return (
                        <button
                          key={alternative.index}
                          type="button"
                          aria-pressed={selected}
                          data-route-index={alternative.index}
                          onClick={() => setSelectedIndex(alternative.index)}
                          className={`block min-h-[44px] w-full rounded-2xl border p-3.5 text-left transition sm:p-4 ${
                            selected
                              ? flagged
                                ? 'border-orange-600/60 bg-orange-600/[0.08]'
                                : 'border-brand-600/60 bg-brand-600/[0.07]'
                              : 'border-ink-950/10 bg-white/75 hover:border-brand-600/35 hover:bg-white/85'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="flex min-w-0 flex-wrap items-center gap-2">
                              <span className="font-display text-sm font-bold text-ink-950">
                                {t('routesPage.results.alternative', { n: alternative.index + 1 })}
                              </span>
                              {recommended ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/35 bg-emerald-600/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                                  <CheckCircle2 size={11} aria-hidden="true" />
                                  {t('routesPage.results.recommended')}
                                </span>
                              ) : null}
                            </span>
                            {selected ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-brand-700">
                                <CheckCircle2 size={12} aria-hidden="true" />
                                {t('routesPage.legend.selected')}
                              </span>
                            ) : null}
                          </div>

                          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-700">
                            <span className="inline-flex items-center gap-1.5">
                              <RouteIcon size={13} className="text-ink-600" aria-hidden="true" />
                              <span className="text-ink-600">{t('routesPage.results.distance')}:</span>
                              <span className="font-semibold text-ink-950">{formatKm(alternative.distance_km, t)}</span>
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <Clock3 size={13} className="text-ink-600" aria-hidden="true" />
                              <span className="text-ink-600">{t('routesPage.results.duration')}:</span>
                              <span className="font-semibold text-ink-950">{formatDuration(alternative.duration_minutes, t)}</span>
                            </span>
                          </div>

                          <span
                            className={`mt-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold ${
                              flagged
                                ? 'border-amber-600/40 bg-amber-600/10 text-amber-800'
                                : 'border-emerald-600/30 bg-emerald-600/10 text-emerald-800'
                            }`}
                          >
                            {flagged ? (
                              <TriangleAlert size={11} aria-hidden="true" />
                            ) : (
                              <CheckCircle2 size={11} aria-hidden="true" />
                            )}
                            {hazardText}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <p
                    role="alert"
                    className="mt-3 rounded-xl border border-amber-600/35 bg-amber-600/10 px-3 py-2.5 text-xs text-amber-800"
                  >
                    {t('routesPage.results.empty')}
                  </p>
                )}
              </div>

              {activeAlternative ? (
                <div className="glass-card min-w-0 p-4 sm:p-5">
                  <h3 className="font-display text-base font-bold text-ink-950">
                    {hazardsFlagged > 0
                      ? t('routesPage.results.hazardsTitle')
                      : t('routesPage.results.noHazardsTitle')}
                  </h3>
                  {hazardsFlagged > 0 ? (
                    <ul className="mt-3 space-y-2.5">
                      {activeAlternative.hazards.map((hazard) => {
                        const color = ROUTE_HAZARD_COLORS[hazard.severity] || ROUTE_HAZARD_COLORS.low
                        return (
                          <li
                            key={hazard.id}
                            className="rounded-2xl border border-ink-950/10 bg-white/75 p-3 sm:p-3.5"
                          >
                            <div className="flex items-start gap-2.5">
                              <span
                                className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ring-4 ring-ink-950/10"
                                style={{ backgroundColor: color }}
                                aria-hidden="true"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="break-words text-sm font-bold leading-snug text-ink-950">
                                  {hazard.title}
                                </p>
                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                  <span className="rounded-full border border-ink-950/15 bg-[rgba(251,250,247,0.92)] px-2 py-0.5 text-[10px] font-semibold text-ink-800">
                                    {t(`reports.category.${hazard.category}`)}
                                  </span>
                                  <span className="rounded-full border border-ink-950/15 bg-[rgba(251,250,247,0.92)] px-2 py-0.5 text-[10px] font-semibold text-ink-800">
                                    {t(`reports.severity.${hazard.severity}`)}
                                  </span>
                                  <span
                                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                      hazard.status === 'verified'
                                        ? 'border-emerald-600/30 bg-emerald-600/10 text-emerald-800'
                                        : 'border-amber-600/30 bg-amber-600/10 text-amber-800'
                                    }`}
                                  >
                                    {t(`reports.status.${hazard.status}`)}
                                  </span>
                                  {hazard.data_label === 'sample_prototype' ? (
                                    <span className="rounded-full border border-indigo-600/30 bg-indigo-600/10 px-2 py-0.5 text-[10px] font-semibold text-indigo-800">
                                      {t('reports.sampleBadge')}
                                    </span>
                                  ) : null}
                                </div>
                                <p className="mt-1.5 text-[11px] text-ink-600">
                                  {hazard.area_name} ·{' '}
                                  {t('routesPage.results.hazardDistance', {
                                    distance: formatDistance(hazard.distance_km) || `${hazard.distance_m} m`,
                                  })}
                                </p>
                                {hazard.status !== 'verified' ? (
                                  <p className="mt-1 text-[11px] leading-relaxed text-ink-600">
                                    {t('routesPage.hazard.statusNote')}
                                  </p>
                                ) : null}
                                <Link
                                  to={`/map?focus=report&id=${hazard.id}`}
                                  className="link-accent mt-1.5 inline-flex min-h-[44px] items-center text-xs"
                                >
                                  {t('routesPage.hazard.openOnMap')}
                                </Link>
                              </div>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  ) : (
                    <p className="mt-2 text-xs leading-relaxed text-ink-600">
                      {t('routesPage.results.noHazardsText', { radius: hazardRadius })}
                    </p>
                  )}
                  <p className="mt-3 flex items-start gap-2 rounded-xl border border-ink-950/10 bg-white/70 px-3 py-2 text-[11px] leading-relaxed text-ink-600">
                    <Info size={14} className="mt-0.5 shrink-0 text-ink-700" aria-hidden="true" />
                    <span>{t('routesPage.disclaimer')}</span>
                  </p>
                </div>
              ) : null}
            </>
          ) : null}

          <div className="flex flex-col gap-2 min-[420px]:flex-row">
            <Link
              to="/report"
              className="btn btn-secondary w-full px-4 text-sm min-[420px]:w-auto"
            >
              {t('nav.report')}
            </Link>
            <Link
              to="/timeline"
              className="btn btn-ghost w-full border border-ink-950/10 px-4 text-sm min-[420px]:w-auto"
            >
              {t('nav.timeline')}
            </Link>
            <Link
              to="/dashboard"
              className="btn btn-ghost w-full border border-ink-950/10 px-4 text-sm min-[420px]:w-auto"
            >
              <ArrowLeft size={15} aria-hidden="true" />
              {t('common.backToDashboard')}
            </Link>
          </div>
        </section>
      </div>
    </div>
  )
}
