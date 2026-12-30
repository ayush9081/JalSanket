import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock,
  CloudRain,
  Droplets,
  FlaskConical,
  Globe2,
  Info,
  LogOut,
  Mail,
  Map as MapIcon,
  Phone,
  Radio,
  RefreshCw,
  ShieldCheck,
  Siren,
  Sparkles,
  Thermometer,
  TriangleAlert,
  UserRound,
  Users,
  Waves,
  Wind,
} from 'lucide-react'
import RainfallChart from '../components/dashboard/RainfallChart'
import LocationBar from '../components/location/LocationBar'
import MapView from '../components/map/MapView'
import {
  buildReportPopupHtml,
  buildShelterPopupHtml,
  buildUserPopupHtml,
} from '../components/map/mapUtils'
import ActiveAlertsPanel from '../components/alerts/ActiveAlertsPanel'
import DataSourceBadges from '../components/weather/DataSourceBadges'
import LiveDataBadge from '../components/weather/LiveDataBadge'
import { locationDisplayLabel } from '../config/locations'
import { RISK_TONES, SEVERITY_COLORS, SHELTER_MARKER_COLORS } from '../config/mapStyles'
import { MODULES, MODULE_TONES } from '../config/modules'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useLocation } from '../context/LocationContext'
import useAlerts from '../hooks/useAlerts'
import useLiveWeather from '../hooks/useLiveWeather'
import useWeatherOverview from '../hooks/useWeatherOverview'
import { formatDistance, formatRelative, formatTime, metric } from '../utils/format'

function getGreetingKey() {
  const hour = new Date().getHours()
  if (hour < 12) return 'morning'
  if (hour < 17) return 'afternoon'
  return 'evening'
}

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'JS'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function formatDate(value, language) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  try {
    return new Intl.DateTimeFormat(language === 'hi' ? 'hi-IN' : 'en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(date)
  } catch {
    return date.toLocaleDateString()
  }
}

function MetricCard({ icon: Icon, tile, label, value, unit, sub, children }) {
  return (
    <article className="glass-card flex h-full flex-col p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[10px] font-bold uppercase leading-snug tracking-[0.16em] text-ink-600">
          {label}
        </p>
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${tile}`}>
          <Icon size={17} aria-hidden="true" />
        </span>
      </div>
      <p className="mt-2.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 font-display text-2xl font-bold leading-none tracking-tight text-ink-950 sm:text-[1.7rem]">
        <span>{value}</span>
        {unit ? <span className="text-sm font-semibold text-ink-700">{unit}</span> : null}
      </p>
      {children}
      {sub ? <p className="mt-2 text-[11px] leading-relaxed text-ink-600">{sub}</p> : null}
    </article>
  )
}

function LiveStat({ icon: Icon, iconClass = 'text-ink-600', label, value, unit, sub }) {
  return (
    <div className="min-w-0 rounded-xl border border-ink-950/[0.08] bg-white/70 px-3 py-2.5">
      <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase leading-snug tracking-[0.12em] text-ink-600">
        {Icon ? <Icon size={12} className={`shrink-0 ${iconClass}`} aria-hidden="true" /> : null}
        <span className="min-w-0">{label}</span>
      </p>
      <p className="mt-1.5 flex flex-wrap items-baseline gap-x-1 font-display text-lg font-bold leading-none text-ink-950">
        <span>{value}</span>
        {unit ? <span className="text-xs font-semibold text-ink-700">{unit}</span> : null}
      </p>
      {sub ? <p className="mt-1 text-[11px] leading-snug text-ink-600">{sub}</p> : null}
    </div>
  )
}

function OverviewSkeleton({ label }) {
  return (
    <div className="mt-5 space-y-4" aria-busy="true" aria-live="polite">
      <span className="sr-only">{label}</span>
      <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="glass-card animate-pulse p-5">
            <div className="h-3 w-24 rounded bg-ink-950/[0.06]" />
            <div className="mt-4 h-7 w-20 rounded bg-ink-950/[0.06]" />
            <div className="mt-3 h-3 w-28 rounded bg-white/85" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <div className="glass-card animate-pulse p-5 sm:p-6">
          <div className="h-4 w-40 rounded bg-ink-950/[0.06]" />
          <div className="mt-4 h-[250px] rounded-2xl bg-white/80" />
        </div>
        <div className="glass-card animate-pulse p-5 sm:p-6">
          <div className="h-4 w-44 rounded bg-ink-950/[0.06]" />
          <div className="mt-4 h-3 w-full rounded bg-white/85" />
          <div className="mt-2 h-3 w-11/12 rounded bg-white/85" />
          <div className="mt-2 h-3 w-4/5 rounded bg-white/85" />
          <div className="mt-6 h-3 w-36 rounded bg-ink-950/[0.06]" />
          <div className="mt-3 h-3 w-full rounded bg-white/85" />
          <div className="mt-2 h-3 w-10/12 rounded bg-white/85" />
        </div>
      </div>
    </div>
  )
}

export default function DashboardPage() {
  const { user, isAdmin } = useAuth()
  const { t, language } = useLanguage()
  const { activeLocation } = useLocation()
  const navigate = useNavigate()
  const { overview, loading, refreshing, error, refresh } = useWeatherOverview()
  const {
    live,
    loading: liveLoading,
    refreshing: liveRefreshing,
    error: liveError,
    refresh: refreshLive,
  } = useLiveWeather()
  // Feature 2: live rainfall alert engine for the selected location.
  const alertState = useAlerts()

  const weather = overview?.weather
  const risk = overview?.risk_indicator
  const analysis = overview?.ai_analysis
  const liveCurrent = live?.current || null
  const liveRainfall = live?.rainfall || null
  // Prefer the dedicated /weather/live payload for live weather numbers and
  // fall back to the overview weather snapshot when it has not arrived yet.
  const current = liveCurrent || weather?.current
  const rainfall = liveRainfall || weather?.rainfall
  const liveIsLive = live?.is_live === true
  const riskKey = risk?.level_key || 'low'
  const riskTone = RISK_TONES[riskKey] || RISK_TONES.low
  const isLive = weather?.data_source === 'live_open_meteo'
  const aiGenerated = analysis?.source_label === 'ai_generated'
  const locationLabel = locationDisplayLabel(activeLocation, t)
  const liveAreaLabel = live?.location?.is_default
    ? t('weather.liveData.defaultArea')
    : locationLabel || t('weather.liveData.defaultArea')

  // Hooks must run before any early return.
  const previewMarkers = useMemo(() => {
    if (!overview) return []
    const items = []
    const lat = overview.location.lat
    const lng = overview.location.lng
    items.push({
      key: 'user',
      kind: 'user',
      id: 'me',
      lat,
      lng,
      color: SHELTER_MARKER_COLORS.user,
      size: 34,
      pulse: true,
      title: locationLabel,
      popup: buildUserPopupHtml({ t, language, locationLabel, risk, weather }),
    })
    ;(overview.nearby_shelters || []).forEach((shelter) => {
      items.push({
        key: `shelter-${shelter.id}`,
        kind: 'shelter',
        id: shelter.id,
        lat: shelter.lat,
        lng: shelter.lng,
        color: shelter.is_operational
          ? SHELTER_MARKER_COLORS.open
          : SHELTER_MARKER_COLORS.closed,
        size: 30,
        title: shelter.name,
        popup: buildShelterPopupHtml(shelter, t),
      })
    })
    ;(overview.recent_reports || []).forEach((report) => {
      items.push({
        key: `report-${report.id}`,
        kind: 'report',
        id: report.id,
        lat: report.lat,
        lng: report.lng,
        color: SEVERITY_COLORS[report.severity] || SEVERITY_COLORS.moderate,
        size: 28,
        title: report.title,
        popup: buildReportPopupHtml(report, t, language),
      })
    })
    return items
  }, [overview, t, language, locationLabel, risk, weather])

  if (!user) return null

  const firstName = user.name.trim().split(/\s+/)[0] || user.name
  const initials = getInitials(user.name)
  const isAdminUser = isAdmin || user.role === 'admin'
  const memberSince = formatDate(user.created_at, language)

  const handleLogout = () => {
    // LogoutPage clears the session once no protected guard is mounted.
    navigate('/logout', { replace: true })
  }

  // One refresh action updates the overview, the live feed and alert checks.
  const handleRefresh = () => {
    refresh()
    refreshLive()
    alertState.refresh()
  }

  const hasData = Boolean(overview) && !error
  const showSkeleton = loading && !overview && !error

  const tempValue =
    current?.temperature_c !== null && current?.temperature_c !== undefined
      ? `${Math.round(Number(current.temperature_c))}°C`
      : '—'
  const feelsLike =
    current?.apparent_temperature_c !== null && current?.apparent_temperature_c !== undefined
      ? t('weather.feelsLike', { temp: Math.round(Number(current.apparent_temperature_c)) })
      : null
  const humidity =
    current?.humidity_pct !== null && current?.humidity_pct !== undefined
      ? t('weather.humidity', { value: Math.round(Number(current.humidity_pct)) })
      : null
  const last24 = metric(rainfall?.last_24h_mm, 1)
  const next24 = metric(rainfall?.next_24h_mm, 1)
  const tempSub = [feelsLike, humidity].filter(Boolean).join(' · ')
  const reportsSummary = overview?.reports_summary

  // Dedicated live-weather values (GET /api/weather/live)
  const liveTemp =
    liveCurrent?.temperature_c !== null && liveCurrent?.temperature_c !== undefined
      ? `${Math.round(Number(liveCurrent.temperature_c))}°C`
      : '—'
  const liveFeelsLike =
    liveCurrent?.apparent_temperature_c !== null &&
    liveCurrent?.apparent_temperature_c !== undefined
      ? t('weather.feelsLike', {
          temp: Math.round(Number(liveCurrent.apparent_temperature_c)),
        })
      : null
  const liveLast24 = metric(liveRainfall?.last_24h_mm, 1)
  const liveNext24 = metric(liveRainfall?.next_24h_mm, 1)
  const liveMaxChance =
    liveRainfall?.max_probability_next_24h_pct !== null &&
    liveRainfall?.max_probability_next_24h_pct !== undefined
      ? `${Math.round(Number(liveRainfall.max_probability_next_24h_pct))}%`
      : '—'
  const liveHumidity =
    liveCurrent?.humidity_pct !== null && liveCurrent?.humidity_pct !== undefined
      ? `${Math.round(Number(liveCurrent.humidity_pct))}%`
      : '—'
  const liveWind =
    liveCurrent?.wind_speed_kmh !== null && liveCurrent?.wind_speed_kmh !== undefined
      ? metric(liveCurrent.wind_speed_kmh, 1)
      : null
  const liveCondition = liveCurrent?.condition_key
    ? t(`weather.condition.${liveCurrent.condition_key}`)
    : null
  const liveTimezone =
    live?.timezone_abbreviation || live?.location?.timezone || weather?.timezone_abbreviation || null
  const liveAttributionUrl = live?.attribution?.url || 'https://open-meteo.com/'

  return (
    <div className="section-shell py-8 sm:py-10 lg:py-12">
      {/* Welcome banner */}
      <section className="glass-panel relative overflow-hidden p-5 sm:p-8 lg:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full bg-brand-600/10 blur-[90px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full border border-brand-600/10"
        />

        <div className="relative grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          <div className="min-w-0">
            <span className="eyebrow">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
              {t('dashboard.eyebrow')}
            </span>
            <p className="mt-5 text-sm font-semibold text-brand-700">
              {t(`dashboard.greeting.${getGreetingKey()}`)}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold leading-tight tracking-tight text-ink-950 sm:text-3xl lg:text-4xl">
              {t('dashboard.welcomeBack', { name: firstName })}
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-700/90 sm:text-base">
              {t('dashboard.intro')}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${
                  isAdminUser
                    ? 'border-amber-600/25 bg-amber-600/10 text-amber-800'
                    : 'border-brand-600/25 bg-brand-600/10 text-brand-700'
                }`}
              >
                {isAdminUser ? (
                  <ShieldCheck size={12} aria-hidden="true" />
                ) : (
                  <UserRound size={12} aria-hidden="true" />
                )}
                {t('dashboard.roleLabel')}: {isAdminUser ? t('common.admin') : t('common.user')}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/25 bg-emerald-600/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                <CheckCircle2 size={12} aria-hidden="true" />
                {t('common.active')}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-ink-950/15 bg-[rgba(251,250,247,0.92)] px-2.5 py-1 text-[11px] font-medium text-ink-800">
                <CalendarDays size={12} className="text-ink-600" aria-hidden="true" />
                {t('dashboard.memberSince', { date: memberSince })}
              </span>
            </div>
          </div>

          {/* Account snapshot */}
          <div className="glass-card p-4 sm:p-5">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink-600">
              {t('dashboard.snapshotTitle')}
            </p>
            <div className="mt-3 flex items-center gap-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-700 to-brand-500 font-display text-sm font-extrabold text-white shadow-[0_12px_26px_-14px_rgba(15,76,58,0.8)]">
                {initials}
              </span>
              <div className="min-w-0">
                <p className="truncate font-display text-base font-bold text-ink-950">{user.name}</p>
                <p className="truncate text-xs text-ink-600">{user.email}</p>
              </div>
            </div>

            <dl className="mt-4 space-y-2">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-ink-950/[0.08] bg-white/70 px-3 py-2.5">
                <dt className="flex items-center gap-2 text-xs text-ink-600">
                  <Mail size={14} aria-hidden="true" />
                  {t('dashboard.emailLabel')}
                </dt>
                <dd
                  className="max-w-[180px] truncate text-xs font-semibold text-ink-900"
                  title={user.email}
                >
                  {user.email}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-ink-950/[0.08] bg-white/70 px-3 py-2.5">
                <dt className="flex items-center gap-2 text-xs text-ink-600">
                  <Phone size={14} aria-hidden="true" />
                  {t('dashboard.phoneLabel')}
                </dt>
                <dd className="text-xs font-semibold text-ink-900">
                  {user.phone || t('dashboard.phoneMissing')}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-ink-950/[0.08] bg-white/70 px-3 py-2.5">
                <dt className="flex items-center gap-2 text-xs text-ink-600">
                  <ShieldCheck size={14} aria-hidden="true" />
                  {t('dashboard.roleLabel')}
                </dt>
                <dd
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                    isAdminUser
                      ? 'border-amber-600/25 bg-amber-600/10 text-amber-800'
                      : 'border-brand-600/25 bg-brand-600/10 text-brand-700'
                  }`}
                >
                  {isAdminUser ? t('common.admin') : t('common.user')}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-ink-950/[0.08] bg-white/70 px-3 py-2.5">
                <dt className="flex items-center gap-2 text-xs text-ink-600">
                  <Globe2 size={14} aria-hidden="true" />
                  {t('dashboard.languageLabel')}
                </dt>
                <dd className="text-xs font-semibold text-ink-900">
                  {language === 'hi' ? t('common.hindi') : t('common.english')}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Admin shortcut */}
      {isAdminUser ? (
        <Link
          to="/admin"
          className="mt-5 flex flex-col gap-4 rounded-2xl border border-amber-600/25 bg-amber-600/[0.06] p-4 transition duration-200 hover:border-amber-500/45 hover:bg-amber-600/10 sm:flex-row sm:items-center sm:justify-between sm:p-5"
        >
          <div className="flex items-start gap-3.5">
            <span className="icon-tile border-amber-600/25 bg-amber-600/10 text-amber-700">
              <ShieldCheck size={20} aria-hidden="true" />
            </span>
            <div>
              <p className="font-display text-sm font-bold text-amber-900 sm:text-base">
                {t('dashboard.adminCtaTitle')}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-amber-800/70">
                {t('dashboard.adminCtaText')}
              </p>
            </div>
          </div>
          <span className="btn btn-secondary shrink-0 border-amber-600/25 bg-amber-600/10 px-4 text-sm text-amber-800 hover:border-amber-500/50 hover:bg-amber-600/15">
            {t('dashboard.adminCtaButton')}
            <ArrowRight size={16} aria-hidden="true" />
          </span>
        </Link>
      ) : null}

      {/* Feature 2: live rainfall alerts + manual Test Alert */}
      <ActiveAlertsPanel state={alertState} />

      {/* Location + data sources */}
      <section
        id="weather-overview"
        aria-label={t('dashboard.weatherSection')}
        className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-stretch"
      >
        <LocationBar />
        <div className="glass-card flex h-full flex-col p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink-600">
                {t('dashboard.sourceTitle')}
              </p>
              <p className="mt-1 font-display text-base font-bold text-ink-950 sm:text-lg">
                {hasData ? locationLabel : t('weather.noData')}
              </p>
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing || loading}
              className="btn btn-secondary min-h-[44px] shrink-0 px-3 py-2 text-xs"
            >
              <RefreshCw
                size={14}
                className={refreshing ? 'animate-spin' : undefined}
                aria-hidden="true"
              />
              {refreshing ? t('weather.refreshing') : t('weather.refresh')}
            </button>
          </div>

          <DataSourceBadges weather={weather} analysis={analysis} className="mt-3" />

          <p
            className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed ${
              weather && !isLive
                ? 'border-amber-600/30 bg-amber-600/10 text-amber-800'
                : 'border-ink-950/10 bg-white/70 text-ink-700'
            }`}
          >
            <Info size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              {!weather
                ? t('weather.noData')
                : isLive
                  ? t('weather.source.liveNote')
                  : t('weather.source.fallbackNote')}
            </span>
          </p>

          <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-3 text-[11px] text-ink-600">
            <span>
              {overview?.generated_at
                ? t('weather.updatedAt', { time: formatTime(overview.generated_at, language) })
                : '—'}
            </span>
            {weather?.timezone_abbreviation || weather?.timezone ? (
              <span>{weather.timezone_abbreviation || weather.timezone}</span>
            ) : null}
          </div>
        </div>
      </section>

      {/* Live weather & rainfall (Open-Meteo via GET /api/weather/live) */}
      <section
        id="live-weather"
        aria-labelledby="live-weather-title"
        aria-busy={liveLoading && !live ? 'true' : undefined}
        className="glass-card mt-5 p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="eyebrow">
              <Radio size={12} aria-hidden="true" />
              {t('weather.liveData.eyebrow')}
            </span>
            <h2
              id="live-weather-title"
              className="mt-3 font-display text-xl font-bold tracking-tight text-ink-950"
            >
              {t('weather.liveData.title')}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-ink-600">
              {t('weather.liveData.subtitle', { area: liveAreaLabel })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <LiveDataBadge isLive={liveIsLive} loading={liveLoading && !live} />
            <button
              type="button"
              onClick={refreshLive}
              disabled={liveRefreshing || liveLoading}
              className="btn btn-secondary min-h-[44px] shrink-0 px-3 py-2 text-xs"
            >
              <RefreshCw
                size={14}
                className={liveRefreshing ? 'animate-spin' : undefined}
                aria-hidden="true"
              />
              {liveRefreshing ? t('weather.liveData.reloading') : t('weather.liveData.reload')}
            </button>
          </div>
        </div>

        {live ? (
          <>
            <div className="mt-4 grid grid-cols-2 gap-2.5 min-[420px]:grid-cols-3 xl:grid-cols-6">
              <LiveStat
                icon={Thermometer}
                iconClass="text-brand-700"
                label={t('weather.liveData.temperature')}
                value={liveTemp}
                sub={liveFeelsLike}
              />
              <LiveStat
                icon={CloudRain}
                iconClass="text-blue-700"
                label={t('weather.liveData.rainLast24')}
                value={liveLast24 ?? '—'}
                unit={liveLast24 !== null ? t('weather.mmUnit') : null}
              />
              <LiveStat
                icon={CloudRain}
                iconClass="text-blue-700"
                label={t('weather.liveData.rainNext24')}
                value={liveNext24 ?? '—'}
                unit={liveNext24 !== null ? t('weather.mmUnit') : null}
              />
              <LiveStat
                icon={Droplets}
                iconClass="text-sky-700"
                label={t('weather.liveData.maxChance')}
                value={liveMaxChance}
              />
              <LiveStat
                icon={Droplets}
                iconClass="text-sky-700"
                label={t('weather.liveData.humidity')}
                value={liveHumidity}
              />
              <LiveStat
                icon={Wind}
                iconClass="text-ink-600"
                label={t('weather.liveData.wind')}
                value={liveWind ?? '—'}
                unit={liveWind !== null ? t('weather.liveData.windUnit') : null}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[11px] text-ink-600">
              <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <Clock size={12} className="shrink-0" aria-hidden="true" />
                <span>
                  {t('weather.liveData.updatedAt', {
                    time: formatTime(live.fetched_at, language),
                  })}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {live.cache?.hit
                    ? t('weather.liveData.cachedNote')
                    : t('weather.liveData.freshNote')}
                </span>
              </span>
              {liveCondition || liveTimezone ? (
                <span>{[liveCondition, liveTimezone].filter(Boolean).join(' · ')}</span>
              ) : null}
            </div>

            <p
              className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed ${
                liveIsLive
                  ? 'border-ink-950/10 bg-white/70 text-ink-700'
                  : 'border-amber-600/30 bg-amber-600/10 text-amber-800'
              }`}
            >
              <Info size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                {liveIsLive
                  ? t('weather.liveData.liveNote')
                  : `${t('weather.liveData.fallbackNote')}${
                      live.fallback_reason ? ` (${live.fallback_reason})` : ''
                    }`}
              </span>
            </p>
          </>
        ) : liveLoading ? (
          <div
            className="mt-4 grid grid-cols-2 gap-2.5 min-[420px]:grid-cols-3 xl:grid-cols-6"
            aria-live="polite"
          >
            {[0, 1, 2, 3, 4, 5].map((item) => (
              <div
                key={item}
                className="animate-pulse rounded-xl border border-ink-950/[0.06] bg-white/70 px-3 py-2.5"
              >
                <div className="h-2.5 w-16 rounded bg-ink-950/[0.06]" />
                <div className="mt-2.5 h-5 w-12 rounded bg-ink-950/[0.06]" />
              </div>
            ))}
            <span className="sr-only">{t('weather.liveData.loading')}</span>
          </div>
        ) : liveError ? (
          <p className="mt-4 flex items-start gap-2 rounded-xl border border-amber-600/30 bg-amber-600/10 px-3 py-2.5 text-xs leading-relaxed text-amber-800">
            <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{t('weather.liveData.errorText')}</span>
          </p>
        ) : null}

        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <p className="flex flex-1 items-start gap-2 rounded-xl border border-amber-600/25 bg-amber-600/[0.06] px-3 py-2.5 text-[11px] leading-relaxed text-amber-900">
            <Waves size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              <span className="font-semibold">
                {t('weather.liveData.riverGaugeLabel')}: {t('weather.liveData.riverGaugeValue')}.
              </span>{' '}
              {t('weather.liveData.riverGaugeNote')}
            </span>
          </p>
          <a
            href={liveAttributionUrl}
            target="_blank"
            rel="noreferrer noopener"
            title={t('weather.liveData.attributionAria')}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 self-start px-1 text-[11px] font-medium text-ink-600 underline decoration-ink-950/20 underline-offset-2 transition hover:text-brand-700"
          >
            <Globe2 size={12} aria-hidden="true" />
            {t('weather.liveData.attribution')}
          </a>
        </div>
      </section>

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
            {t('weather.errorTitle')}
          </h2>
          <p className="mx-auto mt-1.5 max-w-xl text-sm leading-relaxed text-ink-700">
            {t('weather.errorText')}
          </p>
          <button type="button" onClick={handleRefresh} className="btn btn-primary mt-4 px-4">
            <RefreshCw size={16} aria-hidden="true" />
            {t('weather.retry')}
          </button>
        </div>
      ) : null}

      {showSkeleton ? <OverviewSkeleton label={t('weather.loadingOverview')} /> : null}

      {hasData ? (
        <>
          {/* Metric cards */}
          <div className="mt-5 grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              icon={Thermometer}
              tile="border-brand-600/25 bg-brand-600/10 text-brand-700"
              label={t('dashboard.metrics.temperature')}
              value={tempValue}
              sub={
                tempSub ||
                (current?.condition_key
                  ? t(`weather.condition.${current.condition_key}`)
                  : t('dashboard.metrics.noData'))
              }
            >
              {live ? <LiveDataBadge isLive={liveIsLive} className="mt-2 w-fit" /> : null}
            </MetricCard>
            <MetricCard
              icon={CloudRain}
              tile="border-blue-600/25 bg-blue-600/10 text-blue-700"
              label={t('dashboard.metrics.rainLast24')}
              value={last24 ?? '—'}
              unit={last24 !== null ? t('weather.mmUnit') : null}
              sub={
                next24 !== null
                  ? t('dashboard.metrics.rainNextSub', {
                      value: t('weather.mm', { value: next24 }),
                    })
                  : t('dashboard.metrics.noData')
              }
            >
              {live ? <LiveDataBadge isLive={liveIsLive} className="mt-2 w-fit" /> : null}
            </MetricCard>
            <MetricCard
              icon={TriangleAlert}
              tile={riskTone.tile}
              label={t('dashboard.metrics.risk')}
              value={risk ? t(`risk.level.${riskKey}`) : '—'}
              sub={
                risk
                  ? t('risk.score', { score: risk.score, max: risk.max_score })
                  : t('dashboard.metrics.noData')
              }
            >
              {risk ? (
                <span
                  className={`mt-2 inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${riskTone.badge}`}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: riskTone.hex }}
                    aria-hidden="true"
                  />
                  {t('risk.badgePrototype')}
                </span>
              ) : null}
            </MetricCard>
            <MetricCard
              icon={Users}
              tile="border-indigo-600/25 bg-indigo-600/10 text-indigo-700"
              label={t('dashboard.metrics.activeReports')}
              value={reportsSummary ? String(reportsSummary.active) : '—'}
              sub={
                reportsSummary
                  ? t('dashboard.metrics.activeReportsSub', {
                      verified: reportsSummary.verified,
                      unverified: reportsSummary.unverified,
                    })
                  : t('dashboard.metrics.noData')
              }
            >
              <p className="mt-2 inline-flex w-fit items-center gap-1.5 rounded-full border border-indigo-600/25 bg-indigo-600/10 px-2.5 py-1 text-[10px] font-semibold text-indigo-800">
                <FlaskConical size={11} aria-hidden="true" />
                {t('dashboard.metrics.reportsSampleTag')}
              </p>
            </MetricCard>
          </div>

          {/* Rainfall chart + AI analysis */}
          <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
            <section
              id="rainfall-chart"
              aria-labelledby="rainfall-chart-title"
              className="glass-card flex h-full min-w-0 flex-col p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="eyebrow">
                    <CloudRain size={12} aria-hidden="true" />
                    {t('dashboard.chartCard.eyebrow')}
                  </span>
                  <h2
                    id="rainfall-chart-title"
                    className="mt-3 font-display text-xl font-bold tracking-tight text-ink-950"
                  >
                    {t('dashboard.chartCard.title')}
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-ink-600">
                    {t('dashboard.chartCard.subtitle')}
                  </p>
                </div>
              </div>

              <RainfallChart hourly={weather?.hourly} className="mt-3 flex-1" />

              <p
                className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-[11px] leading-relaxed ${
                  isLive
                    ? 'border-ink-950/10 bg-white/70 text-ink-600'
                    : 'border-amber-600/30 bg-amber-600/10 text-amber-800'
                }`}
              >
                <Info size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{isLive ? t('weather.chart.liveNote') : t('weather.chart.fallbackNote')}</span>
              </p>
            </section>

            <section
              id="ai-analysis"
              aria-labelledby="ai-analysis-title"
              className="glass-card flex h-full min-w-0 flex-col p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="eyebrow">
                    <Sparkles size={12} aria-hidden="true" />
                    {t('ai.eyebrow')}
                  </span>
                  <h2
                    id="ai-analysis-title"
                    className="mt-3 font-display text-xl font-bold tracking-tight text-ink-950"
                  >
                    {t('ai.cardTitle')}
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-ink-600">
                    {t('ai.cardSubtitle')}
                  </p>
                </div>
                {analysis ? (
                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                      aiGenerated
                        ? 'border-violet-600/30 bg-violet-600/10 text-violet-800'
                        : 'border-sky-600/30 bg-sky-600/10 text-sky-800'
                    }`}
                  >
                    <FlaskConical size={11} aria-hidden="true" />
                    {aiGenerated ? t('ai.source.ai') : t('ai.source.rule')}
                  </span>
                ) : null}
              </div>

              {analysis ? (
                <div className="mt-4 space-y-4" lang={language}>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-700">
                      {t('ai.summaryLabel')}
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-900">
                      {analysis.simple_summary}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-700">
                      {t('ai.riskLabel')}
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-700">
                      {analysis.risk_explanation}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-700">
                      {t('ai.tipsLabel')}
                    </p>
                    <ul className="mt-2 space-y-2">
                      {(analysis.preparedness_tips || []).map((tip, index) => (
                        <li
                          key={`${index}-${tip.slice(0, 24)}`}
                          className="flex items-start gap-2 text-sm leading-relaxed text-ink-700"
                        >
                          <CheckCircle2
                            size={15}
                            className="mt-0.5 shrink-0 text-emerald-700"
                            aria-hidden="true"
                          />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : null}

              <div className="mt-auto pt-4">
                <p className="flex items-start gap-2 rounded-xl border border-ink-950/10 bg-white/75 px-3 py-2.5 text-[11px] leading-relaxed text-ink-600">
                  <Info size={14} className="mt-0.5 shrink-0 text-ink-700" aria-hidden="true" />
                  <span>{t('ai.disclaimer')}</span>
                </p>
                {analysis ? (
                  <p className="mt-2 text-[11px] leading-relaxed text-ink-600">
                    {aiGenerated ? t('ai.source.aiNote') : t('ai.source.ruleNote')}
                  </p>
                ) : null}
              </div>
            </section>
          </div>

          {/* Risk breakdown + map preview */}
          <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <section aria-labelledby="risk-card-title" className="glass-card flex h-full flex-col p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="eyebrow">
                    <ShieldCheck size={12} aria-hidden="true" />
                    {t('risk.cardEyebrow')}
                  </span>
                  <h2
                    id="risk-card-title"
                    className="mt-3 font-display text-xl font-bold tracking-tight text-ink-950"
                  >
                    {t('risk.cardTitle')}
                  </h2>
                </div>
                {risk ? (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${riskTone.badge}`}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: riskTone.hex }}
                      aria-hidden="true"
                    />
                    {t(`risk.level.${riskKey}`)}
                  </span>
                ) : null}
              </div>

              {risk ? (
                <>
                  <ul className="mt-4 space-y-2">
                    {(risk.factors || []).map((factor) => (
                      <li
                        key={factor.code}
                        className="flex items-center justify-between gap-3 rounded-xl border border-ink-950/[0.08] bg-white/70 px-3 py-2.5"
                      >
                        <span className="flex min-w-0 items-center gap-2 text-sm text-ink-900">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              factor.points > 0 ? 'bg-amber-500' : 'bg-ink-300'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="truncate">{t(`risk.factor.${factor.code}`)}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2 text-xs">
                          <span className="font-semibold text-ink-700">
                            {factor.code === 'thunderstorm'
                              ? t('risk.factorActive')
                              : factor.value}
                          </span>
                          <span
                            className={`inline-flex min-h-[24px] min-w-[46px] items-center justify-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                              factor.points > 0
                                ? riskTone.badge
                                : 'border-ink-950/10 bg-white/80 text-ink-600'
                            }`}
                          >
                            {t('risk.points', { points: factor.points })}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-[11px] leading-relaxed text-ink-600">
                    {t('risk.thresholdsText')}
                  </p>
                  <p className="mt-2 flex items-start gap-2 text-[11px] leading-relaxed text-ink-600">
                    <Info size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                    <span>{t('risk.disclaimer')}</span>
                  </p>
                </>
              ) : null}
            </section>

            <section
              id="map-preview"
              aria-labelledby="map-preview-title"
              className="glass-card flex h-full min-w-0 flex-col overflow-hidden"
            >
              <div className="p-5 pb-3 sm:p-6 sm:pb-3">
                <span className="eyebrow">
                  <MapIcon size={12} aria-hidden="true" />
                  {t('dashboard.preview.eyebrow')}
                </span>
                <h2
                  id="map-preview-title"
                  className="mt-3 font-display text-xl font-bold tracking-tight text-ink-950"
                >
                  {t('dashboard.preview.title')}
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-ink-600">
                  {t('dashboard.preview.subtitle')}
                </p>
              </div>

              <div className="relative z-0 isolate mx-3 h-[240px] overflow-hidden rounded-2xl border border-ink-950/10 sm:mx-4 sm:h-[280px]">
                <MapView
                  center={{ lat: overview.location.lat, lng: overview.location.lng }}
                  zoom={12}
                  markers={previewMarkers}
                  scrollWheelZoom={false}
                  onNavigate={navigate}
                  ariaLabel={t('dashboard.preview.mapAria')}
                />
              </div>

              <div className="flex flex-col gap-2 p-4 sm:flex-row sm:p-5">
                <Link to="/map" className="btn btn-primary flex-1 px-4 text-sm">
                  <MapIcon size={16} aria-hidden="true" />
                  {t('dashboard.preview.openMap')}
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
                <Link to="/shelters" className="btn btn-secondary flex-1 px-4 text-sm">
                  <Building2 size={16} aria-hidden="true" />
                  {t('dashboard.preview.openShelters')}
                </Link>
              </div>
              <p className="px-4 pb-4 text-[11px] leading-relaxed text-ink-600 sm:px-5 sm:pb-5">
                {t('dashboard.preview.note')}
              </p>
            </section>
          </div>

          {/* Nearby shelters + recent reports */}
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <section aria-labelledby="nearby-shelters-title" className="glass-card flex h-full flex-col p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2
                    id="nearby-shelters-title"
                    className="flex items-center gap-2 font-display text-lg font-bold text-ink-950"
                  >
                    <Building2 size={18} className="text-emerald-700" aria-hidden="true" />
                    {t('dashboard.preview.sheltersTitle')}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-ink-600">
                    {t('dashboard.preview.showingNearest', {
                      shown: overview.nearby_shelters?.length || 0,
                    })}
                  </p>
                </div>
                <Link
                  to="/shelters"
                  className="link-accent inline-flex min-h-[44px] shrink-0 items-center gap-1 text-xs"
                >
                  {t('dashboard.preview.viewAll')}
                  <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </div>

              {(overview.nearby_shelters || []).length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {overview.nearby_shelters.map((shelter) => (
                    <li key={shelter.id}>
                      <Link
                        to={`/map?focus=shelter&id=${shelter.id}`}
                        className="flex min-h-[48px] items-center gap-3 rounded-xl border border-ink-950/[0.08] bg-white/70 px-3 py-2.5 transition hover:border-brand-600/40 hover:bg-white/85"
                      >
                        <span
                          className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${
                            shelter.is_operational
                              ? 'border-emerald-600/25 bg-emerald-600/10 text-emerald-700'
                              : 'border-ink-500/20 bg-ink-400/10 text-ink-700'
                          }`}
                        >
                          <Building2 size={16} aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-ink-950">
                            {shelter.name}
                          </span>
                          <span className="block truncate text-[11px] text-ink-600">
                            {shelter.is_operational
                              ? t('shelters.badge.open')
                              : t('shelters.badge.closed')}
                            {typeof shelter.distance_km === 'number'
                              ? ` · ${formatDistance(shelter.distance_km)}`
                              : ''}
                            {shelter.data_label === 'sample_prototype'
                              ? ` · ${t('shelters.badge.sample')}`
                              : ` · ${t('shelters.badge.verified')}`}
                          </span>
                        </span>
                        <ChevronRight size={16} className="shrink-0 text-ink-600" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-sm text-ink-600">{t('dashboard.preview.noShelters')}</p>
              )}
            </section>

            <section aria-labelledby="recent-reports-title" className="glass-card flex h-full flex-col p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2
                    id="recent-reports-title"
                    className="flex items-center gap-2 font-display text-lg font-bold text-ink-950"
                  >
                    <Users size={18} className="text-amber-700" aria-hidden="true" />
                    {t('dashboard.preview.reportsTitle')}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-ink-600">
                    {reportsSummary
                      ? t('dashboard.preview.reportsSummary', {
                          active: reportsSummary.active,
                          total: reportsSummary.total,
                        })
                      : t('dashboard.preview.noReports')}
                  </p>
                </div>
                <Link
                  to="/map"
                  className="link-accent inline-flex min-h-[44px] shrink-0 items-center gap-1 text-xs"
                >
                  {t('dashboard.preview.openMapShort')}
                  <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </div>

              {(overview.recent_reports || []).length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {overview.recent_reports.map((report) => (
                    <li key={report.id}>
                      <Link
                        to={`/map?focus=report&id=${report.id}`}
                        className="flex min-h-[48px] items-start gap-3 rounded-xl border border-ink-950/[0.08] bg-white/70 px-3 py-2.5 transition hover:border-brand-600/40 hover:bg-white/85"
                      >
                        <span
                          className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{
                            backgroundColor:
                              SEVERITY_COLORS[report.severity] || SEVERITY_COLORS.moderate,
                          }}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold leading-snug text-ink-950">
                            {report.title}
                          </span>
                          <span className="mt-0.5 block truncate text-[11px] text-ink-600">
                            {t(`reports.category.${report.category}`)} · {report.area_name} ·{' '}
                            {formatRelative(report.created_at, t)} ·{' '}
                            {t(`reports.severity.${report.severity}`)}
                            {report.data_label === 'sample_prototype'
                              ? ` · ${t('reports.sampleBadge')}`
                              : ''}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-sm text-ink-600">{t('dashboard.preview.noReports')}</p>
              )}
            </section>
          </div>
        </>
      ) : null}

      {/* Feature 3 entry strip - deliberately outside #modules so the module
          card count and order stay untouched. */}
      <section
        aria-labelledby="emergency-entry-title"
        data-role="emergency-entry"
        className="mt-10 flex flex-col gap-3.5 rounded-2xl border border-rose-600/25 bg-rose-600/[0.05] p-4 sm:mt-12 sm:flex-row sm:items-center sm:justify-between sm:gap-5 sm:p-5"
      >
        <div className="flex min-w-0 items-start gap-3">
          <span className="icon-tile shrink-0 border-rose-600/25 bg-rose-600/10 text-rose-700">
            <Siren size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <span className="eyebrow">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-600" aria-hidden="true" />
              {t('emergency.entry.eyebrow')}
            </span>
            <h2
              id="emergency-entry-title"
              className="mt-1.5 font-display text-lg font-bold tracking-tight text-ink-950 sm:text-xl"
            >
              {t('emergency.entry.title')}
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-700/90 sm:text-sm">
              {t('emergency.entry.text')}
            </p>
          </div>
        </div>
        <Link
          to="/emergency"
          className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-full bg-rose-700 px-5 py-2.5 text-sm font-bold tracking-[-0.005em] text-white shadow-[0_16px_32px_-18px_rgba(190,18,60,0.75)] transition hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
        >
          <Siren size={16} aria-hidden="true" />
          {t('emergency.entry.button')}
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </section>

      {/* Module cards */}
      <section id="modules" className="mt-10 sm:mt-12">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <span className="eyebrow">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-700" aria-hidden="true" />
              {t('dashboard.modulesEyebrow')}
            </span>
            <h2 className="mt-4 font-display text-2xl font-bold tracking-tight text-ink-950 sm:text-3xl">
              {t('dashboard.modulesTitle')}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-600 sm:text-[15px]">
              {t('dashboard.modulesSubtitle')}
            </p>
          </div>
          <p className="flex max-w-sm items-start gap-2 text-xs leading-relaxed text-ink-600 lg:shrink-0">
            <Info size={14} className="mt-0.5 shrink-0 text-ink-600" aria-hidden="true" />
            <span>{t('dashboard.plannedNote')}</span>
          </p>
        </div>

        <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {isAdminUser ? (
            <Link
              to="/admin"
              className="glass-card card-interactive group flex h-full flex-col border-amber-600/25 bg-amber-600/[0.04] p-5 hover:border-amber-500/45"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="icon-tile border-amber-600/25 bg-amber-600/10 text-amber-700">
                  <ShieldCheck size={20} aria-hidden="true" />
                </span>
                <span className="rounded-full border border-amber-600/25 bg-amber-600/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-800">
                  {t('common.adminOnly')}
                </span>
              </div>
              <h3 className="mt-5 font-display text-base font-bold leading-snug text-ink-950 sm:text-[17px]">
                {t('nav.adminConsole')}
              </h3>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-600">
                {t('dashboard.adminCtaText')}
              </p>
              <span className="mt-5 inline-flex items-center justify-between gap-2 text-xs font-semibold text-amber-800">
                <span>{t('common.phase1')}</span>
                <span className="inline-flex items-center gap-1.5">
                  {t('common.openModule')}
                  <ArrowUpRight
                    size={15}
                    className="transition duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </span>
              </span>
            </Link>
          ) : null}

          {MODULES.map((module) => {
            const Icon = module.icon
            return (
              <Link
                key={module.key}
                to={module.path}
                className="glass-card card-interactive group flex h-full flex-col p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className={`icon-tile ${MODULE_TONES[module.tone]}`}>
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider ${
                      module.live
                        ? 'border-emerald-600/30 bg-emerald-600/10 text-emerald-800'
                        : 'border-ink-950/10 bg-white/80 text-ink-600'
                    }`}
                  >
                    {module.live ? t('common.live') : t('common.planned')}
                  </span>
                </div>
                <h3 className="mt-5 font-display text-base font-bold leading-snug text-ink-950 sm:text-[17px]">
                  {t(`modules.${module.key}.title`)}
                </h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-600">
                  {t(`modules.${module.key}.description`)}
                </p>
                <span className="mt-5 inline-flex items-center justify-between gap-2 text-xs font-semibold text-ink-600">
                  <span>{t(`modules.${module.key}.phase`)}</span>
                  <span className="inline-flex items-center gap-1.5 text-brand-700 transition group-hover:text-brand-700">
                    {t('common.openModule')}
                    <ArrowUpRight
                      size={15}
                      className="transition duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      aria-hidden="true"
                    />
                  </span>
                </span>
              </Link>
            )
          })}
        </div>

        <div className="mt-9 flex justify-center">
          <button type="button" onClick={handleLogout} className="btn btn-danger-soft px-5">
            <LogOut size={16} aria-hidden="true" />
            {t('dashboard.logoutButton')}
          </button>
        </div>
      </section>
    </div>
  )
}
