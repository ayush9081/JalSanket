import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  CloudRain,
  Droplets,
  FlaskConical,
  Globe2,
  Info,
  Lightbulb,
  LogOut,
  Mail,
  Map as MapIcon,
  MapPin,
  Phone,
  Radio,
  RefreshCw,
  ShieldCheck,
  Siren,
  Thermometer,
  TriangleAlert,
  UserRound,
  Users,
  Wind,
} from 'lucide-react'
import RainfallChart from '../components/dashboard/RainfallChart'
import LocationBar from '../components/location/LocationBar'
import MapView from '../components/map/MapView'
import {
  buildAutomatedRiskPopupHtml,
  buildReportPopupHtml,
  buildShelterPopupHtml,
  buildUserPopupHtml,
} from '../components/map/mapUtils'
import ActiveAlertsPanel from '../components/alerts/ActiveAlertsPanel'
import DataSourceBadges from '../components/weather/DataSourceBadges'
import LiveDataBadge from '../components/weather/LiveDataBadge'
import WaterContextCards from '../components/weather/WaterContextCards'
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

const EMPTY_REPORTS = []
const EMPTY_RISK_SIGNALS = []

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
    <article className="glass-card flex h-full min-w-0 flex-col p-2.5 sm:p-5">
      <div className="flex items-start justify-between gap-1.5 sm:gap-2">
        <p className="text-[9px] font-bold uppercase leading-tight tracking-[0.08em] text-ink-600 sm:text-[10px] sm:leading-snug sm:tracking-[0.16em]">
          {label}
        </p>
        <span
          className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border sm:h-9 sm:w-9 sm:rounded-xl ${tile}`}
        >
          <Icon size={14} className="sm:hidden" aria-hidden="true" />
          <Icon size={17} className="hidden sm:block" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-1.5 flex flex-wrap items-baseline gap-x-1 gap-y-0.5 font-display text-lg font-bold leading-none tracking-tight text-ink-950 sm:mt-2.5 sm:gap-x-1.5 sm:text-[1.7rem]">
        <span>{value}</span>
        {unit ? (
          <span className="text-[11px] font-semibold text-ink-700 sm:text-sm">{unit}</span>
        ) : null}
      </p>
      {children}
      {sub ? (
        <p className="mt-1 text-[10px] leading-snug text-ink-600 sm:mt-2 sm:text-[11px] sm:leading-relaxed">
          {sub}
        </p>
      ) : null}
    </article>
  )
}

function LiveStat({ icon: Icon, iconClass = 'text-ink-600', label, value, unit, sub }) {
  return (
    <div className="min-w-0 rounded-lg border border-ink-950/[0.08] bg-white/70 px-2.5 py-1.5 sm:rounded-xl sm:px-3 sm:py-2.5">
      <p className="flex items-center gap-1 text-[9px] font-bold uppercase leading-tight tracking-[0.04em] text-ink-600 sm:gap-1.5 sm:text-[10px] sm:leading-snug sm:tracking-[0.12em]">
        {Icon ? (
          <Icon size={11} className={`shrink-0 sm:hidden ${iconClass}`} aria-hidden="true" />
        ) : null}
        {Icon ? (
          <Icon size={12} className={`hidden shrink-0 sm:block ${iconClass}`} aria-hidden="true" />
        ) : null}
        <span className="min-w-0">{label}</span>
      </p>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-1 font-display text-base font-bold leading-none text-ink-950 sm:mt-1.5 sm:text-lg">
        <span>{value}</span>
        {unit ? (
          <span className="text-[10px] font-semibold text-ink-700 sm:text-xs">{unit}</span>
        ) : null}
      </p>
      {sub ? (
        <p className="mt-0.5 text-[10px] leading-snug text-ink-600 sm:mt-1 sm:text-[11px]">{sub}</p>
      ) : null}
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
  const [openAI, setOpenAI] = useState(false)
  const [openRisk, setOpenRisk] = useState(false)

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
  const liveCached = liveIsLive && live?.cache?.hit === true
  const riskKey = risk?.level_key || 'low'
  const riskTone = RISK_TONES[riskKey] || RISK_TONES.low
  const isLive = weather?.data_source === 'live_open_meteo'
  const aiGenerated = analysis?.source_label === 'ai_generated'
  const locationLabel = locationDisplayLabel(activeLocation, t)
  const liveAreaLabel = live?.location?.is_default
    ? t('weather.liveData.defaultArea')
    : locationLabel || t('weather.liveData.defaultArea')
  const recentReports = overview?.recent_reports || EMPTY_REPORTS
  const automatedRiskSignals = overview?.automated_risk_signals || EMPTY_RISK_SIGNALS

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
    if (recentReports.length > 0) {
      recentReports.forEach((report) => {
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
    } else {
      automatedRiskSignals.forEach((signal) => {
        if (!Number.isFinite(Number(signal.lat)) || !Number.isFinite(Number(signal.lng))) {
          return
        }
        items.push({
          key: `automated-${signal.id}`,
          kind: 'automated',
          id: signal.id,
          lat: Number(signal.lat),
          lng: Number(signal.lng),
          color: SEVERITY_COLORS[signal.severity] || SEVERITY_COLORS.moderate,
          size: 28,
          pulse: true,
          title: signal.title,
          popup: buildAutomatedRiskPopupHtml(signal, t, language),
        })
      })
    }
    return items
  }, [overview, recentReports, automatedRiskSignals, t, language, locationLabel, risk, weather])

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

  // Keep showing the last successful overview when a refresh fails; the
  // inline stale-data warning below explains that the numbers may be older.
  const hasData = Boolean(overview)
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
  const riskSummary = risk
    ? t('risk.summary', {
        level: t(`risk.level.${riskKey}`),
        score: risk.score,
        max: risk.max_score,
      })
    : null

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
    <div className="section-shell py-4 sm:py-10 lg:py-12">
      {/* Welcome banner — raised soft frame around the monsoon river banner */}
      <section className="glass-panel relative overflow-hidden rounded-[1.5rem] p-1.5 sm:rounded-[2rem] sm:p-2.5">
        <div className="relative overflow-hidden rounded-[1.2rem] bg-[linear-gradient(135deg,#0b2226_0%,#123c3e_48%,#1e293b_100%)] px-3.5 py-4 sm:rounded-[1.5rem] sm:px-8 sm:py-10 lg:px-10">
          <img
            src="/river-bg.png"
            alt=""
            aria-hidden="true"
            onError={(event) => {
              event.currentTarget.style.opacity = '0'
            }}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-100"
            loading="eager"
            decoding="async"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,rgba(6,24,30,0.93)_0%,rgba(10,40,44,0.8)_45%,rgba(15,68,66,0.58)_100%)]"
          />

          <div className="relative flex flex-col gap-3 sm:gap-7 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
            <div className="min-w-0">
              <span className="eyebrow hero-pill !px-2 !py-1 !text-[9px] sm:!px-3 sm:!py-1.5 sm:!text-[11px]">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" aria-hidden="true" />
                {t('dashboard.eyebrow')}
              </span>
              <p className="hero-kicker mt-2 text-[11px] font-semibold sm:mt-5 sm:text-sm">
                {t(`dashboard.greeting.${getGreetingKey()}`)}
              </p>
              <h1 className="mt-0.5 font-display text-[1.35rem] font-bold leading-tight tracking-tight text-white drop-shadow-[0_2px_16px_rgba(2,6,23,0.45)] sm:mt-1 sm:text-3xl lg:text-4xl">
                {t('dashboard.welcomeBack', { name: firstName })}
              </h1>
              <p className="mt-1.5 max-w-xl text-xs leading-snug text-slate-100/90 sm:mt-3 sm:text-base sm:leading-relaxed">
                {t('dashboard.intro')}
              </p>

              <div className="mt-2.5 flex flex-wrap items-center gap-1 sm:mt-5 sm:gap-2">
                <span
                  className={`hero-chip-soft inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-[11px] sm:tracking-wider ${
                    isAdminUser ? 'text-amber-200' : 'text-teal-100'
                  }`}
                >
                  {isAdminUser ? (
                    <ShieldCheck size={10} className="sm:hidden" aria-hidden="true" />
                  ) : (
                    <UserRound size={10} className="sm:hidden" aria-hidden="true" />
                  )}
                  {isAdminUser ? (
                    <ShieldCheck size={12} className="hidden sm:block" aria-hidden="true" />
                  ) : (
                    <UserRound size={12} className="hidden sm:block" aria-hidden="true" />
                  )}
                  {t('dashboard.roleLabel')}: {isAdminUser ? t('common.admin') : t('common.user')}
                </span>
                <span className="hero-chip-soft inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-200 sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-[11px] sm:tracking-wider">
                  <CheckCircle2 size={10} className="sm:hidden" aria-hidden="true" />
                  <CheckCircle2 size={12} className="hidden sm:block" aria-hidden="true" />
                  {t('common.active')}
                </span>
                <span className="hero-chip-soft inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-medium sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-[11px]">
                  <CalendarDays size={10} className="sm:hidden" aria-hidden="true" />
                  <CalendarDays size={12} className="hidden sm:block" aria-hidden="true" />
                  {t('dashboard.memberSince', { date: memberSince })}
                </span>
              </div>
            </div>

            {/* Location + rainfall status sheet on the dark hero */}
            <div className="hero-floating-card w-full rounded-xl p-2.5 sm:rounded-2xl sm:p-4 lg:max-w-[19rem] lg:shrink-0">
              <div className="flex items-center justify-between gap-2 sm:gap-3">
                <p className="inline-flex min-w-0 items-center gap-1 text-[10px] font-bold uppercase tracking-[0.1em] text-ink-700 sm:gap-1.5 sm:text-[11px] sm:tracking-[0.14em]">
                  <MapPin size={12} className="shrink-0 text-teal-700 sm:hidden" aria-hidden="true" />
                  <MapPin size={13} className="hidden shrink-0 text-teal-700 sm:block" aria-hidden="true" />
                  <span className="truncate">{liveAreaLabel}</span>
                </p>
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:mt-3 sm:gap-2.5">
                <div className="neu-inset-sm rounded-lg px-2 py-1.5 sm:rounded-xl sm:px-3 sm:py-2.5">
                  <p className="flex items-center gap-1 text-[9px] font-bold uppercase leading-tight tracking-[0.04em] text-ink-600 sm:text-[10px] sm:tracking-[0.1em]">
                    <Thermometer size={10} className="text-rose-600 sm:hidden" aria-hidden="true" />
                    <Thermometer size={12} className="hidden text-rose-600 sm:block" aria-hidden="true" />
                    {t('weather.liveData.temperature')}
                  </p>
                  <p className="mt-0.5 font-display text-base font-bold leading-none text-ink-950 sm:mt-1 sm:text-xl">
                    {liveTemp}
                  </p>
                </div>
                <div className="neu-inset-sm rounded-lg px-2 py-1.5 sm:rounded-xl sm:px-3 sm:py-2.5">
                  <p className="flex items-center gap-1 text-[9px] font-bold uppercase leading-tight tracking-[0.04em] text-ink-600 sm:text-[10px] sm:tracking-[0.1em]">
                    <CloudRain size={10} className="text-teal-700 sm:hidden" aria-hidden="true" />
                    <CloudRain size={12} className="hidden text-teal-700 sm:block" aria-hidden="true" />
                    {t('weather.liveData.rainLast24')}
                  </p>
                  <p className="mt-0.5 font-display text-base font-bold leading-none text-ink-950 sm:mt-1 sm:text-xl">
                    {liveLast24}{' '}
                    <span className="text-[10px] font-semibold text-ink-600 sm:text-xs">mm</span>
                  </p>
                </div>
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 sm:mt-3">
                <LiveDataBadge
                  isLive={liveIsLive}
                  cached={liveCached}
                  loading={liveLoading && !live}
                  className="!border-white/60 !bg-[#e6ebf2] !px-2 !py-1 !text-[10px] !shadow-[inset_2px_2px_5px_rgba(163,177,198,0.42),inset_-2px_-2px_5px_rgba(255,255,255,0.85)] sm:!px-2.5 sm:!text-[11px]"
                />
                <a
                  href="#live-weather"
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-1 text-[10px] font-semibold text-brand-700 transition hover:text-brand-900 sm:text-[11px]"
                >
                  {t('common.learnMore')}
                  <ArrowRight size={11} className="sm:hidden" aria-hidden="true" />
                  <ArrowRight size={12} className="hidden sm:block" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Account snapshot */}
      <div className="glass-card mt-2.5 p-3 sm:mt-5 sm:p-5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-700 to-brand-500 font-display text-xs font-extrabold text-white shadow-[0_12px_26px_-14px_rgba(15,76,58,0.8)] sm:h-12 sm:w-12 sm:rounded-2xl sm:text-sm">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-ink-600 sm:text-[10px] sm:tracking-[0.18em]">
                {t('dashboard.snapshotTitle')}
              </p>
              <p className="truncate font-display text-sm font-bold text-ink-950 sm:text-base">
                {user.name}
              </p>
              <p className="hidden truncate text-xs text-ink-600 sm:block">{user.email}</p>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-1.5 sm:gap-2 lg:grid-cols-4">
            <div className="neu-inset-sm flex min-w-0 items-center justify-between gap-1 rounded-lg px-1.5 py-1.5 sm:gap-3 sm:rounded-xl sm:px-3 sm:py-2.5">
              <dt className="flex shrink-0 items-center gap-1 text-[10px] text-ink-600 sm:gap-2 sm:text-xs">
                <Mail className="hidden h-3.5 w-3.5 shrink-0 sm:block" aria-hidden="true" />
                {t('dashboard.emailLabel')}
              </dt>
              <dd className="min-w-0 truncate text-right text-[10px] font-semibold text-ink-900 sm:max-w-[70%] sm:break-all sm:text-xs">
                {user.email}
              </dd>
            </div>
            <div className="neu-inset-sm flex min-w-0 items-center justify-between gap-1 rounded-lg px-1.5 py-1.5 sm:gap-3 sm:rounded-xl sm:px-3 sm:py-2.5">
              <dt className="flex shrink-0 items-center gap-1 text-[10px] text-ink-600 sm:gap-2 sm:text-xs">
                <Phone className="hidden h-3.5 w-3.5 shrink-0 sm:block" aria-hidden="true" />
                {t('dashboard.phoneLabel')}
              </dt>
              <dd className="truncate text-[10px] font-semibold text-ink-900 sm:text-xs">
                {user.phone || t('dashboard.phoneMissing')}
              </dd>
            </div>
            <div className="neu-inset-sm flex min-w-0 items-center justify-between gap-1 rounded-lg px-1.5 py-1.5 sm:gap-3 sm:rounded-xl sm:px-3 sm:py-2.5">
              <dt className="flex shrink-0 items-center gap-1 text-[10px] text-ink-600 sm:gap-2 sm:text-xs">
                <ShieldCheck className="hidden h-3.5 w-3.5 shrink-0 sm:block" aria-hidden="true" />
                {t('dashboard.roleLabel')}
              </dt>
              <dd
                className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide sm:px-2 sm:text-[10px] sm:tracking-wider ${
                  isAdminUser
                    ? 'border-amber-600/25 bg-amber-600/10 text-amber-800'
                    : 'border-brand-600/25 bg-brand-600/10 text-brand-700'
                }`}
              >
                {isAdminUser ? t('common.admin') : t('common.user')}
              </dd>
            </div>
            <div className="neu-inset-sm flex min-w-0 items-center justify-between gap-1 rounded-lg px-1.5 py-1.5 sm:gap-3 sm:rounded-xl sm:px-3 sm:py-2.5">
              <dt className="flex shrink-0 items-center gap-1 text-[10px] text-ink-600 sm:gap-2 sm:text-xs">
                <Globe2 className="hidden h-3.5 w-3.5 shrink-0 sm:block" aria-hidden="true" />
                {t('dashboard.languageLabel')}
              </dt>
              <dd className="truncate text-[10px] font-semibold text-ink-900 sm:text-xs">
                {language === 'hi' ? t('common.hindi') : t('common.english')}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Admin shortcut */}
      {isAdminUser ? (
        <Link
          to="/admin"
          className="mt-2 flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-amber-600/25 bg-amber-600/[0.06] px-3 py-2 transition duration-200 hover:border-amber-500/45 hover:bg-amber-600/10 sm:mt-5 sm:gap-4 sm:rounded-2xl sm:p-5"
        >
          <div className="flex min-w-0 items-center gap-2 sm:items-start sm:gap-3.5">
            <span className="icon-tile h-8 w-8 rounded-lg border-amber-600/25 bg-amber-600/10 text-amber-700 sm:h-11 sm:w-11 sm:rounded-2xl">
              <ShieldCheck size={16} className="sm:hidden" aria-hidden="true" />
              <ShieldCheck size={20} className="hidden sm:block" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-xs font-bold text-amber-900 sm:text-base">
                {t('dashboard.adminCtaTitle')}
              </p>
              <p className="mt-1 hidden text-sm leading-relaxed text-amber-800/70 sm:block">
                {t('dashboard.adminCtaText')}
              </p>
            </div>
          </div>
          <span className="btn btn-secondary hidden shrink-0 border-amber-600/25 bg-amber-600/10 px-4 text-sm text-amber-800 hover:border-amber-500/50 hover:bg-amber-600/15 sm:inline-flex">
            {t('dashboard.adminCtaButton')}
            <ArrowRight size={16} aria-hidden="true" />
          </span>
          <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-amber-800 sm:hidden">
            {t('dashboard.adminAction')}
            <ArrowRight size={13} aria-hidden="true" />
          </span>
        </Link>
      ) : null}

      {/* Feature 2: live rainfall alerts + manual Test Alert */}
      <ActiveAlertsPanel state={alertState} />

      {/* Location + data sources */}
      <section
        id="weather-overview"
        aria-label={t('dashboard.weatherSection')}
        className="mt-3 grid gap-2.5 sm:mt-6 sm:gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-stretch"
      >
        <LocationBar />
        <div className="glass-card flex h-full flex-col p-3 sm:p-5">
          <div className="flex items-start justify-between gap-2 sm:gap-3">
            <div className="min-w-0">
              <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-ink-600 sm:text-[10px] sm:tracking-[0.18em]">
                {t('dashboard.sourceTitle')}
              </p>
              <p className="mt-0.5 truncate font-display text-sm font-bold text-ink-950 sm:mt-1 sm:text-lg">
                {hasData ? locationLabel : t('weather.noData')}
              </p>
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing || loading}
              className="btn btn-secondary min-h-[44px] shrink-0 px-2.5 py-2 text-[11px] sm:px-3 sm:text-xs"
            >
              <RefreshCw
                size={14}
                className={refreshing ? 'animate-spin' : undefined}
                aria-hidden="true"
              />
              {refreshing ? t('weather.refreshing') : t('weather.refresh')}
            </button>
          </div>

          <DataSourceBadges
            weather={weather}
            analysis={analysis}
            className="mt-2 gap-1.5 sm:mt-3 sm:gap-2"
          />

          <p
            className={`mt-3 hidden items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed sm:flex ${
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

          <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 pt-2 text-[10px] text-ink-600 sm:gap-y-1 sm:pt-3 sm:text-[11px]">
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
        className="glass-card mt-3 p-3 sm:mt-5 sm:p-6"
      >
        <div className="flex items-start justify-between gap-2 sm:flex-wrap sm:gap-3">
          <div className="min-w-0 flex-1 sm:flex-none">
            <span className="eyebrow !px-2 !py-1 !text-[9px] sm:!px-3 sm:!py-1.5 sm:!text-[11px]">
              <Radio size={11} aria-hidden="true" />
              {t('weather.liveData.eyebrow')}
            </span>
            <h2
              id="live-weather-title"
              className="mt-1 font-display text-sm font-bold leading-tight tracking-tight text-ink-950 sm:mt-3 sm:text-xl"
            >
              {t('weather.liveData.title')}
            </h2>
            <p className="mt-1 hidden text-sm leading-relaxed text-ink-600 sm:block">
              {t('weather.liveData.subtitle', { area: liveAreaLabel })}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:flex-wrap sm:gap-2">
            <LiveDataBadge
              isLive={liveIsLive}
              cached={liveCached}
              loading={liveLoading && !live}
              className="!px-2 !py-1 !text-[9px] sm:!px-2.5 sm:!py-1 sm:!text-[11px]"
            />
            <button
              type="button"
              onClick={refreshLive}
              disabled={liveRefreshing || liveLoading}
              aria-label={liveRefreshing ? t('weather.liveData.reloading') : t('weather.liveData.reload')}
              className="btn btn-secondary min-h-[44px] min-w-[44px] shrink-0 px-2 py-2 text-xs sm:min-w-0 sm:px-3"
            >
              <RefreshCw
                size={14}
                className={liveRefreshing ? 'animate-spin' : undefined}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">
                {liveRefreshing ? t('weather.liveData.reloading') : t('weather.liveData.reload')}
              </span>
            </button>
          </div>
        </div>

        {live ? (
          <>
            <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:mt-4 sm:grid-cols-3 sm:gap-2.5 xl:grid-cols-6">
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

            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[10px] text-ink-600 sm:mt-3 sm:gap-x-4 sm:gap-y-1.5 sm:text-[11px]">
              <span className="inline-flex flex-wrap items-center gap-x-1 gap-y-0.5 sm:gap-x-1.5">
                <Clock size={11} className="shrink-0 sm:hidden" aria-hidden="true" />
                <Clock size={12} className="hidden shrink-0 sm:block" aria-hidden="true" />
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
              className={`mt-2 items-start gap-2 rounded-xl border px-2.5 py-2 text-[11px] leading-snug sm:mt-3 sm:px-3 sm:py-2.5 sm:text-xs sm:leading-relaxed ${
                liveIsLive
                  ? 'hidden border-ink-950/10 bg-white/70 text-ink-700 sm:flex'
                  : 'flex border-amber-600/30 bg-amber-600/10 text-amber-800'
              }`}
            >
              <Info size={13} className="mt-0.5 shrink-0 sm:hidden" aria-hidden="true" />
              <Info size={14} className="mt-0.5 hidden shrink-0 sm:block" aria-hidden="true" />
              <span>
                {liveIsLive
                  ? t('weather.liveData.liveNote')
                  : `${t('weather.liveData.fallbackNote')}${
                      live.fallback_reason ? ` (${live.fallback_reason})` : ''
                    }`}
              </span>
            </p>

            {liveError ? (
              <p
                role="status"
                className="mt-2 flex items-start gap-2 rounded-xl border border-amber-600/30 bg-amber-600/10 px-2.5 py-2 text-[11px] leading-snug text-amber-800 sm:mt-3 sm:px-3 sm:py-2.5 sm:text-xs sm:leading-relaxed"
              >
                <TriangleAlert size={13} className="mt-0.5 shrink-0 sm:hidden" aria-hidden="true" />
                <TriangleAlert size={14} className="mt-0.5 hidden shrink-0 sm:block" aria-hidden="true" />
                <span>{t('weather.liveData.staleRefreshNote')}</span>
              </p>
            ) : null}
          </>
        ) : liveLoading ? (
          <div
            className="mt-2.5 grid grid-cols-2 gap-1.5 sm:mt-4 sm:grid-cols-3 sm:gap-2.5 xl:grid-cols-6"
            aria-live="polite"
          >
            {[0, 1, 2, 3, 4, 5].map((item) => (
              <div
                key={item}
                className="animate-pulse rounded-lg border border-ink-950/[0.06] bg-white/70 px-2.5 py-1.5 sm:rounded-xl sm:px-3 sm:py-2.5"
              >
                <div className="h-2.5 w-16 rounded bg-ink-950/[0.06]" />
                <div className="mt-2 h-4 w-12 rounded bg-ink-950/[0.06] sm:mt-2.5 sm:h-5" />
              </div>
            ))}
            <span className="sr-only">{t('weather.liveData.loading')}</span>
          </div>
        ) : liveError ? (
          <p className="mt-2.5 flex items-start gap-2 rounded-xl border border-amber-600/30 bg-amber-600/10 px-2.5 py-2 text-[11px] leading-snug text-amber-800 sm:mt-4 sm:px-3 sm:py-2.5 sm:text-xs sm:leading-relaxed">
            <TriangleAlert size={13} className="mt-0.5 shrink-0 sm:hidden" aria-hidden="true" />
            <TriangleAlert size={14} className="mt-0.5 hidden shrink-0 sm:block" aria-hidden="true" />
            <span>{t('weather.liveData.errorText')}</span>
          </p>
        ) : null}

        {/* Feature 4: live river discharge + coastal / sea-level context */}
        <div className="mt-2.5 border-t border-ink-950/[0.08] pt-2 sm:mt-4 sm:pt-4">
          <WaterContextCards
            areaLabel={liveAreaLabel}
            elevationM={live?.elevation_m ?? weather?.elevation_m ?? null}
            collapsible
          />
        </div>

        <div className="mt-1 flex flex-col gap-2 sm:mt-3 sm:flex-row sm:items-center sm:justify-end">
          <a
            href={liveAttributionUrl}
            target="_blank"
            rel="noreferrer noopener"
            title={t('weather.liveData.attributionAria')}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 self-start px-1 text-[10px] font-medium text-ink-600 underline decoration-ink-950/20 underline-offset-2 transition hover:text-brand-700 sm:text-[11px]"
          >
            <Globe2 size={11} className="sm:hidden" aria-hidden="true" />
            <Globe2 size={12} className="hidden sm:block" aria-hidden="true" />
            {t('weather.liveData.attribution')}
          </a>
        </div>
      </section>

      {/* Error — only when there is no earlier overview to fall back on */}
      {error && !hasData && !loading ? (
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

      {/* Stale-data warning when a refresh fails but the last overview is still shown */}
      {error && hasData ? (
        <div
          role="status"
          className="glass-card mt-5 flex flex-wrap items-center justify-between gap-3 border-amber-600/30 bg-amber-600/10 p-4"
        >
          <p className="flex items-start gap-2 text-sm leading-relaxed text-amber-900">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{t('weather.staleNote')}</span>
          </p>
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
            {refreshing ? t('weather.refreshing') : t('weather.retry')}
          </button>
        </div>
      ) : null}

      {showSkeleton ? <OverviewSkeleton label={t('weather.loadingOverview')} /> : null}

      {hasData ? (
        <>
          {/* Metric cards */}
          <div className="mt-3 grid grid-cols-2 gap-1.5 sm:mt-5 sm:gap-3 xl:grid-cols-4">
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
              {live ? (
                <LiveDataBadge
                  isLive={liveIsLive}
                  cached={liveCached}
                  className="mt-1.5 w-fit !px-1.5 !py-0.5 !text-[8px] !gap-1 sm:mt-2 sm:!px-2.5 sm:!py-1 sm:!text-[11px] sm:!gap-1.5"
                />
              ) : null}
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
              {live ? (
                <LiveDataBadge
                  isLive={liveIsLive}
                  cached={liveCached}
                  className="mt-1.5 w-fit !px-1.5 !py-0.5 !text-[8px] !gap-1 sm:mt-2 sm:!px-2.5 sm:!py-1 sm:!text-[11px] sm:!gap-1.5"
                />
              ) : null}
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
                  className={`mt-1.5 inline-flex w-fit max-w-full items-center gap-1 rounded-full border px-1.5 py-0.5 text-[8px] font-bold uppercase leading-tight tracking-normal sm:mt-2 sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-[10px] sm:tracking-wider ${riskTone.badge}`}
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
              <p className="mt-1.5 inline-flex w-fit max-w-full items-center gap-1 rounded-full border border-indigo-600/25 bg-indigo-600/10 px-1.5 py-0.5 text-[8px] font-semibold leading-tight text-indigo-800 sm:mt-2 sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-[10px]">
                <Users size={9} className="shrink-0 sm:hidden" aria-hidden="true" />
                <Users size={11} className="hidden shrink-0 sm:block" aria-hidden="true" />
                {t('dashboard.metrics.reportsSourceTag')}
              </p>
            </MetricCard>
          </div>

          {/* Rainfall chart + plain-language analysis */}
          <div className="mt-3 grid gap-2.5 sm:mt-5 sm:gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
            <section
              id="rainfall-chart"
              aria-labelledby="rainfall-chart-title"
              className="glass-card flex h-full min-w-0 flex-col p-3 sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-3">
                <div className="min-w-0">
                  <span className="eyebrow !px-2 !py-1 !text-[9px] sm:!px-3 sm:!py-1.5 sm:!text-[11px]">
                    <CloudRain size={11} aria-hidden="true" />
                    {t('dashboard.chartCard.eyebrow')}
                  </span>
                  <h2
                    id="rainfall-chart-title"
                    className="mt-1.5 font-display text-sm font-bold leading-tight tracking-tight text-ink-950 sm:mt-3 sm:text-xl"
                  >
                    {t('dashboard.chartCard.title')}
                  </h2>
                  <p className="mt-0.5 hidden text-sm leading-relaxed text-ink-600 sm:mt-1 sm:block">
                    {t('dashboard.chartCard.subtitle')}
                  </p>
                </div>
              </div>

              <RainfallChart hourly={weather?.hourly} className="mt-2 flex-1 sm:mt-3" />

              <p
                className={`mt-2 items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[10px] leading-snug sm:mt-3 sm:rounded-xl sm:px-3 sm:py-2 sm:text-[11px] sm:leading-relaxed ${
                  isLive
                    ? 'hidden border-ink-950/10 bg-white/70 text-ink-600 sm:flex'
                    : 'flex border-amber-600/30 bg-amber-600/10 text-amber-800'
                }`}
              >
                <Info size={12} className="mt-0.5 shrink-0 sm:hidden" aria-hidden="true" />
                <Info size={13} className="mt-0.5 hidden shrink-0 sm:block" aria-hidden="true" />
                <span>{isLive ? t('weather.chart.liveNote') : t('weather.chart.fallbackNote')}</span>
              </p>
            </section>

            <section
              id="ai-analysis"
              aria-labelledby="ai-analysis-title"
              className="glass-card flex h-full min-w-0 flex-col p-3 sm:p-6"
            >
              {/* Mobile accordion header */}
              <button
                type="button"
                onClick={() => setOpenAI((open) => !open)}
                aria-expanded={openAI}
                aria-controls="ai-analysis-body"
                className="flex min-h-[44px] w-full items-center justify-between gap-2 text-left sm:hidden"
              >
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="icon-tile h-8 w-8 rounded-lg border border-amber-600/25 bg-amber-600/10 text-amber-700">
                    <Lightbulb size={15} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-display text-[13px] font-bold leading-tight text-ink-950">
                      {t('ai.cardTitle')}
                    </span>
                    <span className="mt-0.5 block truncate text-[10px] font-semibold leading-tight text-ink-600">
                      {riskSummary ||
                        (analysis
                          ? aiGenerated
                            ? t('ai.source.ai')
                            : t('ai.source.rule')
                          : t('ai.cardSubtitle'))}
                    </span>
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  {analysis ? (
                    <span
                      className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-normal ${
                        aiGenerated
                          ? 'border-violet-600/30 bg-violet-600/10 text-violet-800'
                          : 'border-sky-600/30 bg-sky-600/10 text-sky-800'
                      }`}
                    >
                      {aiGenerated ? t('ai.source.ai') : t('ai.source.rule')}
                    </span>
                  ) : null}
                  <ChevronDown
                    size={16}
                    className={`shrink-0 text-ink-600 transition-transform ${openAI ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </span>
              </button>

              {/* Desktop header */}
              <div className="hidden flex-wrap items-start justify-between gap-3 sm:flex">
                <div className="min-w-0">
                  <span className="eyebrow">
                    <Lightbulb size={12} aria-hidden="true" />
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

              <div
                id="ai-analysis-body"
                className={`${openAI ? 'block' : 'hidden'} sm:block`}
              >
                {analysis ? (
                  <div lang={language}>
                    <div className="mt-2 space-y-2.5 sm:mt-4 sm:space-y-4">
                      <div>
                        <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-brand-700 sm:text-[10px] sm:tracking-[0.16em]">
                          {t('ai.summaryLabel')}
                        </p>
                        <p className="mt-1 text-xs leading-snug text-ink-900 sm:mt-1.5 sm:text-sm sm:leading-relaxed">
                          {analysis.simple_summary}
                        </p>
                      </div>
                      <div>
                        <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-amber-700 sm:text-[10px] sm:tracking-[0.16em]">
                          {t('ai.riskLabel')}
                        </p>
                        <p className="mt-1 text-xs leading-snug text-ink-700 sm:mt-1.5 sm:text-sm sm:leading-relaxed">
                          {analysis.risk_explanation}
                        </p>
                      </div>
                      <div>
                        <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-emerald-700 sm:text-[10px] sm:tracking-[0.16em]">
                          {t('ai.tipsLabel')}
                        </p>
                        <ul className="mt-1.5 space-y-1.5 sm:mt-2 sm:space-y-2">
                          {(analysis.preparedness_tips || []).map((tip, index) => (
                            <li
                              key={`${index}-${tip.slice(0, 24)}`}
                              className="flex items-start gap-1.5 text-xs leading-snug text-ink-700 sm:gap-2 sm:text-sm sm:leading-relaxed"
                            >
                              <CheckCircle2
                                size={13}
                                className="mt-0.5 shrink-0 text-emerald-700 sm:hidden"
                                aria-hidden="true"
                              />
                              <CheckCircle2
                                size={15}
                                className="mt-0.5 hidden shrink-0 text-emerald-700 sm:block"
                                aria-hidden="true"
                              />
                              <span>{tip}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className="mt-auto pt-3 sm:pt-4">
                  <p className="flex items-start gap-1.5 rounded-lg border border-ink-950/10 bg-white/75 px-2.5 py-2 text-[10px] leading-snug text-ink-600 sm:gap-2 sm:rounded-xl sm:px-3 sm:py-2.5 sm:text-[11px] sm:leading-relaxed">
                    <Info size={12} className="mt-0.5 shrink-0 text-ink-700 sm:hidden" aria-hidden="true" />
                    <Info size={14} className="mt-0.5 hidden shrink-0 text-ink-700 sm:block" aria-hidden="true" />
                    <span>{t('ai.disclaimer')}</span>
                  </p>
                  {analysis ? (
                    <p className="mt-2 hidden text-[11px] leading-relaxed text-ink-600 sm:block">
                      {aiGenerated ? t('ai.source.aiNote') : t('ai.source.ruleNote')}
                    </p>
                  ) : null}
                </div>
              </div>
            </section>
          </div>

          {/* Risk breakdown + map preview */}
          <div className="mt-3 grid gap-2.5 sm:mt-5 sm:gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <section aria-labelledby="risk-card-title" className="glass-card flex h-full min-w-0 flex-col p-3 sm:p-6">
              {/* Mobile accordion header */}
              <button
                type="button"
                onClick={() => setOpenRisk((open) => !open)}
                aria-expanded={openRisk}
                aria-controls="risk-card-body"
                className="flex min-h-[44px] w-full items-center justify-between gap-2 text-left sm:hidden"
              >
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="icon-tile h-8 w-8 rounded-lg border border-rose-600/25 bg-rose-600/10 text-rose-700">
                    <ShieldCheck size={15} aria-hidden="true" />
                  </span>
                  <span className="truncate font-display text-[13px] font-bold leading-tight text-ink-950">
                    {t('risk.cardTitle')}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  {risk ? (
                    <span
                      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-normal sm:hidden ${riskTone.badge}`}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: riskTone.hex }}
                        aria-hidden="true"
                      />
                      {t(`risk.level.${riskKey}`)}
                    </span>
                  ) : null}
                  <ChevronDown
                    size={16}
                    className={`shrink-0 text-ink-600 transition-transform ${openRisk ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </span>
              </button>

              {/* Desktop header */}
              <div className="hidden flex-wrap items-start justify-between gap-3 sm:flex">
                <div className="min-w-0">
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
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: riskTone.hex }}
                      aria-hidden="true"
                    />
                    {t(`risk.level.${riskKey}`)}
                  </span>
                ) : null}
              </div>

              <div
                id="risk-card-body"
                className={`${openRisk ? 'block' : 'hidden'} sm:block`}
              >
                {risk ? (
                  <>
                    <ul className="mt-2 space-y-1.5 sm:mt-4 sm:space-y-2">
                      {(risk.factors || []).map((factor) => (
                        <li
                          key={factor.code}
                          className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-ink-950/[0.08] bg-white/70 px-2.5 py-2 sm:gap-3 sm:rounded-xl sm:px-3 sm:py-2.5"
                        >
                          <span className="flex min-w-0 items-center gap-1.5 text-[11px] leading-tight text-ink-900 sm:gap-2 sm:text-sm sm:leading-snug">
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full sm:h-2 sm:w-2 ${
                                factor.points > 0 ? 'bg-amber-500' : 'bg-ink-300'
                              }`}
                              aria-hidden="true"
                            />
                            <span className="min-w-0">
                              {t(`risk.factor.${factor.code}`)}
                            </span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1.5 text-[10px] sm:gap-2 sm:text-xs">
                            <span className="whitespace-nowrap font-semibold text-ink-700">
                              {factor.code === 'thunderstorm'
                                ? t('risk.factorActive')
                                : factor.value}
                            </span>
                            <span
                              className={`inline-flex min-h-[20px] min-w-[36px] items-center justify-center whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[10px] font-bold sm:min-h-[24px] sm:min-w-[46px] sm:px-2 sm:text-[11px] ${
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
                    <p className="mt-2.5 text-[10px] leading-snug text-ink-600 sm:mt-3 sm:text-[11px] sm:leading-relaxed">
                      {t('risk.thresholdsText')}
                    </p>
                    <p className="mt-1.5 flex items-start gap-1.5 text-[10px] leading-snug text-ink-600 sm:mt-2 sm:gap-2 sm:text-[11px] sm:leading-relaxed">
                      <Info size={12} className="mt-0.5 shrink-0 sm:hidden" aria-hidden="true" />
                      <Info size={13} className="mt-0.5 hidden shrink-0 sm:block" aria-hidden="true" />
                      <span>{t('risk.disclaimer')}</span>
                    </p>
                  </>
                ) : null}
              </div>
            </section>

            <section
              id="map-preview"
              aria-labelledby="map-preview-title"
              className="glass-card flex h-full min-w-0 flex-col overflow-hidden"
            >
              <div className="p-3 pb-2 sm:p-6 sm:pb-3">
                <span className="eyebrow !px-2 !py-1 !text-[9px] sm:!px-3 sm:!py-1.5 sm:!text-[11px]">
                  <MapIcon size={11} aria-hidden="true" />
                  {t('dashboard.preview.eyebrow')}
                </span>
                <h2
                  id="map-preview-title"
                  className="mt-1.5 font-display text-sm font-bold leading-tight tracking-tight text-ink-950 sm:mt-3 sm:text-xl"
                >
                  {t('dashboard.preview.title')}
                </h2>
                <p className="mt-0.5 hidden text-sm leading-relaxed text-ink-600 sm:mt-1 sm:block">
                  {t('dashboard.preview.subtitle')}
                </p>
              </div>

              <div className="relative z-0 isolate mx-2.5 h-[180px] overflow-hidden rounded-xl border border-ink-950/10 sm:mx-4 sm:h-[280px] sm:rounded-2xl">
                <MapView
                  center={{ lat: overview.location.lat, lng: overview.location.lng }}
                  zoom={12}
                  markers={previewMarkers}
                  scrollWheelZoom={false}
                  onNavigate={navigate}
                  ariaLabel={t('dashboard.preview.mapAria')}
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5 p-2.5 sm:flex sm:flex-row sm:gap-2 sm:p-5">
                <Link to="/map" className="btn btn-primary min-w-0 px-2 text-[11px] sm:flex-1 sm:px-4 sm:text-sm">
                  <MapIcon size={14} className="shrink-0 sm:hidden" aria-hidden="true" />
                  <MapIcon size={16} className="hidden shrink-0 sm:block" aria-hidden="true" />
                  <span className="truncate">{t('dashboard.preview.openMap')}</span>
                  <ArrowRight size={13} className="hidden shrink-0 sm:block" aria-hidden="true" />
                </Link>
                <Link to="/shelters" className="btn btn-secondary min-w-0 px-2 text-[11px] sm:flex-1 sm:px-4 sm:text-sm">
                  <Building2 size={14} className="shrink-0 sm:hidden" aria-hidden="true" />
                  <Building2 size={16} className="hidden shrink-0 sm:block" aria-hidden="true" />
                  <span className="truncate">{t('dashboard.preview.openShelters')}</span>
                </Link>
              </div>
              <p className="hidden px-4 pb-4 text-[11px] leading-relaxed text-ink-600 sm:block sm:px-5 sm:pb-5">
                {t('dashboard.preview.note')}
              </p>
            </section>
          </div>

          {/* Nearby shelters + recent reports */}
          <div className="mt-3 grid gap-2.5 sm:mt-5 sm:gap-4 lg:grid-cols-2">
            <section aria-labelledby="nearby-shelters-title" className="glass-card flex h-full min-w-0 flex-col p-3 sm:p-6">
              <div className="flex items-start justify-between gap-2 sm:gap-3">
                <div className="min-w-0 flex-1">
                  <h2
                    id="nearby-shelters-title"
                    className="flex items-center gap-1.5 font-display text-[13px] font-bold leading-tight text-ink-950 sm:gap-2 sm:text-lg"
                  >
                    <Building2 size={15} className="shrink-0 text-emerald-700 sm:hidden" aria-hidden="true" />
                    <Building2 size={18} className="hidden shrink-0 text-emerald-700 sm:block" aria-hidden="true" />
                    {t('dashboard.preview.sheltersTitle')}
                  </h2>
                  <p className="mt-0.5 text-[10px] leading-snug text-ink-600 sm:mt-1 sm:text-xs sm:leading-relaxed">
                    {t('dashboard.preview.showingNearest', {
                      shown: overview.nearby_shelters?.length || 0,
                    })}
                  </p>
                </div>
                <Link
                  to="/shelters"
                  className="link-accent inline-flex min-h-[44px] shrink-0 items-center gap-0.5 text-[10px] sm:gap-1 sm:text-xs"
                >
                  {t('dashboard.preview.viewAll')}
                  <ArrowUpRight size={13} className="sm:hidden" aria-hidden="true" />
                  <ArrowUpRight size={14} className="hidden sm:block" aria-hidden="true" />
                </Link>
              </div>

              {(overview.nearby_shelters || []).length > 0 ? (
                <ul className="mt-2 space-y-1.5 sm:mt-3 sm:space-y-2">
                  {overview.nearby_shelters.map((shelter) => (
                    <li key={shelter.id}>
                      <Link
                        to={`/map?focus=shelter&id=${shelter.id}`}
                        className="flex min-h-[48px] items-center gap-2 rounded-lg border border-ink-950/[0.08] bg-white/70 px-2.5 py-1.5 transition hover:border-brand-600/40 hover:bg-white/85 sm:gap-3 sm:rounded-xl sm:px-3 sm:py-2.5"
                      >
                        <span
                          className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border sm:h-9 sm:w-9 sm:rounded-xl ${
                            shelter.is_operational
                              ? 'border-emerald-600/25 bg-emerald-600/10 text-emerald-700'
                              : 'border-ink-500/20 bg-ink-400/10 text-ink-700'
                          }`}
                        >
                          <Building2 size={14} className="sm:hidden" aria-hidden="true" />
                          <Building2 size={16} className="hidden sm:block" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-1 text-xs font-semibold leading-snug text-ink-950 sm:line-clamp-2 sm:text-sm">
                            {shelter.name}
                          </span>
                          <span className="mt-0.5 line-clamp-1 text-[10px] leading-snug text-ink-600 sm:line-clamp-2 sm:text-[11px]">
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
                        <ChevronRight size={15} className="shrink-0 text-ink-600" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-xs text-ink-600 sm:mt-4 sm:text-sm">{t('dashboard.preview.noShelters')}</p>
              )}
            </section>

            <section
              aria-labelledby="recent-reports-title"
              data-report-source={recentReports.length > 0 ? 'user_submitted' : automatedRiskSignals.length > 0 ? 'automated_live_risk' : 'none'}
              className="glass-card flex h-full min-w-0 flex-col p-3 sm:p-6"
            >
              <div className="flex items-start justify-between gap-2 sm:gap-3">
                <div className="min-w-0 flex-1">
                  <h2
                    id="recent-reports-title"
                    className="flex items-center gap-1.5 font-display text-[13px] font-bold leading-tight text-ink-950 sm:gap-2 sm:text-lg"
                  >
                    <Users size={15} className="shrink-0 text-amber-700 sm:hidden" aria-hidden="true" />
                    <Users size={18} className="hidden shrink-0 text-amber-700 sm:block" aria-hidden="true" />
                    {t('dashboard.preview.reportsTitle')}
                  </h2>
                  <p className="mt-0.5 text-[10px] leading-snug text-ink-600 sm:mt-1 sm:text-xs sm:leading-relaxed">
                    {recentReports.length > 0 && reportsSummary
                      ? t('dashboard.preview.reportsSummary', {
                          active: reportsSummary.active,
                          total: reportsSummary.total,
                        })
                      : automatedRiskSignals.length > 0
                        ? t('dashboard.preview.automatedSummary', {
                            count: automatedRiskSignals.length,
                          })
                        : t('dashboard.preview.noReports')}
                  </p>
                </div>
                <Link
                  to="/map"
                  className="link-accent inline-flex min-h-[44px] shrink-0 items-center gap-0.5 text-[10px] sm:gap-1 sm:text-xs"
                >
                  {t('dashboard.preview.openMapShort')}
                  <ArrowUpRight size={13} className="sm:hidden" aria-hidden="true" />
                  <ArrowUpRight size={14} className="hidden sm:block" aria-hidden="true" />
                </Link>
              </div>

              {recentReports.length > 0 ? (
                <ul className="mt-2 space-y-1.5 sm:mt-3 sm:space-y-2">
                  {recentReports.map((report) => (
                    <li key={report.id}>
                      <Link
                        to={`/map?focus=report&id=${report.id}`}
                        className="flex min-h-[48px] items-start gap-2 rounded-lg border border-ink-950/[0.08] bg-white/70 px-2.5 py-1.5 transition hover:border-brand-600/40 hover:bg-white/85 sm:gap-3 sm:rounded-xl sm:px-3 sm:py-2.5"
                      >
                        <span
                          className="mt-1.5 h-2 w-2 shrink-0 rounded-full sm:h-2.5 sm:w-2.5"
                          style={{
                            backgroundColor:
                              SEVERITY_COLORS[report.severity] || SEVERITY_COLORS.moderate,
                          }}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-semibold leading-snug text-ink-950 sm:text-sm">
                            {report.title}
                          </span>
                          <span className="mt-0.5 line-clamp-1 text-[10px] leading-snug text-ink-600 sm:line-clamp-2 sm:text-[11px]">
                            {t(`reports.category.${report.category}`)} · {report.area_name} ·{' '}
                            {formatRelative(report.created_at, t)} ·{' '}
                            {t(`reports.severity.${report.severity}`)}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : automatedRiskSignals.length > 0 ? (
                <div className="mt-2 sm:mt-3" data-automated-risk-feed="true">
                  <p className="flex items-start gap-1.5 rounded-lg border border-amber-600/30 bg-amber-600/[0.08] px-2.5 py-1.5 text-[10px] leading-snug text-amber-900 sm:gap-2 sm:rounded-xl sm:px-3 sm:py-2 sm:text-[11px] sm:leading-relaxed">
                    <Info size={12} className="mt-0.5 shrink-0 sm:hidden" aria-hidden="true" />
                    <Info size={13} className="mt-0.5 hidden shrink-0 sm:block" aria-hidden="true" />
                    <span>{t('dashboard.preview.automatedNote')}</span>
                  </p>
                  <ul className="mt-1.5 space-y-1.5 sm:mt-2 sm:space-y-2">
                    {automatedRiskSignals.map((signal) => (
                      <li key={signal.id} data-automated-risk="true">
                        <div className="flex min-h-[48px] items-start gap-2 rounded-lg border border-amber-600/25 bg-amber-600/[0.05] px-2.5 py-1.5 sm:gap-3 sm:rounded-xl sm:px-3 sm:py-2.5">
                          <span
                            className="mt-1.5 h-2 w-2 shrink-0 rounded-full sm:h-2.5 sm:w-2.5"
                            style={{
                              backgroundColor:
                                SEVERITY_COLORS[signal.severity] || SEVERITY_COLORS.moderate,
                            }}
                            aria-hidden="true"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs font-semibold leading-snug text-ink-950 sm:text-sm">
                              {signal.title}
                            </span>
                            <span className="mt-0.5 block truncate text-[10px] text-ink-700 sm:text-[11px]">
                              {t(`reports.automatedKind.${signal.kind || 'heavy_rain'}`)} ·{' '}
                              {signal.source_name || t('reports.automatedBadge')} ·{' '}
                              {formatRelative(signal.issued_at, t)}
                            </span>
                            <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-amber-600/35 bg-amber-600/10 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-normal text-amber-900 sm:px-2 sm:text-[10px] sm:tracking-wider">
                              {t('reports.automatedBadge')}
                            </span>
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="mt-4 hidden text-sm text-ink-600 sm:block">{t('dashboard.preview.noReports')}</p>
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
        className="mt-5 flex flex-col gap-2.5 rounded-xl border border-rose-600/25 bg-rose-600/[0.05] p-3 sm:mt-12 sm:flex-row sm:items-center sm:justify-between sm:gap-5 sm:rounded-2xl sm:p-5"
      >
        <div className="flex min-w-0 items-start gap-2.5 sm:gap-3">
          <span className="icon-tile h-9 w-9 shrink-0 rounded-lg border-rose-600/25 bg-rose-600/10 text-rose-700 sm:h-11 sm:w-11 sm:rounded-2xl">
            <Siren size={17} className="sm:hidden" aria-hidden="true" />
            <Siren size={20} className="hidden sm:block" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <span className="eyebrow !px-2 !py-1 !text-[9px] sm:!px-3 sm:!py-1.5 sm:!text-[11px]">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-600" aria-hidden="true" />
              {t('emergency.entry.eyebrow')}
            </span>
            <h2
              id="emergency-entry-title"
              className="mt-1 font-display text-sm font-bold leading-snug tracking-tight text-ink-950 sm:mt-1.5 sm:text-xl"
            >
              {t('emergency.entry.title')}
            </h2>
            <p className="mt-0.5 line-clamp-2 max-w-2xl text-[11px] leading-snug text-ink-700/90 sm:mt-1 sm:line-clamp-none sm:text-sm sm:leading-relaxed">
              {t('emergency.entry.text')}
            </p>
          </div>
        </div>
        <Link
          to="/emergency"
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-rose-700 px-4 py-2 text-xs font-bold tracking-[-0.005em] text-white shadow-[0_16px_32px_-18px_rgba(190,18,60,0.75)] transition hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2 focus-visible:ring-offset-paper sm:min-h-[48px] sm:gap-2 sm:px-5 sm:py-2.5 sm:text-sm"
        >
          <Siren size={14} className="sm:hidden" aria-hidden="true" />
          <Siren size={16} className="hidden sm:block" aria-hidden="true" />
          {t('emergency.entry.button')}
          <ArrowRight size={13} className="sm:hidden" aria-hidden="true" />
          <ArrowRight size={15} className="hidden sm:block" aria-hidden="true" />
        </Link>
      </section>

      {/* Module cards */}
      <section id="modules" className="mt-5 sm:mt-12">
        <div className="flex flex-col gap-2 sm:gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <span className="eyebrow !px-2 !py-1 !text-[9px] sm:!px-3 sm:!py-1.5 sm:!text-[11px]">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-700" aria-hidden="true" />
              {t('dashboard.modulesEyebrow')}
            </span>
            <h2 className="mt-2 font-display text-lg font-bold tracking-tight text-ink-950 sm:mt-4 sm:text-3xl">
              {t('dashboard.modulesTitle')}
            </h2>
            <p className="mt-1 hidden text-sm leading-relaxed text-ink-600 sm:mt-2 sm:block sm:text-[15px]">
              {t('dashboard.modulesSubtitle')}
            </p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:mt-7 sm:gap-5 lg:grid-cols-3">
          {isAdminUser ? (
            <Link
              to="/admin"
              className="glass-card card-interactive group flex h-full flex-col rounded-xl border-amber-600/30 p-2.5 hover:border-amber-600/50 sm:rounded-2xl sm:p-5"
            >
              <div className="flex items-start justify-between gap-1.5 sm:gap-3">
                <span className="icon-tile h-8 w-8 rounded-lg text-amber-700 sm:h-11 sm:w-11 sm:rounded-xl">
                  <ShieldCheck size={15} className="sm:hidden" aria-hidden="true" />
                  <ShieldCheck size={20} className="hidden sm:block" aria-hidden="true" />
                </span>
                <span className="neu-raised-sm inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[7px] font-bold uppercase tracking-normal text-amber-800 sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-[10px] sm:tracking-wider">
                  {t('common.adminOnly')}
                </span>
              </div>
              <h3 className="mt-2 font-display text-[11px] font-bold leading-tight text-ink-950 sm:mt-4 sm:text-[17px] sm:leading-snug">
                {t('nav.adminConsole')}
              </h3>
              <p className="mt-1 line-clamp-2 flex-1 text-[10px] leading-snug text-ink-600 sm:mt-1.5 sm:text-[13px] sm:leading-relaxed">
                {t('dashboard.adminCtaText')}
              </p>
              <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 transition group-hover:text-amber-900 sm:mt-3 sm:gap-1.5 sm:text-[13px]">
                {t('dashboard.adminAction')}
                <ArrowUpRight
                  size={12}
                  aria-hidden="true"
                  className="transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 sm:hidden"
                />
                <ArrowUpRight
                  size={15}
                  aria-hidden="true"
                  className="hidden transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 sm:block"
                />
              </span>
            </Link>
          ) : null}

          {MODULES.map((module) => {
            const Icon = module.icon
            return (
              <Link
                key={module.key}
                to={module.path}
                className="glass-card card-interactive group flex h-full flex-col rounded-xl p-2.5 sm:rounded-2xl sm:p-5"
              >
                <span className={`icon-tile h-8 w-8 rounded-lg sm:h-11 sm:w-11 sm:rounded-xl ${MODULE_TONES[module.tone]}`}>
                  <Icon size={15} className="sm:hidden" aria-hidden="true" />
                  <Icon size={20} className="hidden sm:block" aria-hidden="true" />
                </span>
                <h3 className="mt-2 font-display text-[11px] font-bold leading-tight text-ink-950 sm:mt-4 sm:text-[17px] sm:leading-snug">
                  {t(`modules.${module.key}.title`)}
                </h3>
                <p className="mt-1 line-clamp-2 flex-1 text-[10px] leading-snug text-ink-600 sm:mt-1.5 sm:text-[13px] sm:leading-relaxed">
                  {t(`modules.${module.key}.description`)}
                </p>
                <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold text-brand-700 transition group-hover:text-brand-800 sm:mt-3 sm:gap-1.5 sm:text-[13px]">
                  {t(`modules.${module.key}.action`)}
                  <ArrowUpRight
                    size={12}
                    aria-hidden="true"
                    className="shrink-0 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 sm:hidden"
                  />
                  <ArrowUpRight
                    size={15}
                    aria-hidden="true"
                    className="hidden shrink-0 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 sm:block"
                  />
                </span>
              </Link>
            )
          })}
        </div>

        <div className="mt-5 flex justify-center sm:mt-9">
          <button type="button" onClick={handleLogout} className="btn btn-danger-soft min-h-[44px] px-4 text-xs sm:px-5 sm:text-sm">
            <LogOut size={15} className="sm:hidden" aria-hidden="true" />
            <LogOut size={16} className="hidden sm:block" aria-hidden="true" />
            {t('dashboard.logoutButton')}
          </button>
        </div>
      </section>
    </div>
  )
}
