import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  BellRing,
  ChevronDown,
  CloudRain,
  Flag,
  Info,
  Loader2,
  MapPin,
  Megaphone,
  RefreshCw,
  TriangleAlert,
  X,
} from 'lucide-react'
import api from '../api/client'
import PlaceAutocomplete from '../components/location/PlaceAutocomplete'
import InfoDisclosureChip from '../components/ui/InfoDisclosureChip'
import PhotoSlider from '../components/ui/PhotoSlider'
import { useLanguage } from '../context/LanguageContext'
import { formatDateTime, formatRelative } from '../utils/format'
import { placeShortLabel } from '../utils/places'

const FILTERS = ['all', 'alert', 'rainfall', 'report', 'risk_change', 'admin_update']
const PAGE_SIZE = 8

// Static class strings so Tailwind keeps them in the build.
const TYPE_STYLES = {
  alert: {
    icon: BellRing,
    color: '#C9852B',
    dot: 'bg-amber-600',
    node: 'border-amber-600/60 bg-amber-600/15 text-amber-800',
    chip: 'border-amber-600/35 bg-amber-600/10 text-amber-800',
    ring: 'ring-amber-600/20',
  },
  rainfall: {
    icon: CloudRain,
    color: '#3B8EA5',
    dot: 'bg-sky-600',
    node: 'border-sky-600/60 bg-sky-600/15 text-sky-800',
    chip: 'border-sky-600/35 bg-sky-600/10 text-sky-800',
    ring: 'ring-sky-600/20',
  },
  report: {
    icon: Flag,
    color: '#D9465A',
    dot: 'bg-rose-600',
    node: 'border-rose-600/60 bg-rose-600/15 text-rose-800',
    chip: 'border-rose-600/35 bg-rose-600/10 text-rose-800',
    ring: 'ring-rose-600/20',
  },
  risk_change: {
    icon: Activity,
    color: '#5B6BB5',
    dot: 'bg-indigo-600',
    node: 'border-indigo-600/60 bg-indigo-600/15 text-indigo-800',
    chip: 'border-indigo-600/35 bg-indigo-600/10 text-indigo-800',
    ring: 'ring-indigo-600/20',
  },
  admin_update: {
    icon: Megaphone,
    color: '#1F8A63',
    dot: 'bg-emerald-600',
    node: 'border-emerald-600/60 bg-emerald-600/15 text-emerald-800',
    chip: 'border-emerald-600/35 bg-emerald-600/10 text-emerald-800',
    ring: 'ring-emerald-600/20',
  },
}

const FALLBACK_TYPE = {
  icon: Info,
  color: '#7D8A82',
  dot: 'bg-ink-400',
  node: 'border-ink-500/60 bg-ink-400/15 text-ink-900',
  chip: 'border-ink-500/35 bg-ink-400/10 text-ink-950',
  ring: 'ring-slate-400/20',
}

const SOURCE_TONES = {
  ndma_sachet: 'border-amber-600/30 bg-amber-600/10 text-amber-800',
  open_meteo_rainfall: 'border-sky-600/30 bg-sky-600/10 text-sky-800',
  open_meteo_weather: 'border-cyan-600/30 bg-cyan-600/10 text-cyan-800',
  user_submitted: 'border-rose-600/30 bg-rose-600/10 text-rose-800',
  system_generated: 'border-ink-500/25 bg-ink-400/10 text-ink-700',
}

export default function TimelinePage() {
  const { t, language } = useLanguage()
  const [eventType, setEventType] = useState('all')
  const [areaInput, setAreaInput] = useState('')
  const [areaQuery, setAreaQuery] = useState('')
  // When a suggestion is picked we keep its coordinates so nearby live alerts
  // and city rainfall updates match even if their area labels differ.
  const [areaSelection, setAreaSelection] = useState(null)
  const [events, setEvents] = useState([])
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false)

  const requestIdRef = useRef(0)

  // Debounce the area text so typing does not fire a request per keystroke.
  useEffect(() => {
    if (areaSelection) return undefined
    const trimmed = areaInput.trim()
    if (trimmed === areaQuery) return undefined
    const handle = window.setTimeout(() => setAreaQuery(trimmed), 350)
    return () => window.clearTimeout(handle)
  }, [areaInput, areaQuery, areaSelection])

  const hasLoadedRef = useRef(false)
  useEffect(() => {
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    let cancelled = false

    if (hasLoadedRef.current) setRefreshing(true)
    else setLoading(true)
    setError(false)

    api
      .get('/timeline', {
        params: {
          event_type: eventType,
          area: areaQuery || undefined,
          lat: areaSelection ? areaSelection.lat : undefined,
          lng: areaSelection ? areaSelection.lng : undefined,
          radius_km: areaSelection ? 50 : undefined,
          limit: 100,
        },
      })
      .then((response) => {
        if (cancelled || requestIdRef.current !== requestId) return
        setEvents(Array.isArray(response.data) ? response.data : [])
        setVisibleCount(PAGE_SIZE)
        hasLoadedRef.current = true
        setHasLoadedOnce(true)
      })
      .catch(() => {
        if (cancelled || requestIdRef.current !== requestId) return
        setError(true)
      })
      .finally(() => {
        if (cancelled || requestIdRef.current !== requestId) return
        setLoading(false)
        setRefreshing(false)
      })

    return () => {
      cancelled = true
    }
  }, [eventType, areaQuery, areaSelection, reloadToken])

  const handleRefresh = useCallback(() => {
    setReloadToken((value) => value + 1)
  }, [])

  const clearArea = () => {
    setAreaInput('')
    setAreaQuery('')
    setAreaSelection(null)
  }

  const clearFilters = () => {
    setEventType('all')
    setAreaInput('')
    setAreaQuery('')
    setAreaSelection(null)
  }

  const handleAreaChange = (value) => {
    setAreaInput(value)
    if (areaSelection) setAreaSelection(null)
  }

  const handleAreaSelect = (place) => {
    const text = String(place?.name || place?.label || '').trim()
    setAreaInput(placeShortLabel(place, 120) || text)
    setAreaSelection({
      text,
      lat: Number(place?.lat),
      lng: Number(place?.lng),
    })
    setAreaQuery(text)
  }

  const showInitialLoading = loading && !hasLoadedOnce
  const hasActiveFilters = eventType !== 'all' || Boolean(areaQuery) || Boolean(areaInput.trim())
  const visibleEvents = events.slice(0, visibleCount)
  const remainingCount = Math.max(0, events.length - visibleEvents.length)

  const filterPills = useMemo(
    () =>
      FILTERS.map((key) => ({
        key,
        label: t(`timelinePage.types.${key}`),
        style: key === 'all' ? null : TYPE_STYLES[key],
      })),
    [t],
  )

  return (
    <div className="section-shell py-4 sm:py-8 lg:py-9">
      <nav
        aria-label={t('map.breadcrumbLabel')}
        className="mb-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-600 sm:mb-3"
      >
        <Link
          to="/dashboard"
          className="inline-flex min-h-[44px] items-center rounded px-2 font-medium text-ink-600 transition hover:text-brand-700"
        >
          {t('common.dashboard')}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-semibold text-ink-700">{t('timelinePage.title')}</span>
      </nav>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <span className="eyebrow">
            <span className="h-1.5 w-1.5 rounded-full bg-orange-500" aria-hidden="true" />
            {t('timelinePage.eyebrow')}
          </span>
          <h1 className="mt-2 font-display text-[22px] font-bold leading-tight tracking-tight text-ink-950 sm:mt-3 sm:text-3xl lg:text-4xl">
            {t('timelinePage.title')}
          </h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-ink-700/90 sm:mt-2 sm:text-base">
            {t('timelinePage.subtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing || showInitialLoading}
          className="btn btn-secondary hidden min-h-[44px] shrink-0 px-4 py-2 text-xs lg:inline-flex"
        >
          <RefreshCw
            size={14}
            className={refreshing ? 'animate-spin' : undefined}
            aria-hidden="true"
          />
          {refreshing ? t('timelinePage.refreshing') : t('timelinePage.refresh')}
        </button>
      </div>

      {/* Honest note */}
      <div className="mt-3">
        <InfoDisclosureChip
          label={t('timelinePage.noteChip')}
          details={`${t('timelinePage.noteTitle')}. ${t('timelinePage.note')}`}
        />
      </div>

      <PhotoSlider galleryKey="timeline" className="mt-2.5" />

      {/* Filters */}
      <div className="glass-card mt-3 p-3.5 sm:mt-4 sm:p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          <div className="min-w-0">
            <p id="timeline-type-label" className="text-[11px] font-semibold text-ink-600">
              {t('timelinePage.filtersLabel')}
            </p>
            <div
              role="group"
              aria-labelledby="timeline-type-label"
              className="no-scrollbar -mx-1 mt-1.5 flex flex-nowrap items-center gap-1.5 overflow-x-auto px-1 pb-0.5"
            >
              {filterPills.map(({ key, label, style }) => {
                const active = eventType === key
                const Icon = style?.icon
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    data-filter={key}
                    onClick={() => setEventType(key)}
                    className={`neu-pill inline-flex min-h-[44px] shrink-0 snap-start items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                      active
                        ? key === 'all'
                          ? 'text-brand-800'
                          : style.chip
                        : 'text-ink-700 hover:text-ink-950'
                    }`}
                  >
                    {Icon ? (
                      <Icon size={13} aria-hidden="true" />
                    ) : (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          active ? 'bg-brand-700' : 'bg-ink-500'
                        }`}
                        aria-hidden="true"
                      />
                    )}
                    {label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="min-w-0 xl:w-[340px]">
            <label
              htmlFor="timeline-area"
              className="text-[11px] font-semibold text-ink-600"
            >
              {t('timelinePage.areaLabel')}
            </label>
            <PlaceAutocomplete
              id="timeline-area"
              value={areaInput}
              onChange={handleAreaChange}
              onSelect={handleAreaSelect}
              onClear={clearArea}
              clearLabel={t('timelinePage.areaClear')}
              placeholder={t('timelinePage.areaPlaceholder')}
              containerClassName="mt-2"
              className="min-h-[44px] py-2"
            />
          </div>
        </div>
      </div>

      {/* Feed status line + compact mobile refresh (aligned with the feed) */}
      <div className="mt-3 flex items-center justify-between gap-2 text-[11px] leading-snug text-ink-600">
        <p aria-live="polite" className="min-w-0">
          {!showInitialLoading && !error
            ? t('timelinePage.count', { count: visibleEvents.length })
            : null}
        </p>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing || showInitialLoading}
          className="btn btn-secondary min-h-[44px] shrink-0 px-3 py-1.5 text-[11px] lg:hidden"
        >
          <RefreshCw
            size={13}
            className={refreshing ? 'animate-spin' : undefined}
            aria-hidden="true"
          />
          {refreshing ? t('timelinePage.refreshing') : t('timelinePage.refresh')}
        </button>
      </div>

      {/* Feed */}
      {showInitialLoading ? (
        <div className="mt-3 space-y-4" aria-busy="true" aria-live="polite">
          <p className="flex items-center gap-2 text-xs text-ink-600">
            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            {t('timelinePage.loading')}
          </p>
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="flex gap-3 sm:gap-4">
              <div className="flex w-8 shrink-0 justify-center">
                <div className="mt-4 h-8 w-8 animate-pulse rounded-full bg-white/85" />
              </div>
              <div className="glass-card h-32 min-w-0 flex-1 animate-pulse" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="mt-3 rounded-2xl border border-rose-600/30 bg-rose-600/10 p-5 text-sm text-rose-900"
        >
          <p className="flex items-center gap-2 font-display text-base font-bold">
            <TriangleAlert size={18} className="shrink-0 text-rose-700" aria-hidden="true" />
            {t('timelinePage.errorTitle')}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-rose-800/85">
            {t('timelinePage.errorText')}
          </p>
          <button
            type="button"
            onClick={handleRefresh}
            className="btn btn-secondary mt-3 min-h-[44px] px-4 py-2 text-xs"
          >
            <RefreshCw size={14} aria-hidden="true" />
            {t('timelinePage.retry')}
          </button>
        </div>
      ) : events.length === 0 ? (
        <div className="glass-card mt-3 p-6 text-center sm:p-10">
          <span className="icon-tile mx-auto border-orange-600/25 bg-orange-600/10 text-orange-700">
            <Activity size={20} aria-hidden="true" />
          </span>
          <p className="mt-3 font-display text-lg font-bold text-ink-950">
            {t('timelinePage.emptyTitle')}
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-ink-600">
            {t('timelinePage.emptyText')}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="btn btn-secondary mt-4 min-h-[44px] px-4 py-2 text-xs"
            >
              <X size={14} aria-hidden="true" />
              {t('timelinePage.clearFilters')}
            </button>
          ) : null}
        </div>
      ) : (
        <>
        <ol
          aria-label={t('timelinePage.feedAria')}
          aria-busy={refreshing}
          className="relative mt-3 space-y-2.5 sm:mt-4 sm:space-y-3.5"
        >
          {/* Vertical spine, centred under the node column (w-9 on mobile, w-11 on sm+). */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-6 left-[17px] top-4 w-px bg-gradient-to-b from-brand-600/40 via-white/50 to-transparent sm:left-[21px]"
          />
          {visibleEvents.map((event) => {
            const style = TYPE_STYLES[event.event_type] || FALLBACK_TYPE
            const Icon = style.icon
            const sourceKey = SOURCE_TONES[event.source_label]
              ? event.source_label
              : 'system_generated'
            const isUserReport = event.event_type === 'report' && event.source_label === 'user_submitted'
            return (
              <li key={event.id} className="relative flex gap-2.5 sm:gap-4">
                <div className="relative z-[1] flex w-9 shrink-0 justify-center sm:w-11">
                  <span
                    className={`mt-2.5 grid h-8 w-8 place-items-center rounded-full border ring-4 ring-paper sm:mt-3 sm:h-10 sm:w-10 ${style.node} ${style.ring}`}
                  >
                    <Icon size={14} aria-hidden="true" />
                  </span>
                </div>

                <article
                  data-event-type={event.event_type}
                  data-source={event.source_label}
                  className="glass-card min-w-0 flex-1 p-3 sm:p-3.5"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${style.chip}`}
                    >
                      <Icon size={11} aria-hidden="true" />
                      {t(`timelinePage.types.${event.event_type}`) || event.event_type}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                        SOURCE_TONES[sourceKey]
                      }`}
                    >
                      {t(`timelinePage.source.${sourceKey}`)}
                    </span>
                    {event.area_name ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-ink-950/15 bg-[rgba(251,250,247,0.92)] px-2 py-0.5 text-[10px] font-semibold text-ink-800">
                        <MapPin size={10} aria-hidden="true" />
                        {event.area_name}
                      </span>
                    ) : null}
                  </div>

                  <h2 className="mt-1.5 break-words font-display text-sm font-bold leading-snug text-ink-950 sm:text-[15px]">
                    {event.title}
                  </h2>
                  {event.details ? (
                    <p className="mt-1 break-words text-xs leading-relaxed text-ink-700 sm:mt-1.5 sm:text-[13px]">
                      {event.details}
                    </p>
                  ) : null}

                  {isUserReport ? (
                    <p className="mt-1.5 text-[11px] italic leading-relaxed text-amber-800/80">
                      {t('timelinePage.unverifiedNote')}
                    </p>
                  ) : null}

                  <div className="mt-2 flex items-center justify-between gap-2 border-t border-ink-950/[0.07] pt-1.5 text-[11px] text-ink-600">
                    <time
                      dateTime={event.timestamp}
                      className="min-w-0 truncate font-semibold text-ink-700"
                    >
                      {formatDateTime(event.timestamp, language)}
                    </time>
                    <span className="shrink-0">{formatRelative(event.timestamp, t)}</span>
                  </div>
                </article>
              </li>
            )
          })}
        </ol>
        {remainingCount > 0 ? (
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
              className="btn btn-secondary min-h-[44px] w-full px-4 text-xs sm:w-auto sm:min-w-[220px]"
            >
              <ChevronDown size={15} aria-hidden="true" />
              {t('timelinePage.loadMore')}
              <span className="text-[11px] font-medium text-ink-600">
                ({t('timelinePage.remaining', { count: remainingCount })})
              </span>
            </button>
          </div>
        ) : null}
        </>
      )}

      <div className="mt-5 flex flex-col gap-2 min-[420px]:flex-row">
        <Link to="/report" className="btn btn-secondary w-full px-4 text-sm min-[420px]:w-auto">
          {t('nav.report')}
        </Link>
        <Link
          to="/routes"
          className="btn btn-ghost w-full border border-ink-950/10 px-4 text-sm min-[420px]:w-auto"
        >
          {t('nav.routes')}
        </Link>
        <Link
          to="/dashboard"
          className="btn btn-ghost w-full border border-ink-950/10 px-4 text-sm min-[420px]:w-auto"
        >
          {t('common.backToDashboard')}
        </Link>
      </div>
    </div>
  )
}
