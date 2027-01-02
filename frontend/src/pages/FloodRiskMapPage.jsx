import { useCallback, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  LocateFixed,
  RefreshCw,
  TriangleAlert,
} from 'lucide-react'
import FloodMapTabs from '../components/map/FloodMapTabs'
import MapView from '../components/map/MapView'
import {
  buildDistrictPopupHtml,
  buildGpsPopupHtml,
} from '../components/map/mapUtils'
import LiveDataBadge from '../components/weather/LiveDataBadge'
import {
  DISTRICT_RISK_TONES,
  SHELTER_MARKER_COLORS,
} from '../config/mapStyles'
import { useLanguage } from '../context/LanguageContext'
import useFloodRisk from '../hooks/useFloodRisk'
import { formatTime } from '../utils/format'

const BIHAR_CENTER = { lat: 25.7, lng: 85.75 }
const ZONE_RADIUS_METERS = 30000
const RISK_ORDER = { critical: 0, high: 1, moderate: 2, low: 3 }
const GPS_ERROR_KEYS = { 1: 'denied', 2: 'unavailable', 3: 'timeout' }
const EMPTY_GEO = { status: 'idle', hasPosition: false, lat: null, lng: null, accuracy: null }

function districtName(district, language) {
  if (!district) return ''
  return language === 'hi' ? district.name_hi || district.name : district.name
}

function RiskBadge({ levelKey }) {
  const { t } = useLanguage()
  const key = DISTRICT_RISK_TONES[levelKey] ? levelKey : 'low'
  const tone = DISTRICT_RISK_TONES[key]
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase leading-none tracking-wider ${tone.badge}`}
    >
      {t(`floodRisk.levels.${key}`)}
    </span>
  )
}

export default function FloodRiskMapPage() {
  const { t, language } = useLanguage()
  const navigate = useNavigate()
  const { data, loading, refreshing, error, refresh } = useFloodRisk()

  const [geo, setGeo] = useState(EMPTY_GEO)
  const [activeId, setActiveId] = useState(null)
  const [focus, setFocus] = useState(null)
  const focusTokenRef = useRef(0)

  const busy = loading || refreshing
  const districts = useMemo(
    () => (Array.isArray(data?.districts) ? data.districts : []),
    [data],
  )

  const sortedDistricts = useMemo(() => {
    return [...districts].sort((a, b) => {
      const orderDiff =
        (RISK_ORDER[a?.risk?.level_key] ?? 9) - (RISK_ORDER[b?.risk?.level_key] ?? 9)
      if (orderDiff !== 0) return orderDiff
      const scoreDiff = Number(b?.risk?.score || 0) - Number(a?.risk?.score || 0)
      if (scoreDiff !== 0) return scoreDiff
      return districtName(a, language).localeCompare(districtName(b, language))
    })
  }, [districts, language])

  const counts = useMemo(() => {
    const base = { low: 0, moderate: 0, high: 0, critical: 0 }
    districts.forEach((district) => {
      const key = district?.risk?.level_key
      if (key in base) base[key] += 1
    })
    return base
  }, [districts])

  const focusOn = useCallback((key, zoom) => {
    focusTokenRef.current += 1
    setFocus({ key, token: focusTokenRef.current, zoom })
  }, [])

  const handleDistrictSelect = useCallback(
    (districtId) => {
      setActiveId(districtId)
      focusOn(`district-${districtId}`, 9)
    },
    [focusOn],
  )

  const handleLocate = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeo((previous) => ({ ...previous, status: 'unavailable' }))
      return
    }
    setGeo((previous) => ({ ...previous, status: 'requesting' }))
    try {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const nextLat = Number(position?.coords?.latitude)
          const nextLng = Number(position?.coords?.longitude)
          if (!Number.isFinite(nextLat) || !Number.isFinite(nextLng)) {
            setGeo((previous) => ({ ...previous, status: 'unavailable' }))
            return
          }
          const rawAccuracy = Number(position?.coords?.accuracy)
          setGeo({
            status: 'granted',
            hasPosition: true,
            lat: nextLat,
            lng: nextLng,
            accuracy: Number.isFinite(rawAccuracy) ? rawAccuracy : null,
          })
          setActiveId('gps')
          focusOn('gps-me', 11)
        },
        (positionError) => {
          const status = GPS_ERROR_KEYS[Number(positionError?.code)] || 'unavailable'
          setGeo((previous) => ({ ...previous, status }))
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
      )
    } catch {
      setGeo((previous) => ({ ...previous, status: 'unavailable' }))
    }
  }, [focusOn])

  const zones = useMemo(
    () =>
      districts.map((district) => {
        const riskKey = DISTRICT_RISK_TONES[district?.risk?.level_key]
          ? district.risk.level_key
          : 'low'
        const tone = DISTRICT_RISK_TONES[riskKey]
        const fillOpacity =
          riskKey === 'critical' ? 0.3 : riskKey === 'high' ? 0.26 : riskKey === 'moderate' ? 0.22 : 0.18
        return {
          key: `zone-${district.id}`,
          lat: Number(district.lat),
          lng: Number(district.lng),
          radiusMeters: ZONE_RADIUS_METERS,
          color: tone.hex,
          fillColor: tone.hex,
          fillOpacity,
          weight: riskKey === 'critical' ? 2.2 : 1.6,
          opacity: 0.85,
          className: `js-risk-zone js-risk-zone--${riskKey}`,
          popup: buildDistrictPopupHtml({ district, language, t }),
        }
      }),
    [districts, language, t],
  )

  const hasGpsPin =
    geo.hasPosition && Number.isFinite(Number(geo.lat)) && Number.isFinite(Number(geo.lng))

  const markers = useMemo(() => {
    const items = districts.map((district) => {
      const riskKey = DISTRICT_RISK_TONES[district?.risk?.level_key]
        ? district.risk.level_key
        : 'low'
      const tone = DISTRICT_RISK_TONES[riskKey]
      const name = districtName(district, language)
      return {
        key: `district-${district.id}`,
        kind: 'district',
        id: district.id,
        lat: Number(district.lat),
        lng: Number(district.lng),
        color: tone.hex,
        size: 30,
        title: `${name} — ${t(`floodRisk.levels.${riskKey}`)}`,
        popup: buildDistrictPopupHtml({ district, language, t }),
      }
    })
    if (hasGpsPin) {
      items.push({
        key: 'gps-me',
        kind: 'user',
        id: 'gps',
        lat: Number(geo.lat),
        lng: Number(geo.lng),
        color: SHELTER_MARKER_COLORS.user,
        size: 38,
        pulse: true,
        title: t('floodRisk.gps.pinTitle'),
        popup: buildGpsPopupHtml({
          lat: Number(geo.lat),
          lng: Number(geo.lng),
          accuracy: geo.accuracy,
          t,
        }),
      })
    }
    return items
  }, [districts, language, t, hasGpsPin, geo.lat, geo.lng, geo.accuracy])

  const total = Number(data?.total_count ?? districts.length)
  const liveCount = Number(data?.live_count ?? 0)
  const isAllLive = total > 0 && liveCount === total
  const isPartialLive = liveCount > 0 && liveCount < total
  const isAllFallback = total > 0 && liveCount === 0
  const fallbackCount = Math.max(0, total - liveCount)
  const updatedAt = data?.generated_at || districts[0]?.fetched_at
  const hasData = districts.length > 0
  const attributionUrl = data?.attribution?.url || 'https://open-meteo.com/'

  const gpsStatusKey =
    geo.status === 'requesting'
      ? 'requesting'
      : geo.status === 'granted'
        ? 'located'
        : ['denied', 'unavailable', 'timeout'].includes(geo.status)
          ? geo.status
          : null
  const gpsIsError = ['denied', 'unavailable', 'timeout'].includes(geo.status)

  return (
    <div className="section-shell py-4 sm:py-8 lg:py-9">
      {/* Header */}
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
        <Link
          to="/map"
          className="inline-flex min-h-[44px] items-center rounded px-2 font-medium text-ink-600 transition hover:text-brand-700"
        >
          {t('nav.map')}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-semibold text-ink-700">{t('floodRisk.breadcrumb')}</span>
      </nav>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <span className="eyebrow">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-700" aria-hidden="true" />
            {t('floodRisk.eyebrow')}
          </span>
          <h1 className="mt-3 font-display text-2xl font-bold leading-tight tracking-tight text-ink-950 sm:text-3xl lg:text-4xl">
            {t('floodRisk.title')}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-700/90 sm:text-base">
            {t('floodRisk.subtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          disabled={busy}
          className="btn btn-secondary w-full shrink-0 px-4 text-sm sm:w-auto"
        >
          <RefreshCw
            size={15}
            className={busy ? 'animate-spin' : undefined}
            aria-hidden="true"
          />
          {busy ? t('floodRisk.reloading') : t('floodRisk.reload')}
        </button>
      </div>

      <FloodMapTabs active="risk" />

      {error && !data ? (
        <div role="alert" className="glass-panel mt-5 p-6 text-center sm:p-8">
          <span className="icon-tile mx-auto border-rose-600/30 bg-rose-600/10 text-rose-700">
            <TriangleAlert size={20} aria-hidden="true" />
          </span>
          <h2 className="mt-3 font-display text-lg font-bold text-ink-950 sm:text-xl">
            {t('floodRisk.errorTitle')}
          </h2>
          <p className="mx-auto mt-1.5 max-w-lg text-sm leading-relaxed text-ink-700">
            {t('floodRisk.errorText')}
          </p>
          <button
            type="button"
            onClick={refresh}
            disabled={busy}
            className="btn btn-primary mt-4 px-4 text-sm"
          >
            <RefreshCw size={15} aria-hidden="true" />
            {t('floodRisk.retry')}
          </button>
        </div>
      ) : (
        <>
          {error && data ? (
            <div
              role="status"
              className="mt-4 flex flex-col gap-2 rounded-2xl border border-amber-600/30 bg-amber-600/10 p-3.5 text-xs leading-relaxed text-amber-800 sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="flex items-start gap-2">
                <Info size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                {t('floodRisk.partialError')}
              </span>
              <button
                type="button"
                onClick={refresh}
                disabled={busy}
                className="btn btn-secondary min-h-[44px] shrink-0 px-3 text-xs"
              >
                {t('floodRisk.retry')}
              </button>
            </div>
          ) : null}

          <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-6">
            {/* Map column — first on mobile */}
            <div className="order-1 min-w-0">
              <div className="relative z-0 isolate h-[430px] overflow-hidden rounded-3xl border border-brand-500/20 bg-paper-light shadow-card-deep sm:h-[540px] lg:h-[calc(100vh-285px)] lg:min-h-[600px] lg:max-h-[840px]">
                <MapView
                  center={BIHAR_CENTER}
                  zoom={7}
                  zones={zones}
                  markers={markers}
                  focus={focus}
                  fitToMarkers
                  onNavigate={navigate}
                  ariaLabel={t('floodRisk.mapAria')}
                />

                <div className="pointer-events-none absolute right-3 top-3 z-[760] flex max-w-[78%] flex-col items-end gap-2">
                  {loading && !data ? (
                    <span className="inline-flex items-center gap-2 rounded-full border border-brand-600/30 bg-white/90 px-3 py-1.5 text-[11px] font-semibold text-brand-800 backdrop-blur">
                      <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                      {t('floodRisk.loadingShort')}
                    </span>
                  ) : data ? (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold backdrop-blur ${
                        isAllLive
                          ? 'border-emerald-600/30 bg-white/90 text-emerald-800'
                          : 'border-amber-600/35 bg-white/90 text-amber-800'
                      }`}
                    >
                      {isAllLive
                        ? t('weather.liveData.badge')
                        : isPartialLive
                          ? t('weather.liveData.partialBadge')
                          : t('weather.liveData.fallbackBadge')}
                    </span>
                  ) : null}

                  <button
                    type="button"
                    onClick={handleLocate}
                    disabled={geo.status === 'requesting'}
                    className="btn btn-secondary pointer-events-auto min-h-[44px] px-3.5 text-xs shadow-[0_14px_30px_-18px_rgba(24,40,32,0.55)]"
                  >
                    {geo.status === 'requesting' ? (
                      <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <LocateFixed size={15} aria-hidden="true" />
                    )}
                    {geo.status === 'requesting'
                      ? t('floodRisk.gps.buttonBusy')
                      : t('floodRisk.gps.button')}
                  </button>
                </div>
              </div>

              {gpsStatusKey ? (
                <div
                  role={gpsIsError ? 'alert' : 'status'}
                  className={`mt-3 flex items-start gap-2 rounded-2xl border px-3.5 py-3 text-xs leading-relaxed ${
                    gpsIsError
                      ? 'border-amber-600/30 bg-amber-600/10 text-amber-800'
                      : 'border-emerald-600/25 bg-emerald-600/[0.07] text-emerald-800'
                  }`}
                >
                  {gpsIsError ? (
                    <TriangleAlert size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                  ) : geo.status === 'requesting' ? (
                    <Loader2 size={15} className="mt-0.5 shrink-0 animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{t(`floodRisk.gps.${gpsStatusKey}`)}</span>
                </div>
              ) : null}
            </div>

            {/* Sidebar */}
            <aside className="order-2 min-w-0 space-y-4">
              <section aria-labelledby="flood-risk-source-title" className="glass-card p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p
                      id="flood-risk-source-title"
                      className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink-600"
                    >
                      {t('floodRisk.sourceTitle')}
                    </p>
                    <p className="mt-1 font-display text-lg font-bold text-ink-950">
                      {hasData
                        ? t('floodRisk.sourceSummary', { live: liveCount, total })
                        : t('floodRisk.loadingShort')}
                    </p>
                  </div>
                  <LiveDataBadge
                    loading={loading && !data}
                    isLive={isAllLive}
                    partial={isPartialLive}
                  />
                </div>

                {updatedAt ? (
                  <p className="mt-2 flex items-center gap-1.5 text-[11px] text-ink-600">
                    <Clock size={13} aria-hidden="true" />
                    {t('floodRisk.updatedAt', { time: formatTime(updatedAt, language) })}
                  </p>
                ) : null}

                {isAllFallback ? (
                  <p className="mt-2 rounded-xl border border-amber-600/30 bg-amber-600/10 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
                    {t('floodRisk.sourceAllFallback')}
                  </p>
                ) : isPartialLive ? (
                  <p className="mt-2 rounded-xl border border-amber-600/30 bg-amber-600/10 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
                    {t('floodRisk.sourcePartial', { fallback: fallbackCount })}
                  </p>
                ) : null}

                <p className="mt-2 text-[11px] leading-relaxed text-ink-600">
                  {t('floodRisk.cacheNote')}
                </p>
              </section>

              <section aria-labelledby="flood-risk-legend-title" className="glass-card p-4 sm:p-5">
                <p
                  id="flood-risk-legend-title"
                  className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink-600"
                >
                  {t('floodRisk.legendTitle')}
                </p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
                  {t('floodRisk.legendHint')}
                </p>
                <ul className="mt-3 grid grid-cols-1 gap-1.5 min-[380px]:grid-cols-2 lg:grid-cols-1">
                  {['low', 'moderate', 'high', 'critical'].map((key) => {
                    const tone = DISTRICT_RISK_TONES[key]
                    return (
                      <li
                        key={key}
                        className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs text-ink-800 ${tone.soft}`}
                      >
                        <span className="flex min-w-0 items-center gap-2 font-semibold">
                          <span
                            className="h-3.5 w-3.5 shrink-0 rounded-md border border-ink-950/10"
                            style={{ backgroundColor: tone.hex }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{t(`floodRisk.legend.${key}`)}</span>
                        </span>
                        <span className="rounded-full border border-ink-950/15 bg-white/80 px-2 py-0.5 text-[10px] font-bold text-ink-900">
                          {counts[key]}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </section>

              <section aria-labelledby="flood-risk-districts-title" className="glass-card p-4 sm:p-5">
                <div className="flex items-baseline justify-between gap-2">
                  <p
                    id="flood-risk-districts-title"
                    className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink-600"
                  >
                    {t('floodRisk.districtsTitle', { count: districts.length })}
                  </p>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
                  {t('floodRisk.districtsHint')}
                </p>

                {hasData ? (
                  <div className="mt-3 max-h-[430px] space-y-1.5 overflow-y-auto pr-1">
                    {sortedDistricts.map((district) => {
                      const riskKey = DISTRICT_RISK_TONES[district?.risk?.level_key]
                        ? district.risk.level_key
                        : 'low'
                      const tone = DISTRICT_RISK_TONES[riskKey]
                      const name = districtName(district, language)
                      const isActive = activeId === district.id
                      return (
                        <button
                          key={district.id}
                          type="button"
                          onClick={() => handleDistrictSelect(district.id)}
                          aria-label={t('floodRisk.district.openAria', {
                            name,
                            level: t(`floodRisk.levels.${riskKey}`),
                          })}
                          className={`flex min-h-[56px] w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition ${
                            isActive
                              ? 'border-brand-700/55 bg-brand-600/[0.07]'
                              : 'border-ink-950/[0.08] bg-white/65 hover:border-brand-600/35 hover:bg-white'
                          }`}
                        >
                          <span
                            className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white"
                            style={{ backgroundColor: tone.hex }}
                            aria-hidden="true"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="truncate text-sm font-semibold text-ink-950">
                                {name}
                              </span>
                              <RiskBadge levelKey={riskKey} />
                              {district.is_live !== true ? (
                                <span className="text-[10px] font-semibold text-amber-800">
                                  {t('floodRisk.district.fallback')}
                                </span>
                              ) : null}
                            </span>
                            <span className="mt-1 block text-[11px] leading-snug text-ink-600">
                              {t('floodRisk.district.rainLast', {
                                value: Number(district.rainfall?.last_24h_mm || 0).toFixed(1),
                              })}{' '}
                              ·{' '}
                              {t('floodRisk.district.rainNext', {
                                value: Number(district.rainfall?.next_24h_mm || 0).toFixed(1),
                              })}
                            </span>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <p className="mt-3 flex items-center gap-2 text-xs text-ink-600">
                    {busy ? (
                      <>
                        <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                        {t('floodRisk.loading')}
                      </>
                    ) : (
                      t('floodRisk.list.noData')
                    )}
                  </p>
                )}
              </section>

              <section className="rounded-2xl border border-ink-950/10 bg-white/70 px-3.5 py-3">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-ink-700">
                  <Info size={14} aria-hidden="true" />
                  {t('floodRisk.disclaimerTitle')}
                </p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
                  {t('floodRisk.disclaimerBody')}
                </p>
                <a
                  href={attributionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t('floodRisk.attributionAria')}
                  className="link-accent mt-1 inline-flex min-h-[44px] items-center gap-1 text-[11px]"
                >
                  {t('floodRisk.attribution')}
                  <ArrowUpRight size={13} aria-hidden="true" />
                </a>
              </section>

              <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 lg:grid-cols-1">
                <Link to="/map" className="btn btn-secondary w-full px-4 text-sm">
                  <MapPinIcon />
                  {t('floodRisk.openLocalMap')}
                </Link>
                <Link
                  to="/dashboard"
                  className="btn btn-ghost w-full border border-ink-950/10 px-4 text-sm"
                >
                  <ArrowLeft size={16} aria-hidden="true" />
                  {t('floodRisk.openDashboard')}
                </Link>
              </div>
            </aside>
          </div>
        </>
      )}
    </div>
  )
}

function MapPinIcon() {
  return <LocateFixed size={16} aria-hidden="true" />
}
