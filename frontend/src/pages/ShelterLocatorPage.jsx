import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Building2,
  CheckCircle2,
  ExternalLink,
  Info,
  Loader2,
  Map as MapIcon,
  MapPin,
  Navigation,
  PencilLine,
  Phone,
  RefreshCw,
  Save,
  Search,
  TriangleAlert,
  X,
} from 'lucide-react'
import api from '../api/client'
import LocationBar from '../components/location/LocationBar'
import InfoDisclosureChip from '../components/ui/InfoDisclosureChip'
import PhotoSlider from '../components/ui/PhotoSlider'
import { locationDisplayLabel } from '../config/locations'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useLocation } from '../context/LocationContext'
import {
  formatDistance,
  formatRelative,
  haversineKm,
  relativeTimeParts,
} from '../utils/format'

const STATUS_OPTIONS = ['all', 'operational', 'full', 'standby']
const STATUS_ORDER = { operational: 0, full: 1, standby: 2 }
const STATUS_TONES = {
  operational: {
    icon: 'border-emerald-600/25 bg-emerald-600/10 text-emerald-700',
    badge: 'border-emerald-600/30 bg-emerald-600/10 text-emerald-800',
    dot: 'bg-emerald-500',
  },
  full: {
    icon: 'border-amber-600/25 bg-amber-600/10 text-amber-700',
    badge: 'border-amber-600/30 bg-amber-600/10 text-amber-800',
    dot: 'bg-amber-500',
  },
  standby: {
    icon: 'border-ink-500/20 bg-ink-400/10 text-ink-700',
    badge: 'border-ink-500/25 bg-ink-400/10 text-ink-700',
    dot: 'bg-ink-400',
  },
}

function shelterStatus(shelter) {
  if (['operational', 'full', 'standby'].includes(shelter?.status)) {
    return shelter.status
  }
  if (!shelter?.is_operational) return 'standby'
  if (Number(shelter?.available_spots) === 0) return 'full'
  return 'operational'
}

function formatUpdatedLabel(value, t, now) {
  const parts = relativeTimeParts(value, now)
  if (!parts) return '—'
  if (parts.unit === 'justNow') return t('shelters.updatedJustNow')
  return t('shelters.updatedAgo', { time: formatRelative(value, t, now) })
}

function parseOptionalCount(raw) {
  const trimmed = String(raw ?? '').trim()
  if (trimmed === '') return { ok: true, value: null }
  if (!/^\d+$/.test(trimmed)) return { ok: false, value: null }
  const value = Number(trimmed)
  if (!Number.isSafeInteger(value) || value > 1_000_000) return { ok: false, value: null }
  return { ok: true, value }
}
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

function ShelterCard({
  shelter,
  distanceKm,
  isFocus,
  locationLabel,
  t,
  now,
  isAdmin,
  onEdit,
}) {
  const currentStatus = shelterStatus(shelter)
  const tone = STATUS_TONES[currentStatus] || STATUS_TONES.standby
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
        <span className={`icon-tile ${tone.icon}`}>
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
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${tone.badge}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
            {t(`shelters.badge.${currentStatus}`)}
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
        <time dateTime={shelter.updated_at || undefined}>
          {formatUpdatedLabel(shelter.updated_at, t, now)}
        </time>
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

      <div className="mt-auto space-y-2 pt-4">
        {isAdmin ? (
          <button
            type="button"
            onClick={() => onEdit(shelter)}
            aria-label={t('shelters.edit.actionAria', { name: shelter.name })}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-amber-600/30 bg-amber-600/[0.08] px-3 text-sm font-semibold text-amber-900 transition hover:border-amber-700/45 hover:bg-amber-600/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2 active:scale-[0.99]"
          >
            <PencilLine size={15} aria-hidden="true" />
            {t('shelters.edit.action')}
          </button>
        ) : null}
        <div className="flex flex-col gap-2 min-[380px]:flex-row">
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
      </div>
    </article>
  )
}

function ShelterEditDialog({ shelter, onClose, onSaved, t }) {
  const initialStatus = shelterStatus(shelter)
  const [status, setStatus] = useState(initialStatus)
  const [capacity, setCapacity] = useState(
    shelter.capacity === null || shelter.capacity === undefined ? '' : String(shelter.capacity),
  )
  const [available, setAvailable] = useState(
    shelter.available_spots === null || shelter.available_spots === undefined
      ? ''
      : String(shelter.available_spots),
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const titleId = `shelter-edit-title-${shelter.id}`

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, saving])

  const chooseStatus = (nextStatus) => {
    setStatus(nextStatus)
    setError('')
    if (nextStatus === 'full') {
      setAvailable('0')
    } else if (nextStatus === 'operational' && available === '0') {
      setAvailable('')
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (saving) return
    setError('')

    const capacityResult = parseOptionalCount(capacity)
    const availableResult =
      status === 'full' ? { ok: true, value: 0 } : parseOptionalCount(available)

    if (!capacityResult.ok || !availableResult.ok) {
      setError(t('shelters.edit.errors.invalidNumber'))
      return
    }
    if (
      status === 'operational' &&
      availableResult.value !== null &&
      availableResult.value === 0
    ) {
      setError(t('shelters.edit.errors.operationalNeedsSpace'))
      return
    }
    if (
      capacityResult.value !== null &&
      availableResult.value !== null &&
      availableResult.value > capacityResult.value
    ) {
      setError(t('shelters.edit.errors.availableOverCapacity'))
      return
    }

    setSaving(true)
    try {
      const { data } = await api.patch(`/shelters/${shelter.id}`, {
        status,
        capacity: capacityResult.value,
        available_spots: status === 'full' ? 0 : availableResult.value,
      })
      onSaved(data)
    } catch (err) {
      const detail = err?.response?.data?.detail
      const code = detail && typeof detail === 'object' ? detail.code : null
      if (err?.response?.status === 403) {
        setError(t('shelters.edit.errorForbidden'))
      } else if (code === 'shelter_operational_needs_space') {
        setError(t('shelters.edit.errors.operationalNeedsSpace'))
      } else if (code === 'shelter_capacity_conflict') {
        setError(t('shelters.edit.errors.availableOverCapacity'))
      } else {
        setError(t('shelters.edit.errorGeneric'))
      }
    } finally {
      setSaving(false)
    }
  }

  const statusHint =
    status === 'full'
      ? t('shelters.edit.fullHint')
      : status === 'standby'
        ? t('shelters.edit.standbyHint')
        : t('shelters.edit.availableHint')

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/50 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="glass-panel max-h-[92vh] w-full max-w-lg overflow-y-auto p-5 sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="eyebrow">
              <PencilLine size={12} aria-hidden="true" />
              {t('shelters.edit.adminNote')}
            </p>
            <h2 id={titleId} className="mt-2 font-display text-lg font-bold text-ink-950 sm:text-xl">
              {t('shelters.edit.title')}
            </h2>
            <p className="mt-1 text-sm font-semibold text-ink-800">{shelter.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label={t('shelters.edit.close')}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink-950/10 bg-white/80 text-ink-700 transition hover:bg-white hover:text-ink-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 disabled:opacity-50"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-ink-600">{t('shelters.edit.subtitle')}</p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
          <fieldset>
            <legend className="field-label text-xs">{t('shelters.edit.statusLabel')}</legend>
            <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-xl border border-ink-950/10 bg-white/75 p-1">
              {['operational', 'full', 'standby'].map((option) => {
                const pressed = status === option
                return (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={pressed}
                    onClick={() => chooseStatus(option)}
                    className={`neu-pill min-h-[44px] rounded-xl border px-2 py-1.5 text-center text-xs font-semibold leading-tight ${
                      pressed ? 'text-brand-800' : 'text-ink-700 hover:text-ink-950'
                    }`}
                  >
                    {t(`shelters.edit.status.${option}`)}
                  </button>
                )
              })}
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">{statusHint}</p>
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`shelter-available-${shelter.id}`} className="field-label text-xs">
                {t('shelters.edit.availableLabel')}
              </label>
              <input
                id={`shelter-available-${shelter.id}`}
                type="number"
                min="0"
                max="1000000"
                step="1"
                inputMode="numeric"
                value={status === 'full' ? '0' : available}
                disabled={status === 'full' || saving}
                onChange={(event) => setAvailable(event.target.value)}
                placeholder={t('shelters.edit.optional')}
                className="input-field mt-1 min-h-[44px] py-2 text-sm disabled:opacity-60"
              />
              <p className="mt-1 text-[11px] leading-relaxed text-ink-600">
                {t('shelters.edit.unknownHint')}
              </p>
            </div>
            <div>
              <label htmlFor={`shelter-capacity-${shelter.id}`} className="field-label text-xs">
                {t('shelters.edit.capacityLabel')}
              </label>
              <input
                id={`shelter-capacity-${shelter.id}`}
                type="number"
                min="0"
                max="1000000"
                step="1"
                inputMode="numeric"
                value={capacity}
                disabled={saving}
                onChange={(event) => setCapacity(event.target.value)}
                placeholder={t('shelters.edit.optional')}
                className="input-field mt-1 min-h-[44px] py-2 text-sm disabled:opacity-60"
              />
              <p className="mt-1 text-[11px] leading-relaxed text-ink-600">
                {t('shelters.edit.optional')}
              </p>
            </div>
          </div>

          {error ? (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-600/25 bg-rose-600/[0.07] px-3 py-2.5 text-xs leading-relaxed text-rose-800"
            >
              <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="btn btn-secondary min-h-[44px] px-4 text-sm disabled:opacity-60"
            >
              {t('shelters.edit.cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn btn-primary min-h-[44px] px-4 text-sm disabled:opacity-60"
            >
              {saving ? (
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              ) : (
                <Save size={15} aria-hidden="true" />
              )}
              {saving ? t('shelters.edit.saving') : t('shelters.edit.save')}
            </button>
          </div>
        </form>
      </div>
    </div>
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
  const { isAdmin } = useAuth()
  const { activeLocation } = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()

  const [shelters, setShelters] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [editingShelter, setEditingShelter] = useState(null)
  const [savedNotice, setSavedNotice] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const hasLoadedRef = useRef(false)
  const lastQueryKeyRef = useRef(null)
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

  // Keep relative "Updated …" labels accurate while the page stays open.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!savedNotice) return undefined
    const timer = setTimeout(() => setSavedNotice(''), 5000)
    return () => clearTimeout(timer)
  }, [savedNotice])

  // Ask the backend for distances from the active location (preset, saved,
  // GPS or searched place). The backend returns `distance_km` per shelter.
  useEffect(() => {
    let cancelled = false
    const queryKey = `${lat},${lng}`
    const fullLoad = !hasLoadedRef.current || lastQueryKeyRef.current !== queryKey
    if (fullLoad) setLoading(true)
    else setRefreshing(true)
    setError(null)
    api
      .get('/shelters', { params: hasCoords ? { lat, lng } : {} })
      .then(({ data }) => {
        if (cancelled) return
        setShelters(Array.isArray(data) ? data : [])
        setNow(Date.now())
        lastQueryKeyRef.current = queryKey
      })
      .catch((err) => {
        if (cancelled) return
        const detail = err?.response?.data?.detail
        setError(typeof detail === 'string' && detail ? detail : 'shelters-request-failed')
      })
      .finally(() => {
        if (!cancelled) {
          hasLoadedRef.current = true
          setLoading(false)
          setRefreshing(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [reloadToken, hasCoords, lat, lng])

  const reload = useCallback(() => setReloadToken((value) => value + 1), [])

  const handleSaved = useCallback(
    (updated) => {
      setShelters((previous) =>
        previous.map((row) =>
          row.id === updated.id
            ? { ...updated, distance_km: row.distance_km ?? null }
            : row,
        ),
      )
      setEditingShelter(null)
      setSavedNotice(t('shelters.edit.saved'))
      setNow(Date.now())
    },
    [t],
  )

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
      if (status !== 'all' && shelterStatus(shelter) !== status) return false
      if (!term) return true
      return `${shelter.name} ${shelter.address}`.toLowerCase().includes(term)
    })

    rows.sort((a, b) => {
      const statusDiff =
        (STATUS_ORDER[shelterStatus(a.shelter)] ?? 9) -
        (STATUS_ORDER[shelterStatus(b.shelter)] ?? 9)
      if (statusDiff !== 0) return statusDiff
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
    <div className="section-shell py-4 sm:py-8 lg:py-10">
      <nav
        aria-label={t('shelters.breadcrumbLabel')}
        className="mb-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-600 sm:mb-3"
      >
        <Link
          to="/dashboard"
          className="inline-flex min-h-[44px] items-center rounded px-2 font-medium text-ink-600 transition hover:text-brand-700"
        >
          {t('common.dashboard')}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-semibold text-ink-700">{t('shelters.title')}</span>
      </nav>

      <div className="flex flex-col gap-2.5 sm:gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <span className="eyebrow">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            {t('shelters.eyebrow')}
          </span>
          <h1 className="mt-1.5 font-display text-[22px] font-bold leading-tight tracking-tight text-ink-950 sm:mt-2.5 sm:text-3xl lg:text-4xl">
            {t('shelters.title')}
          </h1>
          <p className="mt-1 text-[13px] leading-snug text-ink-700/90 sm:mt-1.5 sm:text-base">
            {t('shelters.subtitle')}
          </p>
        </div>
        <Link
          to="/map"
          className="btn btn-secondary min-h-[44px] w-auto self-start px-4 text-xs sm:self-auto sm:text-sm"
        >
          <MapIcon size={16} aria-hidden="true" />
          {t('shelters.openMap')}
        </Link>
      </div>

      {anySample && !loading && !error ? (
        <div className="mt-3">
          <InfoDisclosureChip
            label={t('shelters.sampleChip')}
            details={t('shelters.sampleBanner')}
          />
        </div>
      ) : null}

      {focusMissing ? (
        <div
          role="alert"
          className="mt-3 flex flex-col gap-3 rounded-2xl border border-amber-600/30 bg-amber-600/10 p-4 text-sm text-amber-800 sm:flex-row sm:items-center sm:justify-between"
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

      <PhotoSlider galleryKey="shelters" className="mt-2.5" />

      <div className="mt-4">
        <LocationBar compact />
      </div>

      {/* Search + status filter */}
      <div className="glass-card mt-3 flex flex-col gap-4 p-4 sm:mt-4 sm:p-5 lg:flex-row lg:items-end lg:justify-between">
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
                  className={`neu-pill min-h-[44px] rounded-xl border px-2 py-1.5 text-center text-[11px] font-semibold leading-tight sm:px-3 sm:text-xs ${
                    pressed ? 'text-brand-800' : 'text-ink-700 hover:text-ink-950'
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
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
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
          <div className="flex items-center justify-between gap-2 sm:justify-end sm:gap-2.5">
            <p className="min-w-0 text-[11px] leading-snug text-ink-600">
              {t('shelters.sortNote', { location: locationLabel })}
            </p>
            <button
              type="button"
              onClick={reload}
              disabled={refreshing}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-ink-950/10 bg-white/80 px-3.5 py-1 text-[11px] font-semibold text-ink-700 transition hover:border-brand-600/30 hover:bg-white hover:text-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 active:scale-[0.98] disabled:opacity-60"
            >
              <RefreshCw
                size={12}
                className={refreshing ? 'animate-spin' : ''}
                aria-hidden="true"
              />
              {refreshing ? t('shelters.refreshing') : t('shelters.refresh')}
            </button>
          </div>
        </div>
      ) : null}

      {savedNotice ? (
        <div
          role="status"
          className="mt-4 flex items-start gap-2 rounded-2xl border border-emerald-600/25 bg-emerald-600/[0.07] px-3.5 py-3 text-xs font-medium leading-relaxed text-emerald-800 sm:text-sm"
        >
          <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{savedNotice}</span>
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

      {!loading && !error && !refreshing && filtered.length === 0 ? (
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
              now={now}
              isAdmin={isAdmin}
              onEdit={setEditingShelter}
            />
          ))}
        </div>
      ) : null}

      <div className="mt-6">
        <InfoDisclosureChip
          label={t('shelters.sampleChip')}
          details={t('shelters.disclaimer')}
        />
      </div>

      {editingShelter ? (
        <ShelterEditDialog
          shelter={editingShelter}
          onClose={() => setEditingShelter(null)}
          onSaved={handleSaved}
          t={t}
        />
      ) : null}
    </div>
  )
}
