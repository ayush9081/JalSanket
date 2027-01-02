import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  BellRing,
  CheckCircle2,
  ChevronDown,
  Clock3,
  CloudFog,
  CloudRain,
  Construction,
  Droplets,
  ExternalLink,
  Info,
  Loader2,
  MapPin,
  MessageSquareText,
  Mountain,
  PhoneCall,
  Radio,
  RefreshCw,
  Search,
  Send,
  TriangleAlert,
  Waves,
  X,
} from 'lucide-react'
import api from '../api/client'
import PlaceAutocomplete from '../components/location/PlaceAutocomplete'
import InfoDisclosureChip from '../components/ui/InfoDisclosureChip'
import PhotoSlider from '../components/ui/PhotoSlider'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { extractApiError } from '../utils/apiError'
import { formatDateTime, formatRelative } from '../utils/format'

const SEVERITIES = ['all', 'low', 'moderate', 'high']
const CHANNELS = ['sms', 'voice_call']

const SEVERITY_TONES = {
  low: {
    badge: 'border-emerald-600/35 bg-emerald-600/10 text-emerald-800',
    dot: 'bg-emerald-600',
    border: 'border-l-emerald-600/70',
  },
  moderate: {
    badge: 'border-amber-600/35 bg-amber-600/10 text-amber-800',
    dot: 'bg-amber-600',
    border: 'border-l-amber-600/70',
  },
  high: {
    badge: 'border-rose-600/40 bg-rose-600/10 text-rose-800',
    dot: 'bg-rose-600',
    border: 'border-l-rose-600/70',
  },
}

const TYPE_STYLES = {
  flood: { icon: Waves, chip: 'border-blue-600/35 bg-blue-600/10 text-blue-800' },
  rainfall: { icon: CloudRain, chip: 'border-sky-600/35 bg-sky-600/10 text-sky-800' },
  waterlogging: { icon: Droplets, chip: 'border-brand-600/35 bg-brand-600/10 text-brand-800' },
  road_blockage: { icon: Construction, chip: 'border-orange-600/35 bg-orange-600/10 text-orange-800' },
  weather: { icon: CloudFog, chip: 'border-slate-600/35 bg-slate-600/10 text-slate-800' },
  geological: { icon: Mountain, chip: 'border-stone-600/35 bg-stone-600/10 text-stone-800' },
  advisory: { icon: Info, chip: 'border-ink-500/30 bg-ink-400/10 text-ink-900' },
}

const FALLBACK_TYPE = { icon: Info, chip: 'border-ink-500/30 bg-ink-400/10 text-ink-900' }

const CHANNEL_ICONS = {
  sms: MessageSquareText,
  voice_call: PhoneCall,
}

const SOURCE_NAME_KEYS = {
  ndma_sachet: 'alertsPage.feed.sources.ndma',
  open_meteo_rainfall: 'alertsPage.feed.sources.openMeteo',
  unavailable: 'alertsPage.feed.sources.unavailable',
}

// Live alert refs look like "sachet:1001" or "openmeteo:patna"; keep DOM ids simple.
function domKey(value) {
  return String(value || 'alert').replace(/[^A-Za-z0-9_-]/g, '-')
}

// Mirrors the server-side masking: show only the last four digits.
function maskPhone(value) {
  const digits = String(value || '').replace(/\D/g, '')
  if (!digits) return ''
  if (digits.length <= 4) return '*'.repeat(digits.length)
  return '*'.repeat(digits.length - 4) + digits.slice(-4)
}

export default function AlertsPage() {
  const { t, language } = useLanguage()
  const { user } = useAuth()

  const [severity, setSeverity] = useState('all')
  const [queryInput, setQueryInput] = useState('')
  const [query, setQuery] = useState('')
  const [feed, setFeed] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(false)
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)

  const [history, setHistory] = useState([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState(false)
  const [circleMembers, setCircleMembers] = useState([])

  const [openAlertRef, setOpenAlertRef] = useState(null)
  const [form, setForm] = useState({ channel: 'sms', includeSelf: true, includeCircle: true })
  const [dispatching, setDispatching] = useState(false)
  const [dispatchError, setDispatchError] = useState('')

  const requestIdRef = useRef(0)
  const hasLoadedRef = useRef(false)
  const forceRefreshRef = useRef(false)

  // Debounce the location/keyword search so typing does not spam the API.
  useEffect(() => {
    const trimmed = queryInput.trim()
    if (trimmed === query) return undefined
    const timer = setTimeout(() => setQuery(trimmed), 350)
    return () => clearTimeout(timer)
  }, [queryInput, query])

  useEffect(() => {
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    let cancelled = false

    const force = forceRefreshRef.current
    forceRefreshRef.current = false

    if (hasLoadedRef.current) setRefreshing(true)
    else setLoading(true)
    setError(false)

    api
      .get('/alerts/live', {
        params: {
          severity,
          q: query || undefined,
          limit: 100,
          refresh: force || undefined,
        },
      })
      .then((response) => {
        if (cancelled || requestIdRef.current !== requestId) return
        setFeed(response.data && typeof response.data === 'object' ? response.data : null)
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
  }, [severity, query, reloadToken])

  // Saved dispatch previews + circle members (for recipient counts).
  useEffect(() => {
    let cancelled = false
    setHistoryLoading(true)
    setHistoryError(false)
    api
      .get('/alerts/dispatches', { params: { limit: 20 } })
      .then((response) => {
        if (cancelled) return
        setHistory(Array.isArray(response.data) ? response.data : [])
      })
      .catch(() => {
        if (cancelled) return
        setHistoryError(true)
      })
      .finally(() => {
        if (cancelled) return
        setHistoryLoading(false)
      })

    api
      .get('/circle')
      .then((response) => {
        if (cancelled) return
        setCircleMembers(Array.isArray(response.data?.members) ? response.data.members : [])
      })
      .catch(() => {
        if (cancelled) return
        setCircleMembers([])
      })

    return () => {
      cancelled = true
    }
  }, [reloadToken])

  // Force an upstream refresh (throttled server-side) and reload history.
  const handleRefresh = useCallback(() => {
    forceRefreshRef.current = true
    setReloadToken((value) => value + 1)
  }, [])

  // Plain reload used by error retries: uses the server cache when fresh.
  const handleReload = useCallback(() => {
    forceRefreshRef.current = false
    setReloadToken((value) => value + 1)
  }, [])

  const alerts = useMemo(
    () => (feed && Array.isArray(feed.alerts) ? feed.alerts : []),
    [feed],
  )

  const clearFilters = useCallback(() => {
    setSeverity('all')
    setQueryInput('')
    setQuery('')
  }, [])

  const membersWithPhone = useMemo(
    () => circleMembers.filter((member) => Boolean(member.phone)),
    [circleMembers],
  )
  const ownPhone = user?.phone ? String(user.phone) : ''
  const hasOwnPhone = Boolean(ownPhone)
  const canIncludeCircle = membersWithPhone.length > 0

  const togglePanel = (alertRef) => {
    if (openAlertRef === alertRef) {
      setOpenAlertRef(null)
      return
    }
    setOpenAlertRef(alertRef)
    setDispatchError('')
    setForm({
      channel: 'sms',
      includeSelf: hasOwnPhone,
      includeCircle: canIncludeCircle,
    })
  }

  const submitDispatch = async (event, alert) => {
    event.preventDefault()
    if (!form.includeSelf && !form.includeCircle) return
    setDispatching(true)
    setDispatchError('')
    try {
      const { data } = await api.post(`/alerts/live/${encodeURIComponent(alert.ref)}/dispatch`, {
        channel: form.channel,
        include_self: form.includeSelf,
        include_circle: form.includeCircle,
      })
      setHistory((previous) => [data, ...previous].slice(0, 20))
    } catch (err) {
      setDispatchError(extractApiError(err, t('alertsPage.dispatch.error')).message)
    } finally {
      setDispatching(false)
    }
  }

  const showInitialLoading = loading && !hasLoadedOnce
  const hasActiveFilter = severity !== 'all' || Boolean(query)
  const canSubmit = (form.includeSelf || form.includeCircle) && !dispatching
  const sourceKey = feed ? SOURCE_NAME_KEYS[feed.source_label] || SOURCE_NAME_KEYS.unavailable : null
  const isUnavailable = Boolean(feed) && feed.data_source === 'unavailable'
  const fallbackNoteKey = !feed
    ? null
    : feed.data_source === 'unavailable'
      ? 'alertsPage.feed.fallbackUnavailable'
      : feed.cache?.stale
        ? 'alertsPage.feed.fallbackStale'
        : feed.data_source === 'live_open_meteo_rainfall'
          ? 'alertsPage.feed.fallbackOpenMeteo'
          : null

  return (
    <div className="section-shell py-4 sm:py-8 lg:py-9">
      <nav
        aria-label={t('map.breadcrumbLabel')}
        className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-ink-600"
      >
        <Link
          to="/dashboard"
          className="inline-flex min-h-[44px] items-center rounded px-2 font-medium text-ink-600 transition hover:text-brand-700"
        >
          {t('common.dashboard')}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-semibold text-ink-700">{t('alertsPage.title')}</span>
      </nav>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <span className="eyebrow">
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" aria-hidden="true" />
            {t('alertsPage.eyebrow')}
          </span>
          <h1 className="mt-2 font-display text-2xl font-bold leading-tight tracking-tight text-ink-950 sm:mt-3 sm:text-3xl lg:text-4xl">
            {t('alertsPage.title')}
          </h1>
          <p className="mt-1 text-sm leading-snug text-ink-700/90 sm:mt-2 sm:text-base">
            {t('alertsPage.subtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing || showInitialLoading}
          className="btn btn-secondary min-h-[44px] w-full shrink-0 px-4 py-2 text-xs sm:w-auto"
        >
          <RefreshCw size={14} className={refreshing ? 'animate-spin' : undefined} aria-hidden="true" />
          {refreshing ? t('alertsPage.refreshing') : t('alertsPage.refresh')}
        </button>
      </div>

      {/* Compact disclosure: live source + safety + simulated previews */}
      <div role="note" className="mt-3">
        <InfoDisclosureChip
          label={t('alertsPage.noteTitle')}
          details={t('alertsPage.note')}
        />
      </div>

      {/* Live feed source and timestamp */}
      {feed && !error ? (
        <section
          aria-label={t('alertsPage.feed.aria')}
          data-source={feed.data_source}
          className="glass-card mt-4 p-3.5 sm:p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-600">
                <Radio size={13} className="text-brand-700" aria-hidden="true" />
                {t('alertsPage.feed.label')}
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold normal-case tracking-normal ${
                    feed.is_live
                      ? 'border-emerald-600/35 bg-emerald-600/10 text-emerald-800'
                      : 'border-amber-600/35 bg-amber-600/10 text-amber-900'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${feed.is_live ? 'bg-emerald-600' : 'bg-amber-600'}`}
                    aria-hidden="true"
                  />
                  {feed.is_live ? t('alertsPage.feed.liveBadge') : t('alertsPage.feed.unavailableBadge')}
                </span>
                {feed.cache?.stale ? (
                  <span className="inline-flex items-center rounded-full border border-amber-600/35 bg-amber-600/10 px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-amber-900">
                    {t('alertsPage.feed.cachedStale')}
                  </span>
                ) : feed.cache?.hit ? (
                  <span className="inline-flex items-center rounded-full border border-ink-500/30 bg-ink-400/10 px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-ink-700">
                    {t('alertsPage.feed.cached')}
                  </span>
                ) : null}
              </p>
              <p className="mt-1.5 text-sm font-semibold text-ink-950">
                {sourceKey ? t(sourceKey) : feed.source_name}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-600">
                <span className="inline-flex items-center gap-1">
                  <Clock3 size={12} aria-hidden="true" />
                  {t('alertsPage.feed.updatedAt', {
                    time: formatDateTime(feed.fetched_at, language),
                  })}
                </span>
                <span aria-hidden="true">·</span>
                <span>{formatRelative(feed.fetched_at, t)}</span>
              </p>
            </div>
            {feed.source_url ? (
              <a
                href={feed.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="link-accent inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold"
              >
                {t('alertsPage.feed.sourceLink')}
                <ExternalLink size={12} aria-hidden="true" />
              </a>
            ) : null}
          </div>
          {fallbackNoteKey ? (
            <p className="mt-2 flex items-start gap-1.5 rounded-xl border border-amber-600/25 bg-amber-600/[0.06] px-2.5 py-2 text-[11px] leading-relaxed text-amber-900/90">
              <Info size={13} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
              <span>{t(fallbackNoteKey)}</span>
            </p>
          ) : null}
        </section>
      ) : null}

      <PhotoSlider galleryKey="alerts" className="mt-4" />

      {/* Severity + location filters */}
      <div className="glass-card mt-4 p-3.5 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p id="alerts-severity-label" className="text-[11px] font-semibold text-ink-600">
              {t('alertsPage.filtersLabel')}
            </p>
            <div
              role="group"
              aria-labelledby="alerts-severity-label"
              className="mt-2 flex flex-wrap gap-1.5"
            >
              {SEVERITIES.map((key) => {
                const active = severity === key
                const tone = SEVERITY_TONES[key]
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    data-filter={key}
                    onClick={() => setSeverity(key)}
                    className={`neu-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                      active
                        ? key === 'all'
                          ? 'text-brand-800'
                          : tone.badge
                        : 'text-ink-700 hover:text-ink-950'
                    }`}
                  >
                    {tone ? (
                      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
                    ) : (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-brand-700' : 'bg-ink-500'}`}
                        aria-hidden="true"
                      />
                    )}
                    {t(`alertsPage.severities.${key}`)}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="w-full lg:max-w-md">
            <label htmlFor="alerts-location-search" className="field-label">
              {t('alertsPage.search.label')}
            </label>
            <form
              role="search"
              onSubmit={(event) => {
                event.preventDefault()
                setQuery(queryInput.trim())
              }}
              className="mt-1.5 flex gap-2"
            >
              <div className="min-w-0 flex-1">
                <PlaceAutocomplete
                  id="alerts-location-search"
                  value={queryInput}
                  onChange={setQueryInput}
                  onSelect={(place) => {
                    const next = String(place?.name || place?.label || '').trim().slice(0, 80)
                    setQueryInput(next)
                    setQuery(next)
                  }}
                  onClear={() => setQuery('')}
                  getDisplayValue={(place) =>
                    String(place?.name || place?.label || '').trim().slice(0, 80)
                  }
                  clearLabel={t('alertsPage.search.clear')}
                  placeholder={t('alertsPage.search.placeholder')}
                  maxLength={80}
                />
              </div>
              <button
                type="submit"
                className="btn btn-secondary min-h-[44px] shrink-0 px-4 py-2 text-xs"
              >
                <Search size={14} aria-hidden="true" />
                {t('alertsPage.search.submit')}
              </button>
            </form>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-600">
        <p aria-live="polite">
          {!showInitialLoading && !error && feed
            ? t('alertsPage.count', { count: alerts.length })
            : null}
        </p>
        {refreshing ? (
          <span className="inline-flex items-center gap-1.5 text-ink-700">
            <Loader2 size={12} className="animate-spin" aria-hidden="true" />
            {t('alertsPage.refreshing')}
          </span>
        ) : null}
      </div>

      {/* Alert feed */}
      {showInitialLoading ? (
        <div className="mt-3 space-y-3" aria-busy="true" aria-live="polite">
          <p className="flex items-center gap-2 text-xs text-ink-600">
            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            {t('alertsPage.loading')}
          </p>
          {[0, 1, 2].map((item) => (
            <div key={item} className="glass-card h-44 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="mt-3 rounded-2xl border border-rose-600/30 bg-rose-600/10 p-5 text-sm text-rose-900"
        >
          <p className="flex items-center gap-2 font-display text-base font-bold">
            <TriangleAlert size={18} className="shrink-0 text-rose-700" aria-hidden="true" />
            {t('alertsPage.errorTitle')}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-rose-800/85">{t('alertsPage.errorText')}</p>
          <button
            type="button"
            onClick={handleReload}
            className="btn btn-secondary mt-3 min-h-[44px] px-4 py-2 text-xs"
          >
            <RefreshCw size={14} aria-hidden="true" />
            {t('alertsPage.retry')}
          </button>
        </div>
      ) : isUnavailable ? (
        <div className="glass-card mt-3 p-6 text-center sm:p-10" role="status">
          <span className="icon-tile mx-auto border-amber-600/25 bg-amber-600/10 text-amber-700">
            <TriangleAlert size={20} aria-hidden="true" />
          </span>
          <p className="mt-3 font-display text-lg font-bold text-ink-950">
            {t('alertsPage.unavailableTitle')}
          </p>
          <p className="mx-auto mt-1.5 max-w-lg text-xs leading-relaxed text-ink-600">
            {t('alertsPage.unavailableText')}
          </p>
          <button
            type="button"
            onClick={handleReload}
            className="btn btn-secondary mt-4 min-h-[44px] px-4 py-2 text-xs"
          >
            <RefreshCw size={14} aria-hidden="true" />
            {t('alertsPage.retry')}
          </button>
        </div>
      ) : alerts.length === 0 ? (
        <div className="glass-card mt-3 p-6 text-center sm:p-10">
          <span className="icon-tile mx-auto border-indigo-600/25 bg-indigo-600/10 text-indigo-700">
            <BellRing size={20} aria-hidden="true" />
          </span>
          <p className="mt-3 font-display text-lg font-bold text-ink-950">{t('alertsPage.emptyTitle')}</p>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-ink-600">
            {t('alertsPage.emptyText')}
          </p>
          {hasActiveFilter ? (
            <button
              type="button"
              onClick={clearFilters}
              className="btn btn-secondary mt-4 min-h-[44px] px-4 py-2 text-xs"
            >
              <X size={14} aria-hidden="true" />
              {t('alertsPage.clearFilter')}
            </button>
          ) : null}
        </div>
      ) : (
        <div className="mt-3 space-y-3.5" aria-busy={refreshing}>
          {alerts.map((alert) => {
            const tone = SEVERITY_TONES[alert.severity] || SEVERITY_TONES.moderate
            const typeStyle = TYPE_STYLES[alert.alert_type] || FALLBACK_TYPE
            const TypeIcon = typeStyle.icon
            const key = domKey(alert.ref)
            const isOpen = openAlertRef === alert.ref
            const savedForAlert = history.find((item) => item.alert_ref === alert.ref)
            const ChannelIcon = CHANNEL_ICONS[form.channel] || MessageSquareText
            return (
              <article
                key={alert.ref}
                data-alert-ref={alert.ref}
                data-severity={alert.severity}
                data-source={alert.source_label}
                aria-label={t('alertsPage.alertAria')}
                className={`glass-card min-w-0 border-l-4 p-4 sm:p-5 ${tone.border}`}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${tone.badge}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
                    {t(`alertsPage.severities.${alert.severity}`)}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${typeStyle.chip}`}
                  >
                    <TypeIcon size={11} aria-hidden="true" />
                    {t(`alertsPage.types.${alert.alert_type}`)}
                  </span>
                  <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-ink-600">
                    {alert.issued_at ? (
                      <>
                        <Clock3 size={12} aria-hidden="true" />
                        {formatDateTime(alert.issued_at, language)}
                      </>
                    ) : (
                      t('alertsPage.timeUnknown')
                    )}
                  </span>
                </div>

                <h2 className="mt-3 break-words font-display text-base font-bold leading-snug text-ink-950 sm:text-lg">
                  {alert.title}
                </h2>
                <p className="mt-1.5 break-words text-sm leading-relaxed text-ink-700">{alert.message}</p>

                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-600">
                  <span className="inline-flex items-center gap-1">
                    <MapPin size={12} aria-hidden="true" />
                    {alert.area_name}
                  </span>
                  {alert.alert_source ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-ink-700">
                        {t('alertsPage.issuedBy', { source: alert.alert_source })}
                      </span>
                    </>
                  ) : null}
                  {alert.expires_at ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{t('alertsPage.validUntil', { time: formatDateTime(alert.expires_at, language) })}</span>
                    </>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={() => togglePanel(alert.ref)}
                  aria-expanded={isOpen}
                  aria-controls={`alert-dispatch-${key}`}
                  data-action="toggle-dispatch"
                  className="btn btn-secondary mt-4 min-h-[44px] w-full px-4 py-2 text-xs sm:w-auto"
                >
                  <Send size={14} aria-hidden="true" />
                  {isOpen ? t('alertsPage.dispatch.toggleClose') : t('alertsPage.dispatch.toggleOpen')}
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>

                {isOpen ? (
                  <div id={`alert-dispatch-${key}`} className="mt-3">
                    <form
                      onSubmit={(event) => submitDispatch(event, alert)}
                      className="rounded-2xl border border-ink-950/10 bg-white/75 p-3.5 sm:p-4"
                      noValidate
                    >
                      <p className="font-display text-sm font-bold text-ink-950">
                        {t('alertsPage.dispatch.title')}
                      </p>

                      <p id={`channel-label-${key}`} className="mt-3 text-[11px] font-semibold text-ink-600">
                        {t('alertsPage.dispatch.channelLabel')}
                      </p>
                      <div
                        role="group"
                        aria-labelledby={`channel-label-${key}`}
                        className="mt-1.5 flex flex-col gap-2 min-[380px]:flex-row"
                      >
                        {CHANNELS.map((channel) => {
                          const Icon = CHANNEL_ICONS[channel]
                          const active = form.channel === channel
                          return (
                            <button
                              key={channel}
                              type="button"
                              data-channel={channel}
                              aria-pressed={active}
                              onClick={() => setForm((prev) => ({ ...prev, channel }))}
                              className={`neu-pill inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                                active
                                  ? 'text-indigo-900'
                                  : 'text-ink-700 hover:text-ink-950'
                              }`}
                            >
                              <Icon size={15} aria-hidden="true" />
                              {t(`alertsPage.dispatch.channels.${channel}`)}
                            </button>
                          )
                        })}
                      </div>

                      <div className="mt-2 space-y-1">
                        <label
                          htmlFor={`dispatch-self-${key}`}
                          className={`flex min-h-[44px] items-center gap-2.5 rounded-xl px-1 text-xs ${
                            hasOwnPhone ? 'cursor-pointer text-ink-900' : 'text-ink-600'
                          }`}
                        >
                          <input
                            id={`dispatch-self-${key}`}
                            type="checkbox"
                            checked={hasOwnPhone && form.includeSelf}
                            disabled={!hasOwnPhone}
                            onChange={(event) =>
                              setForm((prev) => ({ ...prev, includeSelf: event.target.checked }))
                            }
                            className="h-5 w-5 shrink-0 accent-brand-600 disabled:opacity-40"
                          />
                          <span className="min-w-0">
                            {t('alertsPage.dispatch.includeSelf')}{' '}
                            <span className="text-ink-600">
                              {hasOwnPhone ? `(${maskPhone(ownPhone)})` : `— ${t('alertsPage.dispatch.noOwnPhone')}`}
                            </span>
                          </span>
                        </label>
                        <label
                          htmlFor={`dispatch-circle-${key}`}
                          className={`flex min-h-[44px] items-center gap-2.5 rounded-xl px-1 text-xs ${
                            canIncludeCircle ? 'cursor-pointer text-ink-900' : 'text-ink-600'
                          }`}
                        >
                          <input
                            id={`dispatch-circle-${key}`}
                            type="checkbox"
                            checked={canIncludeCircle && form.includeCircle}
                            disabled={!canIncludeCircle}
                            onChange={(event) =>
                              setForm((prev) => ({ ...prev, includeCircle: event.target.checked }))
                            }
                            className="h-5 w-5 shrink-0 accent-brand-600 disabled:opacity-40"
                          />
                          <span className="min-w-0">
                            {canIncludeCircle
                              ? t('alertsPage.dispatch.includeCircle', { count: membersWithPhone.length })
                              : `— ${t('alertsPage.dispatch.noCirclePhones')}`}
                          </span>
                        </label>
                      </div>

                      {!hasOwnPhone && !canIncludeCircle ? (
                        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-ink-950/10 bg-white/75 px-3 py-2 text-[11px] leading-relaxed text-ink-600">
                          <span className="min-w-0">{t('alertsPage.dispatch.noRecipients')}</span>
                          <Link to="/family" className="link-accent inline-flex min-h-[44px] items-center text-xs">
                            {t('alertsPage.dispatch.manageCircle')}
                          </Link>
                        </p>
                      ) : null}

                      {dispatchError ? (
                        <p role="alert" className="field-error">
                          <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                          {dispatchError}
                        </p>
                      ) : null}

                      <div className="mt-3 flex justify-end">
                        <button
                          type="submit"
                          disabled={!canSubmit}
                          className="btn btn-primary min-h-[44px] w-full shrink-0 px-4 py-2 text-xs sm:w-auto"
                        >
                          {dispatching ? (
                            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                          ) : (
                            <ChannelIcon size={14} aria-hidden="true" />
                          )}
                          {dispatching ? t('alertsPage.dispatch.saving') : t('alertsPage.dispatch.submit')}
                        </button>
                      </div>
                    </form>

                    {savedForAlert ? (
                      <div
                        role="status"
                        aria-label={t('alertsPage.dispatch.savedAria')}
                        className="mt-3 rounded-2xl border border-emerald-600/30 bg-emerald-600/[0.07] p-3.5 sm:p-4"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <CheckCircle2 size={16} className="shrink-0 text-emerald-700" aria-hidden="true" />
                          <p className="font-display text-sm font-bold text-emerald-900">
                            {t('alertsPage.dispatch.savedTitle')}
                          </p>
                          <span className="ml-auto rounded-full border border-emerald-600/35 bg-emerald-600/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                            {t('alertsPage.dispatch.savedStatus')}
                          </span>
                        </div>
                        <p className="mt-2 text-[11px] text-ink-700">
                          <span className="font-semibold text-ink-900">
                            {t('alertsPage.dispatch.recipientsLabel')}:
                          </span>{' '}
                          {savedForAlert.recipients.map((recipient, index) => (
                            <span key={`${savedForAlert.id}-${index}`}>
                              {index > 0 ? ' · ' : ''}
                              {recipient.name}
                              {recipient.is_self ? ` (${t('alertsPage.dispatch.you')})` : ''} — {recipient.masked_phone}
                            </span>
                          ))}
                        </p>
                        <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.14em] text-ink-600">
                          {t('alertsPage.dispatch.previewLabel')}
                        </p>
                        <p className="mt-1 whitespace-pre-wrap break-words rounded-xl border border-ink-950/10 bg-white/80 p-3 text-xs leading-relaxed text-ink-900">
                          {savedForAlert.preview_text}
                        </p>
                        <p className="mt-2 text-[11px] text-ink-600">
                          {t('alertsPage.dispatch.savedAt')}: {formatDateTime(savedForAlert.created_at, language)} ·{' '}
                          {formatRelative(savedForAlert.created_at, t)}
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </article>
            )
          })}
        </div>
      )}

      {/* Saved dispatch history */}
      <section className="mt-10" aria-labelledby="dispatch-history-title">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <h2
              id="dispatch-history-title"
              className="font-display text-xl font-bold tracking-tight text-ink-950 sm:text-2xl"
            >
              {t('alertsPage.history.title')}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-ink-600">{t('alertsPage.history.subtitle')}</p>
          </div>
          {!historyLoading && !historyError ? (
            <p className="text-[11px] text-ink-600" aria-live="polite">
              {t('alertsPage.history.count', { count: history.length })}
            </p>
          ) : null}
        </div>

        {historyLoading ? (
          <div className="mt-4 space-y-3" aria-busy="true">
            <p className="flex items-center gap-2 text-xs text-ink-600">
              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              {t('alertsPage.history.loading')}
            </p>
            <div className="glass-card h-32 animate-pulse" />
          </div>
        ) : historyError ? (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-rose-600/30 bg-rose-600/10 p-5 text-sm text-rose-900"
          >
            <p className="flex items-center gap-2 font-display text-base font-bold">
              <TriangleAlert size={18} className="shrink-0 text-rose-700" aria-hidden="true" />
              {t('alertsPage.history.errorTitle')}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-rose-800/85">{t('alertsPage.history.errorText')}</p>
            <button
              type="button"
              onClick={handleReload}
              className="btn btn-secondary mt-3 min-h-[44px] px-4 py-2 text-xs"
            >
              <RefreshCw size={14} aria-hidden="true" />
              {t('alertsPage.history.retry')}
            </button>
          </div>
        ) : history.length === 0 ? (
          <div className="glass-card mt-4 p-6 text-center sm:p-8">
            <span className="icon-tile mx-auto border-indigo-600/25 bg-indigo-600/10 text-indigo-700">
              <Send size={18} aria-hidden="true" />
            </span>
            <p className="mt-3 font-display text-base font-bold text-ink-950">
              {t('alertsPage.history.emptyTitle')}
            </p>
            <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-ink-600">
              {t('alertsPage.history.emptyText')}
            </p>
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {history.map((item) => {
              const ChannelIcon = CHANNEL_ICONS[item.channel] || MessageSquareText
              return (
                <li key={item.id}>
                  <article
                    data-dispatch-id={item.id}
                    data-channel={item.channel}
                    data-alert-ref={item.alert_ref}
                    className="glass-card min-w-0 p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-600/35 bg-indigo-600/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-indigo-800">
                        <ChannelIcon size={12} aria-hidden="true" />
                        {t(`alertsPage.dispatch.channels.${item.channel}`)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/35 bg-emerald-600/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                        {t('alertsPage.dispatch.savedStatus')}
                      </span>
                      <span className="ml-auto text-[11px] text-ink-600">
                        {formatDateTime(item.created_at, language)} · {formatRelative(item.created_at, t)}
                      </span>
                    </div>
                    <p className="mt-2.5 break-words text-sm font-semibold leading-snug text-ink-950">
                      {t('alertsPage.history.forAlert', { title: item.alert_title })}
                    </p>
                    {item.alert_source ? (
                      <p className="mt-1 text-[11px] text-ink-600">
                        {t('alertsPage.issuedBy', { source: item.alert_source })}
                      </p>
                    ) : null}
                    <p className="mt-1.5 break-words text-[11px] leading-relaxed text-ink-600">
                      {item.recipients
                        .map(
                          (recipient) =>
                            `${recipient.name}${recipient.is_self ? ` (${t('alertsPage.dispatch.you')})` : ''} — ${recipient.masked_phone}`,
                        )
                        .join(' · ')}
                    </p>
                    <p className="mt-2 whitespace-pre-wrap break-words rounded-xl border border-ink-950/10 bg-white/80 p-3 text-xs leading-relaxed text-ink-900">
                      {item.preview_text}
                    </p>
                  </article>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <div className="mt-6 flex flex-col gap-2 min-[420px]:flex-row">
        <Link to="/family" className="btn btn-secondary w-full px-4 text-sm min-[420px]:w-auto">
          {t('nav.family')}
        </Link>
        <Link
          to="/dashboard"
          className="btn btn-ghost w-full border border-ink-950/10 px-4 text-sm min-[420px]:w-auto"
        >
          {t('alertsPage.footerBack')}
        </Link>
      </div>
    </div>
  )
}
