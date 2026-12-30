import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Building2,
  ExternalLink,
  FlaskConical,
  Info,
  Map as MapIcon,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  Search,
  TriangleAlert,
  X,
} from 'lucide-react'
import api from '../api/client'
import LocationBar from '../components/location/LocationBar'
import { locationDisplayLabel } from '../config/locations'
import { useLanguage } from '../context/LanguageContext'
import { useLocation } from '../context/LocationContext'
import { formatDistance, formatRelative, haversineKm } from '../utils/format'

const STATUS_OPTIONS = ['all', 'operational', 'non_operational']
/**
 * Shelters within this many kilometres of the active location are treated as
 * nearby. The built-in city presets are more than 100 km apart, so each city
 * only lists its own sample entries. Distances come from the backend
 * (`GET /shelters?lat=&lng=`), which is the single source of truth.
 */
const NEARBY_RADIUS_KM = 100
/** When nothing is inside the radius, show this many nearest entries instead. */
const FALLBACK_NEAREST_COUNT = 6

function directionsUrl(shelter) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    `${shelter.lat},${shelter.lng}`,
  )}`
}

function CapacityBlock({ shelter, t }) {
  const hasCapacity = shelter.capacity !== null && shelter.capacity !== undefined
  const hasAvailable = shelter.available_spots !== null && shelter.available_spots !== undefined

  if (!hasCapacity && !hasAvailable) {
    return (
      <p className="rounded-xl border border-ink-950/[0.08] bg-white/70 px-3 py-2.5 text-xs text-ink-600">
        {t('shelters.capacity.notListed')}
      </p>
    )
  }

  if (!hasCapacity && hasAvailable) {
    return (
      <div className="rounded-xl border border-ink-950/[0.08] bg-white/70 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-ink-600">{t('shelters.fields.available')}</span>
          <span className="font-semibold text-ink-950">{shelter.available_spots}</span>
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
          {t('shelters.capacity.capacityUnknown')}
        </p>
      </div>
    )
  }

  if (hasCapacity && !hasAvailable) {
    return (
      <div className="rounded-xl border border-ink-950/[0.08] bg-white/70 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-ink-600">{t('shelters.fields.capacity')}</span>
          <span className="font-semibold text-ink-950">{shelter.capacity}</span>
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
          {t('shelters.capacity.availabilityUnknown')}
        </p>
      </div>
    )
  }

  const capacity = Math.max(0, Number(shelter.capacity) || 0)
  const available = Math.max(0, Number(shelter.available_spots) || 0)
  const percent = capacity > 0 ? Math.max(0, Math.min(100, Math.round((available / capacity) * 100))) : 0
  const barClass =
    available === 0
      ? 'bg-gradient-to-r from-rose-600 to-orange-600'
      : percent < 25
        ? 'bg-gradient-to-r from-amber-600 to-orange-600'
        : 'bg-gradient-to-r from-emerald-600 to-brand-700'

  return (
    <div className="rounded-xl border border-ink-950/[0.08] bg-white/70 px-3 py-2.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-ink-600">{t('shelters.fields.available')}</span>
        <span className="font-semibold text-ink-950">
          {available} / {capacity}
        </span>
      </div>
      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink-950/[0.06]"
        role="img"
        aria-label={t('shelters.capacity.of', { available, capacity })}
      >
        <div className={`h-full rounded-full ${barClass}`} style={{ width: `${percent}%` }} />
      </div>
      <p
        className={`mt-1.5 text-[11px] leading-relaxed ${
          available === 0 ? 'font-semibold text-rose-800' : 'text-ink-600'
        }`}
      >
        {available === 0
          ? t('shelters.capacity.full')
          : t('shelters.capacity.of', { available, capacity })}
      </p>
    </div>
  )
}

function ShelterCard({ shelter, distanceKm, isFocus, locationLabel, t }) {
  const open = Boolean(shelter.is_operational)
  const isSample = shelter.data_label === 'sample_prototype'
  const distance = formatDistance(distanceKm)

  return (
    <article
      id={`shelter-card-${shelter.id}`}
      className={`glass-card card-interactive flex h-full scroll-mt-28 flex-col p-5 ${
        isFocus ? 'border-brand-700/70 ring-2 ring-brand-600/40' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <span
          className={`icon-tile ${
            open
              ? 'border-emerald-600/25 bg-emerald-600/10 text-emerald-700'
              : 'border-ink-500/20 bg-ink-400/10 text-ink-700'
          }`}
        >
          <Building2 size={20} aria-hidden="true" />
        </span>
        <div className="flex flex-wrap justify-end gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
              isSample
                ? 'border-indigo-600/30 bg-indigo-600/10 text-indigo-800'
                : 'border-emerald-600/30 bg-emerald-600/10 text-emerald-800'
            }`}
          >
            {isSample ? t('shelters.badge.sample') : t('shelters.badge.verified')}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
              open
                ? 'border-emerald-600/30 bg-emerald-600/10 text-emerald-800'
                : 'border-ink-500/25 bg-ink-400/10 text-ink-700'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${open ? 'bg-emerald-500' : 'bg-ink-400'}`}
              aria-hidden="true"
            />
            {open ? t('shelters.badge.open') : t('shelters.badge.closed')}
          </span>
        </div>
      </div>

      <h2 className="mt-4 font-display text-lg font-bold leading-snug text-ink-950">
        {shelter.name}
      </h2>
      <p className="mt-1.5 flex items-start gap-1.5 text-sm leading-relaxed text-ink-700">
        <MapPin size={15} className="mt-0.5 shrink-0 text-ink-600" aria-hidden="true" />
        <span>{shelter.address}</span>
      </p>

      {distance ? (
        <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-brand-700">
          <Navigation size={13} aria-hidden="true" />
          {t('shelters.fields.distance', { distance, location: locationLabel })}
        </p>
      ) : null}

      <div className="mt-3.5">
        <CapacityBlock shelter={shelter} t={t} />
      </div>

      {shelter.contact_phone ? (
        <a
          href={`tel:${shelter.contact_phone}`}
          className="mt-2.5 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-brand-600/25 bg-brand-600/[0.07] px-3 text-sm font-semibold text-brand-800 transition hover:border-brand-700/50 hover:bg-brand-600/10"
        >
          <Phone size={15} aria-hidden="true" />
          <span>{shelter.contact_phone}</span>
        </a>
      ) : null}

      <p className="mt-3 text-[11px] text-ink-600">
        {t('shelters.updatedAgo', { time: formatRelative(shelter.updated_at, t) })}
      </p>

      {isSample ? (
        <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-600">
          <Info size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{t('shelters.note.sample')}</span>
        </p>
      ) : (
        <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-600">
          <Info size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{t('shelters.note.verified')}</span>
        </p>
      )}

      <div className="mt-auto flex flex-col gap-2 pt-4 min-[380px]:flex-row">
        <Link
          to={`/map?focus=shelter&id=${shelter.id}`}
          aria-label={t('shelters.actions.viewOnMapAria', { name: shelter.name })}
          className="btn btn-primary flex-1 px-3 text-sm"
        >
          <MapIcon size={15} aria-hidden="true" />
          {t('shelters.actions.viewOnMap')}
        </Link>
        <a
          href={directionsUrl(shelter)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t('shelters.actions.directionsAria', { name: shelter.name })}
          className="btn btn-secondary flex-1 px-3 text-sm"
        >
          <Navigation size={15} aria-hidden="true" />
          {t('shelters.actions.directions')}
          <ExternalLink size={13} aria-hidden="true" />
        </a>
      </div>
    </article>
  )
}

function SheltersSkeleton({ label }) {
  return (
    <div className="mt-7 grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-live="polite">
      <span className="sr-only">{label}</span>
      {[0, 1, 2, 3, 4, 5].map((item) => (
        <div key={item} className="glass-card animate-pulse p-5">
          <div className="flex items-start justify-between">
            <div className="h-11 w-11 rounded-xl bg-ink-950/[0.06]" />
            <div className="h-5 w-28 rounded-full bg-ink-950/[0.06]" />
          </div>
          <div className="mt-5 h-5 w-4/5 rounded bg-ink-950/[0.06]" />
          <div className="mt-3 h-3 w-full rounded bg-white/85" />
          <div className="mt-2 h-3 w-2/3 rounded bg-white/85" />
          <div className="mt-5 h-16 rounded-xl bg-white/80" />
          <div className="mt-5 flex gap-2">
            <div className="h-11 flex-1 rounded-xl bg-ink-950/[0.06]" />
            <div className="h-11 flex-1 rounded-xl bg-ink-950/[0.06]" />
          </div>
        </div>
      ))}
    </div>
  )
}

export default function ShelterLocatorPage() {
  const { t } = useLanguage()
  const { activeLocation } = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()

  const [shelters, setShelters] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const deferredSearch = useDeferredValue(search)

  const lat = Number(activeLocation.lat)
  const lng = Number(activeLocation.lng)
  const hasCoords =
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  const locationLabel = locationDisplayLabel(activeLocation, t)
  const focusRaw = Number(searchParams.get('focus'))
  const focusId = Number.isInteger(focusRaw) && focusRaw > 0 ? focusRaw : null

  // Ask the backend for distances from the active location (preset, saved,
  // GPS or searched place). The backend returns `distance_km` per shelter.
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    api
      .get('/shelters', { params: hasCoords ? { lat, lng } : {} })
      .then(({ data }) => {
        if (cancelled) return
        setShelters(Array.isArray(data) ? data : [])
      })
      .catch((err) => {
        if (cancelled) return
        const detail = err?.response?.data?.detail
        setError(typeof detail === 'string' && detail ? detail : 'shelters-request-failed')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [reloadToken, hasCoords, lat, lng])

  const reload = useCallback(() => setReloadToken((value) => value + 1), [])

  const { filtered, fallbackShown } = useMemo(() => {
    const term = deferredSearch.trim().toLowerCase()
    const allRows = shelters.map((shelter) => {
      const rawDistance = shelter.distance_km
      const backendDistance =
        rawDistance !== null && rawDistance !== undefined && Number.isFinite(Number(rawDistance))
          ? Number(rawDistance)
          : null
      const computed =
        backendDistance !== null
          ? backendDistance
          : haversineKm(lat, lng, Number(shelter.lat), Number(shelter.lng))
      return {
        shelter,
        distanceKm: Number.isFinite(computed) ? computed : null,
      }
    })

    const withinRadius = allRows.filter(
      (row) => row.distanceKm !== null && row.distanceKm <= NEARBY_RADIUS_KM,
    )

    let base
    let fallbackCount = 0
    if (withinRadius.length > 0) {
      base = withinRadius
    } else if (allRows.length > 0) {
      // Honest fallback: nothing nearby, so show the closest entries and say so.
      const nearest = [...allRows]
        .sort(
          (a, b) =>
            (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9) ||
            a.shelter.name.localeCompare(b.shelter.name),
        )
        .slice(0, FALLBACK_NEAREST_COUNT)
      base = nearest
      fallbackCount = nearest.length
    } else {
      base = []
    }

    // A deep link (?focus=id) should always show the referenced shelter, even
    // when it sits outside the nearby radius.
    if (focusId && !base.some((row) => row.shelter.id === focusId)) {
      const focused = allRows.find((row) => row.shelter.id === focusId)
      if (focused) base = [...base, focused]
    }

    const rows = base.filter(({ shelter }) => {
      if (status === 'operational' && !shelter.is_operational) return false
      if (status === 'non_operational' && shelter.is_operational) return false
      if (!term) return true
      return `${shelter.name} ${shelter.address}`.toLowerCase().includes(term)
    })

    rows.sort((a, b) => {
      const openDiff =
        Number(Boolean(b.shelter.is_operational)) - Number(Boolean(a.shelter.is_operational))
      if (openDiff !== 0) return openDiff
      const distDiff = (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9)
      if (Math.abs(distDiff) > 0.0001) return distDiff
      return a.shelter.name.localeCompare(b.shelter.name)
    })

    return {
      filtered: rows,
      fallbackShown: withinRadius.length === 0 && allRows.length > 0 ? fallbackCount : 0,
    }
  }, [shelters, deferredSearch, status, lat, lng, focusId])

  const focusExists = focusId ? shelters.some((shelter) => shelter.id === focusId) : false
  const focusMissing = Boolean(focusId) && !loading && !error && !focusExists

  useEffect(() => {
    if (!focusId || loading || error || !focusExists) return
    const node = document.getElementById(`shelter-card-${focusId}`)
    if (node) node.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [focusId, loading, error, focusExists])

  const filtersActive = search.trim().length > 0 || status !== 'all'
  const anySample = shelters.some((shelter) => shelter.data_label === 'sample_prototype')
  const clearFilters = () => {
    setSearch('')
    setStatus('all')
  }

  return (
    <div className="section-shell py-6 sm:py-8 lg:py-10">
      <nav
        aria-label={t('shelters.breadcrumbLabel')}
        className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-ink-600"
      >
        <Link
          to="/dashboard"
          className="inline-flex min-h-[36px] items-center rounded px-1 font-medium text-ink-600 transition hover:text-brand-700"
        >
          {t('common.dashboard')}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-semibold text-ink-700">{t('shelters.title')}</span>
      </nav>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <span className="eyebrow">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            {t('shelters.eyebrow')}
          </span>
          <h1 className="mt-3 font-display text-2xl font-bold leading-tight tracking-tight text-ink-950 sm:text-3xl lg:text-4xl">
            {t('shelters.title')}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-700/90 sm:text-base">
            {t('shelters.subtitle')}
          </p>
        </div>
        <Link
          to="/map"
          className="btn btn-secondary w-full shrink-0 px-4 text-sm sm:w-auto"
        >
          <MapIcon size={16} aria-hidden="true" />
          {t('shelters.openMap')}
        </Link>
      </div>

      {anySample && !loading && !error ? (
        <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-indigo-600/25 bg-indigo-600/[0.07] p-3.5 text-xs leading-relaxed text-indigo-800 sm:text-sm">
          <FlaskConical size={16} className="mt-0.5 shrink-0 text-indigo-700" aria-hidden="true" />
          <span>{t('shelters.sampleBanner')}</span>
        </div>
      ) : null}

      {focusMissing ? (
        <div
          role="alert"
          className="mt-4 flex flex-col gap-3 rounded-2xl border border-amber-600/30 bg-amber-600/10 p-4 text-sm text-amber-800 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="flex items-start gap-2 leading-relaxed">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{t('shelters.focusMissing')}</span>
          </p>
          <button
            type="button"
            onClick={() => setSearchParams({}, { replace: true })}
            className="btn btn-secondary shrink-0 px-4 text-sm"
          >
            {t('shelters.clearFocus')}
          </button>
        </div>
      ) : null}

      <div className="mt-5">
        <LocationBar compact />
      </div>

      {/* Search + status filter */}
      <div className="glass-card mt-4 flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 flex-1">
          <label htmlFor="shelter-search" className="field-label text-xs">
            {t('shelters.searchLabel')}
          </label>
          <div className="relative">
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-600"
              aria-hidden="true"
            />
            <input
              id="shelter-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('shelters.searchPlaceholder')}
              maxLength={120}
              autoComplete="off"
              className="input-field min-h-[44px] py-2 pl-10 pr-12 text-sm"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label={t('shelters.searchClear')}
                className="absolute right-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-ink-600 transition hover:bg-ink-950/[0.04] hover:text-ink-950"
              >
                <X size={16} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="min-w-0 lg:shrink-0">
          <p id="shelter-status-label" className="field-label text-xs">
            {t('shelters.statusLabel')}
          </p>
          <div
            role="group"
            aria-labelledby="shelter-status-label"
            className="grid grid-cols-3 gap-1 rounded-xl border border-ink-950/10 bg-white/75 p-1"
          >
            {STATUS_OPTIONS.map((option) => {
              const pressed = status === option
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => setStatus(option)}
                  className={`min-h-[44px] rounded-lg border px-2 py-1.5 text-center text-[11px] font-semibold leading-tight transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600/70 sm:px-3 sm:text-xs ${
                    pressed
                      ? 'border-brand-600/45 bg-brand-600/10 text-brand-800 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.7),0_6px_14px_-10px_rgba(15,76,58,0.55)]'
                      : 'border-transparent text-ink-700 hover:bg-white/85 hover:text-ink-950 active:translate-y-px'
                  }`}
                >
                  {t(`shelters.status.${option}`)}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Result summary */}
      {!loading && !error ? (
        <div className="mt-4 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <p role="status" className="text-xs font-semibold text-ink-700">
              {t('shelters.countShown', { shown: filtered.length, total: shelters.length })}
            </p>
            {fallbackShown === 0 && shelters.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-600/25 bg-brand-600/[0.07] px-2.5 py-1 text-[11px] font-semibold text-brand-700">
                <Navigation size={11} aria-hidden="true" />
                {t('shelters.radiusChip', { radius: NEARBY_RADIUS_KM, location: locationLabel })}
              </span>
            ) : null}
          </div>
          <p className="text-[11px] text-ink-600">
            {t('shelters.sortNote', { location: locationLabel })}
          </p>
        </div>
      ) : null}

      {/* Honest fallback when nothing is listed within the nearby radius */}
      {!loading && !error && fallbackShown > 0 ? (
        <div
          role="status"
          className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-600/30 bg-amber-600/[0.08] p-3.5 text-xs leading-relaxed text-amber-800 sm:text-sm"
        >
          <Info size={16} className="mt-0.5 shrink-0 text-amber-800" aria-hidden="true" />
          <span>
            {t('shelters.fallbackNotice', {
              radius: NEARBY_RADIUS_KM,
              location: locationLabel,
              shown: fallbackShown,
            })}
          </span>
        </div>
      ) : null}

      {/* Error */}
      {error && !loading ? (
        <div
          role="alert"
          className="glass-card mt-5 border-rose-600/30 bg-rose-600/[0.04] p-6 text-center sm:p-8"
        >
          <span className="icon-tile mx-auto border-rose-600/30 bg-rose-600/10 text-rose-700">
            <TriangleAlert size={20} aria-hidden="true" />
          </span>
          <h2 className="mt-3 font-display text-lg font-bold text-ink-950">
            {t('shelters.errorTitle')}
          </h2>
          <p className="mx-auto mt-1.5 max-w-xl text-sm leading-relaxed text-ink-700">
            {t('shelters.errorText')}
          </p>
          <button type="button" onClick={reload} className="btn btn-primary mt-4 px-4">
            <RefreshCw size={16} aria-hidden="true" />
            {t('shelters.retry')}
          </button>
        </div>
      ) : null}

      {loading ? <SheltersSkeleton label={t('shelters.loading')} /> : null}

      {!loading && !error && filtered.length === 0 ? (
        <div className="glass-card mt-6 flex flex-col items-center p-8 text-center sm:p-10">
          <span className="icon-tile border-brand-600/25 bg-brand-600/10 text-brand-700">
            <Search size={20} aria-hidden="true" />
          </span>
          <h2 className="mt-4 font-display text-lg font-bold text-ink-950">
            {shelters.length === 0 ? t('shelters.empty.noneTitle') : t('shelters.empty.title')}
          </h2>
          <p className="mt-1.5 max-w-md text-sm leading-relaxed text-ink-600">
            {shelters.length === 0
              ? t('shelters.empty.noneText')
              : t('shelters.empty.text')}
          </p>
          {filtersActive ? (
            <button type="button" onClick={clearFilters} className="btn btn-secondary mt-4 px-4">
              <X size={15} aria-hidden="true" />
              {t('shelters.empty.action')}
            </button>
          ) : null}
        </div>
      ) : null}

      {!loading && !error && filtered.length > 0 ? (
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map(({ shelter, distanceKm }) => (
            <ShelterCard
              key={shelter.id}
              shelter={shelter}
              distanceKm={distanceKm}
              isFocus={focusId === shelter.id}
              locationLabel={locationLabel}
              t={t}
            />
          ))}
        </div>
      ) : null}

      <p className="mt-6 flex items-start gap-2 rounded-2xl border border-ink-950/10 bg-white/70 px-3.5 py-3 text-[11px] leading-relaxed text-ink-600">
        <Info size={14} className="mt-0.5 shrink-0 text-ink-700" aria-hidden="true" />
        <span>{t('shelters.disclaimer')}</span>
      </p>
    </div>
  )
}
