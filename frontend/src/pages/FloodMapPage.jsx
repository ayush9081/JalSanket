import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Building2,
  Crosshair,
  Info,
  Layers,
  Loader2,
  RefreshCw,
  TriangleAlert,
} from 'lucide-react'
import api from '../api/client'
import LocationBar from '../components/location/LocationBar'
import FloodMapTabs from '../components/map/FloodMapTabs'
import MapView from '../components/map/MapView'
import {
  buildAutomatedRiskPopupHtml,
  buildReportPopupHtml,
  buildShelterPopupHtml,
  buildUserPopupHtml,
  escapeHtml,
} from '../components/map/mapUtils'
import InfoDisclosureChip from '../components/ui/InfoDisclosureChip'
import PhotoSlider from '../components/ui/PhotoSlider'
import DataSourceBadges from '../components/weather/DataSourceBadges'
import WaterContextCards from '../components/weather/WaterContextCards'
import { locationDisplayLabel } from '../config/locations'
import { RISK_TONES, SEVERITY_COLORS, SHELTER_MARKER_COLORS } from '../config/mapStyles'
import { useLanguage } from '../context/LanguageContext'
import { useLocation } from '../context/LocationContext'
import useWeatherOverview from '../hooks/useWeatherOverview'
import { formatTime } from '../utils/format'

const MINI_USER_POPUP = (label) =>
  `<div class="js-popup"><div class="js-popup__eyebrow">${escapeHtml(label)}</div></div>`

const LAYER_KEYS = ['you', 'shelters', 'reports']
const EMPTY_RISK_SIGNALS = []

export default function FloodMapPage() {
  const { t, language } = useLanguage()
  const { activeLocation } = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const {
    overview,
    loading: overviewLoading,
    error: overviewError,
    refresh: refreshOverview,
  } = useWeatherOverview()

  const [layerData, setLayerData] = useState({ shelters: [], reports: [] })
  const [layersLoading, setLayersLoading] = useState(true)
  const [layersError, setLayersError] = useState(null)
  const [layers, setLayers] = useState({ you: true, shelters: true, reports: true })
  const [recenterToken, setRecenterToken] = useState(0)
  const [focusState, setFocusState] = useState(null)
  const [focusMissing, setFocusMissing] = useState(false)
  const focusTokenRef = useRef(0)

  const lat = Number(activeLocation.lat)
  const lng = Number(activeLocation.lng)
  const locationLabel = locationDisplayLabel(activeLocation, t)

  const mapCenter = useMemo(() => ({ lat, lng }), [lat, lng])

  const loadLayers = useCallback(async () => {
    setLayersLoading(true)
    setLayersError(null)
    try {
      const [shelterResponse, reportResponse] = await Promise.all([
        api.get('/shelters'),
        api.get('/reports', { params: { limit: 200 } }),
      ])
      setLayerData({
        shelters: Array.isArray(shelterResponse.data) ? shelterResponse.data : [],
        reports: Array.isArray(reportResponse.data) ? reportResponse.data : [],
      })
    } catch (error) {
      const detail = error?.response?.data?.detail
      setLayersError(typeof detail === 'string' && detail ? detail : 'layers-request-failed')
    } finally {
      setLayersLoading(false)
    }
  }, [])

  useEffect(() => {
    loadLayers()
  }, [loadLayers])

  const activeReports = useMemo(
    () =>
      layerData.reports.filter(
        (report) =>
          report.status !== 'rejected' && report.data_label !== 'sample_prototype',
      ),
    [layerData.reports],
  )
  const automatedRiskSignals = overview?.automated_risk_signals || EMPTY_RISK_SIGNALS

  // ?focus=shelter&id=3 or ?focus=report&id=5
  const focusKind = searchParams.get('focus')
  const focusIdRaw = Number(searchParams.get('id'))
  const focusId = Number.isInteger(focusIdRaw) && focusIdRaw > 0 ? focusIdRaw : null
  const validFocusKind = focusKind === 'shelter' || focusKind === 'report' ? focusKind : null

  useEffect(() => {
    if (!validFocusKind || !focusId) return
    const key = `${validFocusKind}-${focusId}`
    const exists =
      validFocusKind === 'shelter'
        ? layerData.shelters.some((shelter) => shelter.id === focusId)
        : activeReports.some((report) => report.id === focusId)

    if (!exists) {
      if (!layersLoading && !layersError) setFocusMissing(true)
      return
    }
    setFocusMissing(false)
    setLayers((previous) =>
      previous[validFocusKind === 'shelter' ? 'shelters' : 'reports']
        ? previous
        : { ...previous, [validFocusKind === 'shelter' ? 'shelters' : 'reports']: true },
    )
    setFocusState((previous) => {
      if (previous?.key === key) return previous
      focusTokenRef.current += 1
      return { key, token: focusTokenRef.current, zoom: 15 }
    })
  }, [validFocusKind, focusId, layerData.shelters, activeReports, layersLoading, layersError])

  const markers = useMemo(() => {
    const items = []
    const weather = overview?.weather
    const risk = overview?.risk_indicator

    if (layers.you) {
      items.push({
        key: 'user',
        kind: 'user',
        id: 'me',
        lat,
        lng,
        color: SHELTER_MARKER_COLORS.user,
        size: 36,
        pulse: true,
        title: locationLabel,
        popup: weather
          ? buildUserPopupHtml({ t, language, locationLabel, risk, weather })
          : MINI_USER_POPUP(locationLabel),
      })
    }

    if (layers.shelters) {
      layerData.shelters.forEach((shelter) => {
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
    }

    if (layers.reports) {
      activeReports.forEach((report) => {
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
  }, [
    layers,
    overview,
    layerData.shelters,
    activeReports,
    automatedRiskSignals,
    lat,
    lng,
    locationLabel,
    t,
    language,
  ])

  const weather = overview?.weather
  const analysis = overview?.ai_analysis
  const risk = overview?.risk_indicator
  const riskKey = risk?.level_key || 'low'
  const riskTone = RISK_TONES[riskKey] || RISK_TONES.low
  const rainfall = weather?.rainfall
  const current = weather?.current

  const toggleLayer = (key) => {
    setLayers((previous) => ({ ...previous, [key]: !previous[key] }))
  }

  const clearFocus = () => {
    setFocusMissing(false)
    setSearchParams({}, { replace: true })
  }

  const focusLayerEnabled =
    !validFocusKind ||
    (validFocusKind === 'shelter' ? layers.shelters : layers.reports) ||
    focusMissing

  const counts = {
    you: layers.you ? 1 : 0,
    shelters: layers.shelters ? layerData.shelters.length : 0,
    reports: layers.reports ? activeReports.length : 0,
  }

  return (
    <div className="section-shell py-4 sm:py-8 lg:py-9">
      {/* Header */}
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
        <span className="font-semibold text-ink-700">{t('map.title')}</span>
      </nav>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <span className="eyebrow">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-700" aria-hidden="true" />
            {t('map.eyebrow')}
          </span>
          <h1 className="mt-1.5 font-display text-[22px] font-bold leading-tight tracking-tight text-ink-950 sm:mt-2.5 sm:text-3xl lg:text-4xl">
            {t('map.title')}
          </h1>
          <p className="mt-1 text-[13px] leading-snug text-ink-700/90 sm:mt-1.5 sm:text-base">
            {t('map.subtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            refreshOverview()
            loadLayers()
          }}
          disabled={layersLoading || overviewLoading}
          className="btn btn-secondary hidden min-h-[44px] shrink-0 px-4 text-sm lg:inline-flex"
        >
          <RefreshCw
            size={15}
            className={layersLoading || overviewLoading ? 'animate-spin' : undefined}
            aria-hidden="true"
          />
          {layersLoading || overviewLoading ? t('weather.refreshing') : t('weather.refresh')}
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <FloodMapTabs active="local" className="min-w-0" />
        <button
          type="button"
          onClick={() => {
            refreshOverview()
            loadLayers()
          }}
          disabled={layersLoading || overviewLoading}
          aria-label={
            layersLoading || overviewLoading ? t('weather.refreshing') : t('weather.refresh')
          }
          title={layersLoading || overviewLoading ? t('weather.refreshing') : t('weather.refresh')}
          className="btn btn-secondary ml-auto inline-flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center px-0 lg:hidden"
        >
          <RefreshCw
            size={16}
            className={layersLoading || overviewLoading ? 'animate-spin' : undefined}
            aria-hidden="true"
          />
        </button>
      </div>

      {focusMissing ? (
        <div
          role="alert"
          className="mt-3 flex flex-col gap-3 rounded-2xl border border-amber-600/30 bg-amber-600/10 p-4 text-sm text-amber-800 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="flex items-start gap-2 leading-relaxed">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{t('map.focusMissing')}</span>
          </p>
          <button type="button" onClick={clearFocus} className="btn btn-secondary shrink-0 px-4 text-sm">
            {t('map.clearFocus')}
          </button>
        </div>
      ) : null}

      <div className="mt-4 grid gap-4 sm:mt-5 lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-6">
        {/* Map — first on mobile */}
        <div className="order-1 min-w-0 lg:order-2 lg:col-start-2 lg:row-start-1">
          <div className="relative z-0 isolate h-[380px] overflow-hidden rounded-3xl border border-brand-500/20 bg-paper-light shadow-card-deep sm:h-[500px] lg:h-[calc(100vh-250px)] lg:min-h-[560px] lg:max-h-[820px]">
            <MapView
              center={mapCenter}
              zoom={12}
              markers={markers}
              focus={focusLayerEnabled ? focusState : null}
              recenterToken={recenterToken}
              onNavigate={navigate}
              ariaLabel={t('map.mapAria', { location: locationLabel })}
            />

            {/* Status chip (sits above tiles, below Leaflet controls) */}
            <div className="pointer-events-none absolute right-3 top-3 z-[750] flex max-w-[75%] flex-wrap justify-end gap-2">
              {layersLoading ? (
                <span className="inline-flex items-center gap-2 rounded-full border border-brand-600/30 bg-white/90 px-3 py-1.5 text-[11px] font-semibold text-brand-800 backdrop-blur">
                  <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                  {t('map.loading')}
                </span>
              ) : (
                <>
                  <span className="rounded-full border border-emerald-600/25 bg-white/90 px-3 py-1.5 text-[11px] font-semibold text-emerald-800 backdrop-blur">
                    {t('map.chip.shelters', { shown: counts.shelters, total: layerData.shelters.length })}
                  </span>
                  <span className="rounded-full border border-amber-600/25 bg-white/90 px-3 py-1.5 text-[11px] font-semibold text-amber-800 backdrop-blur">
                    {t('map.chip.reports', { shown: counts.reports, total: activeReports.length })}
                  </span>
                  {layers.reports && automatedRiskSignals.length > 0 ? (
                    <span className="rounded-full border border-rose-600/25 bg-white/90 px-3 py-1.5 text-[11px] font-semibold text-rose-800 backdrop-blur">
                      {t('map.chip.automatedRisks', { count: automatedRiskSignals.length })}
                    </span>
                  ) : null}
                </>
              )}
            </div>

            {layersError ? (
              <div className="absolute inset-0 z-[760] grid place-items-center bg-white/85 p-4 backdrop-blur-sm">
                <div
                  role="alert"
                  className="glass-panel w-full max-w-sm p-5 text-center sm:p-6"
                >
                  <span className="icon-tile mx-auto border-rose-600/30 bg-rose-600/10 text-rose-700">
                    <TriangleAlert size={20} aria-hidden="true" />
                  </span>
                  <h2 className="mt-3 font-display text-lg font-bold text-ink-950">
                    {t('map.errorTitle')}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-700">
                    {t('map.errorText')}
                  </p>
                  <button type="button" onClick={loadLayers} className="btn btn-primary mt-4 px-4 text-sm">
                    <RefreshCw size={15} aria-hidden="true" />
                    {t('map.retry')}
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          {overviewError ? (
            <div
              role="status"
              className="mt-3 flex flex-col gap-2 rounded-2xl border border-amber-600/30 bg-amber-600/10 p-3.5 text-xs leading-relaxed text-amber-800 sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="flex items-start gap-2">
                <Info size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                {overview ? t('map.weatherStale') : t('map.weatherUnavailable')}
              </span>
              <button
                type="button"
                onClick={refreshOverview}
                className="btn btn-secondary min-h-[44px] shrink-0 px-3 text-xs"
              >
                {t('weather.retry')}
              </button>
            </div>
          ) : null}
        </div>

        {/* Sidebar */}
        <aside className="order-2 min-w-0 space-y-4 lg:order-1 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <LocationBar compact />

          {/* Conditions */}
          <section aria-labelledby="map-conditions-title" className="glass-card p-4 sm:p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p
                  id="map-conditions-title"
                  className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink-600"
                >
                  {t('map.sidebar.conditionsTitle')}
                </p>
                <p className="mt-1 font-display text-lg font-bold text-ink-950">
                  {risk ? t(`risk.level.${riskKey}`) : '—'}
                </p>
              </div>
              {risk ? (
                <span
                  className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${riskTone.badge}`}
                >
                  {t('risk.badgePrototype')}
                </span>
              ) : null}
            </div>

            {weather ? (
              <>
                <dl className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-ink-950/[0.08] bg-white/70 px-3 py-2">
                    <dt className="text-[10px] leading-snug text-ink-600">{t('weather.rainLast24')}</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-ink-950">
                      {t('weather.mm', {
                        value: Number(rainfall?.last_24h_mm || 0).toFixed(1),
                      })}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-ink-950/[0.08] bg-white/70 px-3 py-2">
                    <dt className="text-[10px] leading-snug text-ink-600">{t('weather.rainNext24')}</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-ink-950">
                      {t('weather.mm', {
                        value: Number(rainfall?.next_24h_mm || 0).toFixed(1),
                      })}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-ink-950/[0.08] bg-white/70 px-3 py-2">
                    <dt className="text-[10px] leading-snug text-ink-600">{t('weather.temperature')}</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-ink-950">
                      {current?.temperature_c !== null && current?.temperature_c !== undefined
                        ? `${Math.round(Number(current.temperature_c))}°C`
                        : '—'}
                      {current?.condition_key ? (
                        <span className="block text-[11px] font-normal text-ink-600">
                          {t(`weather.condition.${current.condition_key}`)}
                        </span>
                      ) : null}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-ink-950/[0.08] bg-white/70 px-3 py-2">
                    <dt className="text-[10px] leading-snug text-ink-600">{t('weather.maxChance')}</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-ink-950">
                      {rainfall?.max_probability_next_24h_pct !== null &&
                      rainfall?.max_probability_next_24h_pct !== undefined
                        ? t('weather.chanceUnit', {
                            value: Math.round(Number(rainfall.max_probability_next_24h_pct)),
                          })
                        : '—'}
                    </dd>
                  </div>
                </dl>
                <p className="mt-2 text-[11px] text-ink-600">
                  {t('weather.updatedAt', {
                    time: formatTime(overview?.generated_at, language),
                  })}
                </p>
                <DataSourceBadges weather={weather} analysis={analysis} className="mt-3" />
              </>
            ) : (
              <p className="mt-2 flex items-center gap-2 text-xs text-ink-600">
                {overviewLoading ? (
                  <>
                    <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                    {t('map.loadingWeather')}
                  </>
                ) : (
                  t('weather.noData')
                )}
              </p>
            )}
          </section>

          {/* Layers */}
          <section aria-labelledby="map-layers-title" className="glass-card p-4 sm:p-5">
            <p
              id="map-layers-title"
              className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-ink-600"
            >
              <Layers size={13} className="text-brand-700" aria-hidden="true" />
              {t('map.layers.title')}
            </p>
            <div className="mt-2 space-y-1.5">
              {LAYER_KEYS.map((key) => {
                const on = layers[key]
                const label = t(`map.layers.${key}`)
                const dotColor =
                  key === 'you'
                    ? SHELTER_MARKER_COLORS.user
                    : key === 'shelters'
                      ? SHELTER_MARKER_COLORS.open
                      : SEVERITY_COLORS.moderate
                return (
                  <button
                    key={key}
                    type="button"
                    role="switch"
                    aria-checked={on}
                    aria-label={t('map.layers.toggleAria', { layer: label })}
                    onClick={() => toggleLayer(key)}
                    className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left transition ${
                      on
                        ? 'border-ink-950/15 bg-white/80 hover:border-brand-600/40'
                        : 'border-ink-950/[0.08] bg-white/65 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5 text-sm font-semibold text-ink-950">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: dotColor }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{label}</span>
                      <span className="rounded-full border border-ink-950/15 bg-[rgba(251,250,247,0.92)] px-2 py-0.5 text-[10px] font-bold text-ink-800">
                        {counts[key]}
                      </span>
                    </span>
                    <span
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition ${
                        on
                          ? 'border-brand-700/60 bg-brand-600/30'
                          : 'border-ink-950/15 bg-white/85'
                      }`}
                      aria-hidden="true"
                    >
                      <span
                        className={`absolute h-4 w-4 rounded-full bg-white shadow transition-all ${
                          on ? 'left-[22px]' : 'left-[3px]'
                        }`}
                      />
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          {/* Legend */}
          <section aria-labelledby="map-legend-title" className="glass-card p-4 sm:p-5">
            <p
              id="map-legend-title"
              className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink-600"
            >
              {t('map.legend.title')}
            </p>
            <ul className="mt-2.5 grid grid-cols-1 gap-x-4 gap-y-2 min-[380px]:grid-cols-2 lg:grid-cols-1">
              <li className="flex items-center gap-2.5 text-xs text-ink-700">
                <span
                  className="h-3 w-3 shrink-0 rounded-full ring-4 ring-brand-600/25"
                  style={{ backgroundColor: SHELTER_MARKER_COLORS.user }}
                  aria-hidden="true"
                />
                {t('map.legend.you')}
              </li>
              <li className="flex items-center gap-2.5 text-xs text-ink-700">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: SHELTER_MARKER_COLORS.open }}
                  aria-hidden="true"
                />
                {t('map.legend.shelterOpen')}
              </li>
              <li className="flex items-center gap-2.5 text-xs text-ink-700">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: SHELTER_MARKER_COLORS.closed }}
                  aria-hidden="true"
                />
                {t('map.legend.shelterClosed')}
              </li>
              <li className="flex items-center gap-2.5 text-xs text-ink-700">
                <span
                  className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full text-[9px] font-black text-ink-950"
                  style={{ backgroundColor: SEVERITY_COLORS.low }}
                  aria-hidden="true"
                >
                  !
                </span>
                {t('map.legend.reportLow')}
              </li>
              <li className="flex items-center gap-2.5 text-xs text-ink-700">
                <span
                  className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full text-[9px] font-black text-ink-950"
                  style={{ backgroundColor: SEVERITY_COLORS.moderate }}
                  aria-hidden="true"
                >
                  !
                </span>
                {t('map.legend.reportModerate')}
              </li>
              <li className="flex items-center gap-2.5 text-xs text-ink-700">
                <span
                  className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full text-[9px] font-black text-ink-950"
                  style={{ backgroundColor: SEVERITY_COLORS.high }}
                  aria-hidden="true"
                >
                  !
                </span>
                {t('map.legend.reportHigh')}
              </li>
              {automatedRiskSignals.length > 0 ? (
                <li className="flex items-center gap-2.5 text-xs text-ink-700">
                  <span
                    className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border border-dashed border-rose-700 text-[8px] font-black text-rose-800"
                    aria-hidden="true"
                  >
                    !
                  </span>
                  {t('map.legend.automatedRisk')}
                </li>
              ) : null}
            </ul>
          </section>

          <button
            type="button"
            onClick={() => setRecenterToken((value) => value + 1)}
            className="btn btn-primary w-full text-sm"
          >
            <Crosshair size={16} aria-hidden="true" />
            {t('map.recenter')}
          </button>
          <p className="-mt-1 text-center text-[11px] text-ink-600">{t('map.recenterHint')}</p>

          {!layersLoading && !layersError ? (
            <InfoDisclosureChip
              label={t('map.disclaimerChip')}
              details={`${t('map.disclaimer')}${
                layerData.reports.length - activeReports.length > 0
                  ? ` ${t('map.hiddenRejected', {
                      count: layerData.reports.length - activeReports.length,
                    })}`
                  : ''
              }`}
            />
          ) : null}

          <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 lg:grid-cols-1">
            <Link to="/shelters" className="btn btn-secondary w-full px-4 text-sm">
              <Building2 size={16} aria-hidden="true" />
              {t('map.openShelters')}
            </Link>
            <Link to="/dashboard" className="btn btn-ghost w-full border border-ink-950/10 px-4 text-sm">
              <ArrowLeft size={16} aria-hidden="true" />
              {t('map.openDashboard')}
            </Link>
          </div>
        </aside>

        {/* Water/coastal context + reference gallery share the full right column */}
        <div className="order-3 grid min-w-0 grid-cols-1 lg:grid-cols-2 gap-6 items-start lg:order-2 lg:col-start-2 lg:row-start-2">
          {/* Feature 4: river discharge + coastal / sea-level context */}
          <section aria-label={t('water.title')} className="glass-card min-w-0 p-4 sm:p-5">
            <WaterContextCards
              areaLabel={locationLabel}
              elevationM={weather?.elevation_m ?? null}
              compact
            />
          </section>

          <div className="min-w-0">
            <PhotoSlider galleryKey="map" />
          </div>
        </div>
      </div>
    </div>
  )
}
