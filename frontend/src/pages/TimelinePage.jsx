import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  BellRing,
  CloudRain,
  Flag,
  Info,
  Loader2,
  MapPin,
  Megaphone,
  RefreshCw,
  Search,
  TriangleAlert,
  X,
} from 'lucide-react'
import api from '../api/client'
import { useLanguage } from '../context/LanguageContext'
import { formatDateTime, formatRelative } from '../utils/format'

const FILTERS = ['all', 'alert', 'rainfall', 'report', 'risk_change', 'admin_update']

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
  sample_prototype: 'border-indigo-600/30 bg-indigo-600/10 text-indigo-800',
  user_submitted: 'border-rose-600/30 bg-rose-600/10 text-rose-800',
  system_generated: 'border-ink-500/25 bg-ink-400/10 text-ink-700',
}

export default function TimelinePage() {
  const { t, language } = useLanguage()
  const [eventType, setEventType] = useState('all')
  const [areaInput, setAreaInput] = useState('')
  const [areaQuery, setAreaQuery] = useState('')
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false)

  const requestIdRef = useRef(0)

  // Debounce the area text so typing does not fire a request per keystroke.
  useEffect(() => {
    const trimmed = areaInput.trim()
    if (trimmed === areaQuery) return undefined
    const handle = window.setTimeout(() => setAreaQuery(trimmed), 350)
    return () => window.clearTimeout(handle)
  }, [areaInput, areaQuery])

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
          limit: 100,
        },
      })
      .then((response) => {
        if (cancelled || requestIdRef.current !== requestId) return
        setEvents(Array.isArray(response.data) ? response.data : [])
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
  }, [eventType, areaQuery, reloadToken])

  const handleRefresh = useCallback(() => {
    setReloadToken((value) => value + 1)
  }, [])

  const clearArea = () => {
    setAreaInput('')
    setAreaQuery('')
  }

  const clearFilters = () => {
    setEventType('all')
    setAreaInput('')
    setAreaQuery('')
  }

  const showInitialLoading = loading && !hasLoadedOnce
  const hasActiveFilters = eventType !== 'all' || Boolean(areaQuery) || Boolean(areaInput.trim())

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
        <span className="font-semibold text-ink-700">{t('timelinePage.title')}</span>
      </nav>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <span className="eyebrow">
            <span className="h-1.5 w-1.5 rounded-full bg-orange-500" aria-hidden="true" />
            {t('timelinePage.eyebrow')}
          </span>
          <h1 className="mt-3 font-display text-2xl font-bold leading-tight tracking-tight text-ink-950 sm:text-3xl lg:text-4xl">
            {t('timelinePage.title')}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-700/90 sm:text-base">
            {t('timelinePage.subtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing || showInitialLoading}
          className="btn btn-secondary min-h-[44px] w-full shrink-0 px-4 py-2 text-xs sm:w-auto"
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
      <div
        role="note"
        className="mt-4 flex items-start gap-3 rounded-2xl border border-ink-950/10 bg-white/75 p-3.5 text-xs leading-relaxed text-ink-700 sm:p-4"
      >
        <Info size={17} className="mt-0.5 shrink-0 text-brand-700" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-display text-[13px] font-bold text-ink-950">
            {t('timelinePage.noteTitle')}
          </p>
          <p className="mt-0.5 text-ink-600">{t('timelinePage.note')}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="glass-card mt-4 p-3.5 sm:p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          <div className="min-w-0">
            <p id="timeline-type-label" className="text-[11px] font-semibold text-ink-600">
              {t('timelinePage.filtersLabel')}
            </p>
            <div
              role="group"
              aria-labelledby="timeline-type-label"
              className="mt-2 flex flex-wrap gap-1.5"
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
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? key === 'all'
                          ? 'border-brand-600/60 bg-brand-600/15 text-brand-800'
                          : `${style.chip} shadow-sm`
                        : 'border-ink-950/10 bg-white/75 text-ink-700 hover:border-brand-600/35 hover:text-ink-950'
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

          <div className="min-w-0 xl:w-[320px]">
            <label
              htmlFor="timeline-area"
              className="text-[11px] font-semibold text-ink-600"
            >
              {t('timelinePage.areaLabel')}
            </label>
            <div className="relative mt-2">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-600"
                aria-hidden="true"
              />
              <input
                id="timeline-area"
                type="search"
                value={areaInput}
                onChange={(event) => setAreaInput(event.target.value)}
                placeholder={t('timelinePage.areaPlaceholder')}
                autoComplete="off"
                className="input-field min-h-[44px] py-2 pl-9 pr-11 text-sm"
              />
              {areaInput ? (
                <button
                  type="button"
                  onClick={clearArea}
                  aria-label={t('timelinePage.areaClear')}
                  title={t('timelinePage.areaClear')}
                  className="absolute right-0.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-ink-600 transition hover:bg-white/85 hover:text-ink-950"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {/* Feed status line */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-600">
        <p aria-live="polite">
          {!showInitialLoading && !error
            ? t('timelinePage.count', { count: events.length })
            : null}
        </p>
        {refreshing ? (
          <span className="inline-flex items-center gap-1.5 text-ink-700">
            <Loader2 size={12} className="animate-spin" aria-hidden="true" />
            {t('timelinePage.refreshing')}
          </span>
        ) : null}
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
        <ol
          aria-label={t('timelinePage.feedAria')}
          aria-busy={refreshing}
          className="relative mt-4 space-y-3.5 sm:space-y-4"
        >
          {/* Vertical spine, centred under the node column (w-9 on mobile, w-11 on sm+). */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-6 left-[17px] top-4 w-px bg-gradient-to-b from-brand-600/40 via-white/50 to-transparent sm:left-[21px]"
          />
          {events.map((event) => {
            const style = TYPE_STYLES[event.event_type] || FALLBACK_TYPE
            const Icon = style.icon
            const sourceKey = SOURCE_TONES[event.source_label]
              ? event.source_label
              : 'system_generated'
            const isSample = event.source_label === 'sample_prototype'
            const isUserReport = event.event_type === 'report' && event.source_label === 'user_submitted'
            return (
              <li key={event.id} className="relative flex gap-2.5 sm:gap-4">
                <div className="relative z-[1] flex w-9 shrink-0 justify-center sm:w-11">
                  <span
                    className={`mt-3 grid h-9 w-9 place-items-center rounded-full border ring-4 ring-paper sm:h-11 sm:w-11 ${style.node} ${style.ring}`}
                  >
                    <Icon size={16} aria-hidden="true" />
                  </span>
                </div>

                <article
                  data-event-type={event.event_type}
                  data-source={event.source_label}
                  className="glass-card min-w-0 flex-1 p-3.5 sm:p-4"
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

                  <h2 className="mt-2 break-words font-display text-[15px] font-bold leading-snug text-ink-950 sm:text-base">
                    {event.title}
                  </h2>
                  {event.details ? (
                    <p className="mt-1.5 break-words text-xs leading-relaxed text-ink-700 sm:text-[13px]">
                      {event.details}
                    </p>
                  ) : null}

                  {isSample ? (
                    <p className="mt-2 text-[11px] italic leading-relaxed text-indigo-800/80">
                      {t('timelinePage.sampleNote')}
                    </p>
                  ) : null}
                  {isUserReport && event.source_label !== 'sample_prototype' ? (
                    <p className="mt-2 text-[11px] italic leading-relaxed text-amber-800/80">
                      {t('timelinePage.unverifiedNote')}
                    </p>
                  ) : null}

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 border-t border-ink-950/[0.07] pt-2 text-[11px] text-ink-600">
                    <time
                      dateTime={event.timestamp}
                      className="font-semibold text-ink-700"
                    >
                      {formatDateTime(event.timestamp, language)}
                    </time>
                    <span aria-hidden="true" className="text-ink-600">
                      ·
                    </span>
                    <span>{formatRelative(event.timestamp, t)}</span>
                    <span aria-hidden="true" className="text-ink-600">
                      ·
                    </span>
                    <span>
                      {t('timelinePage.sourceLabel')}: {t(`timelinePage.source.${sourceKey}`)}
                    </span>
                  </div>
                </article>
              </li>
            )
          })}
        </ol>
      )}

      <div className="mt-6 flex flex-col gap-2 min-[420px]:flex-row">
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
