import { useId, useState } from 'react'
import {
  ChevronDown,
  Clock,
  CloudOff,
  Droplets,
  Globe2,
  Info,
  Loader2,
  Radio,
  RefreshCw,
  Waves,
} from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'
import useWaterContext from '../../hooks/useWaterContext'

const BADGE_BASE =
  'inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-bold uppercase leading-none tracking-wider'

const BADGE_TONES = {
  live: 'border-emerald-600/35 bg-emerald-600/10 text-emerald-800',
  cached: 'border-sky-600/35 bg-sky-600/10 text-sky-800',
  inland: 'border-sky-600/30 bg-sky-600/10 text-sky-800',
  neutral: 'border-ink-950/15 bg-white/80 text-ink-700',
  unavailable: 'border-amber-600/35 bg-amber-600/10 text-amber-800',
  loading: 'border-ink-950/15 bg-white/80 text-ink-700',
}

function WaterBadge({ tone = 'neutral', state, loading = false, icon: Icon, children }) {
  const IconComponent = loading ? Loader2 : Icon
  return (
    <span
      className={`${BADGE_BASE} ${BADGE_TONES[tone] || BADGE_TONES.neutral}`}
      data-water-badge={state}
    >
      {IconComponent ? (
        <IconComponent
          size={11}
          className={loading ? 'animate-spin' : undefined}
          aria-hidden="true"
        />
      ) : null}
      {children}
    </span>
  )
}

function formatNumber(value, digits = 2) {
  if (value === null || value === undefined || value === '') return '—'
  const number = Number(value)
  if (!Number.isFinite(number)) return '—'
  return number.toLocaleString('en-IN', {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  })
}

function formatDayLabel(value, language) {
  if (!value) return '—'
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  try {
    return new Intl.DateTimeFormat(language === 'hi' ? 'hi-IN' : 'en-IN', {
      day: 'numeric',
      month: 'short',
    }).format(date)
  } catch {
    return value
  }
}

function formatStamp(value) {
  if (!value) return '—'
  const text = String(value)
  const datePart = text.slice(0, 10)
  const timePart = text.includes('T') ? text.slice(11, 16) : ''
  if (!timePart) return datePart
  return `${datePart} ${timePart}`
}

/**
 * River discharge and coastal / sea-level context cards (Feature 4).
 *
 * - River card: modelled daily river discharge from the Open-Meteo Flood API
 *   via GET /api/water/river, clearly labelled as modelled (never an official
 *   gauge reading). On upstream failure it shows an explicit unavailable
 *   state and a retry button instead of invented numbers.
 * - Coastal card: for coastal points only, modelled sea level / wave values
 *   from the Open-Meteo Marine API via GET /api/water/coastal. Inland points
 *   (e.g. Patna, Bhagalpur) show "Inland — sea-level not applicable" with the
 *   approximate distance to the coast, never sea-level numbers.
 */
export default function WaterContextCards({
  areaLabel = '',
  elevationM = null,
  compact = false,
  collapsible = false,
  className = '',
}) {
  const { t, language } = useLanguage()
  const [openContext, setOpenContext] = useState(false)
  const contextBodyId = useId()
  const {
    river,
    coastal,
    loading,
    refreshing,
    riverError,
    coastalError,
    refresh,
  } = useWaterContext()

  const riverShowLoading = loading && !river
  const riverLive = !riverShowLoading && !riverError && river?.is_live === true
  const riverCached = riverLive && river?.cache?.hit === true
  const riverState = riverShowLoading
    ? 'loading'
    : riverError
      ? 'error'
      : riverLive
        ? 'live'
        : 'unavailable'

  const coastalShowLoading = loading && !coastal
  const coastalLive = !coastalShowLoading && !coastalError && coastal?.is_live === true
  const coastalCached = coastalLive && coastal?.cache?.hit === true
  const coastalInland =
    !coastalShowLoading && !coastalError && coastal?.status === 'inland'
  const coastalOutside =
    !coastalShowLoading && !coastalError && coastal?.status === 'outside_coverage'
  const coastalState = coastalShowLoading
    ? 'loading'
    : coastalError
      ? 'error'
      : coastalLive
        ? 'live'
        : coastalInland
          ? 'inland'
          : coastalOutside
            ? 'not-applicable'
            : 'unavailable'

  const showElevation =
    elevationM !== null &&
    elevationM !== undefined &&
    elevationM !== '' &&
    Number.isFinite(Number(elevationM))

  const cardPadding = compact ? 'p-3.5' : 'p-4'

  const riverSummary = riverShowLoading
    ? t('water.loadingBadge')
    : riverError || !riverLive
      ? t('water.unavailableBadge')
      : `${formatNumber(river.today?.river_discharge_m3s, 2)} ${river.unit || 'm³/s'}`
  const coastalSummary = coastalShowLoading
    ? t('water.loadingBadge')
    : coastalError || coastalState === 'error'
      ? t('water.unavailableBadge')
      : coastalLive
        ? `${formatNumber(coastal.sea_level_height_msl_m, 2)} m`
        : coastalInland
          ? t('water.coastal.inlandBadge')
          : coastalOutside
            ? t('water.coastal.notApplicableBadge')
            : t('water.unavailableBadge')
  const contextSummary = `${riverSummary} · ${coastalSummary}`

  const retryButton = (
    <button
      type="button"
      onClick={refresh}
      disabled={refreshing}
      className="btn btn-secondary mt-2.5 min-h-[44px] px-3 py-2 text-xs"
    >
      <RefreshCw
        size={13}
        className={refreshing ? 'animate-spin' : undefined}
        aria-hidden="true"
      />
      {refreshing ? t('water.refreshing') : t('water.retry')}
    </button>
  )

  const riverBadge = riverShowLoading ? (
    <WaterBadge tone="loading" state="loading" loading>
      {t('water.loadingBadge')}
    </WaterBadge>
  ) : riverError ? (
    <WaterBadge tone="unavailable" state="error" icon={CloudOff}>
      {t('water.unavailableBadge')}
    </WaterBadge>
  ) : riverLive && riverCached ? (
    <WaterBadge tone="cached" state="cached" icon={Clock}>
      {t('water.cachedBadge')}
    </WaterBadge>
  ) : riverLive ? (
    <WaterBadge tone="live" state="live" icon={Radio}>
      {t('water.liveBadge')}
    </WaterBadge>
  ) : (
    <WaterBadge tone="unavailable" state="unavailable" icon={CloudOff}>
      {t('water.unavailableBadge')}
    </WaterBadge>
  )

  const coastalBadge = coastalShowLoading ? (
    <WaterBadge tone="loading" state="loading" loading>
      {t('water.loadingBadge')}
    </WaterBadge>
  ) : coastalError ? (
    <WaterBadge tone="unavailable" state="error" icon={CloudOff}>
      {t('water.unavailableBadge')}
    </WaterBadge>
  ) : coastalLive && coastalCached ? (
    <WaterBadge tone="cached" state="cached" icon={Clock}>
      {t('water.cachedBadge')}
    </WaterBadge>
  ) : coastalLive ? (
    <WaterBadge tone="live" state="live" icon={Radio}>
      {t('water.liveBadge')}
    </WaterBadge>
  ) : coastalInland ? (
    <WaterBadge tone="inland" state="inland" icon={Waves}>
      {t('water.coastal.inlandBadge')}
    </WaterBadge>
  ) : coastalOutside ? (
    <WaterBadge tone="neutral" state="not-applicable" icon={Info}>
      {t('water.coastal.notApplicableBadge')}
    </WaterBadge>
  ) : (
    <WaterBadge tone="unavailable" state="unavailable" icon={CloudOff}>
      {t('water.unavailableBadge')}
    </WaterBadge>
  )

  return (
    <div className={className} data-water-context="true">
      {collapsible ? (
        <button
          type="button"
          onClick={() => setOpenContext((open) => !open)}
          aria-expanded={openContext}
          aria-controls={contextBodyId}
          className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg text-left sm:hidden"
        >
          <span className="flex min-w-0 items-center gap-1 text-[9px] font-bold uppercase leading-snug tracking-[0.06em] text-ink-600">
            <Droplets size={12} className="shrink-0 text-cyan-700" aria-hidden="true" />
            <span className="truncate">{t('water.eyebrow')}</span>
          </span>
          <span className="flex shrink-0 items-center gap-0.5">
            <span className="whitespace-nowrap text-[10px] font-semibold text-ink-800">
              {contextSummary}
            </span>
            <ChevronDown
              size={14}
              className={`shrink-0 text-ink-600 transition-transform ${openContext ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </span>
        </button>
      ) : null}
      <div
        className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 ${
          collapsible ? 'hidden sm:flex' : ''
        }`}
      >
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase leading-snug tracking-[0.16em] text-ink-600">
          <Droplets size={13} className="shrink-0 text-cyan-700" aria-hidden="true" />
          {t('water.eyebrow')}
        </p>
        {!compact && areaLabel ? (
          <p className="text-[11px] text-ink-600">
            {t('water.subtitle', { area: areaLabel })}
          </p>
        ) : null}
      </div>

      <div
        id={collapsible ? contextBodyId : undefined}
        className={`mt-2.5 grid gap-3 ${compact ? '' : 'sm:grid-cols-2'} ${
          collapsible ? (openContext ? 'grid' : 'hidden sm:grid') : ''
        }`}
      >
        {/* River discharge card */}
        <article
          className={`rounded-xl border border-ink-950/[0.08] bg-white/70 ${cardPadding}`}
          data-water-card="river"
          data-water-state={riverState}
          data-water-cached={riverCached ? 'true' : 'false'}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase leading-snug tracking-[0.14em] text-ink-600">
              <Waves size={13} className="shrink-0 text-cyan-700" aria-hidden="true" />
              {t('water.river.title')}
            </p>
            {riverBadge}
          </div>

          {riverShowLoading ? (
            <div className="mt-3 animate-pulse" aria-live="polite">
              <div className="h-2.5 w-24 rounded bg-ink-950/[0.06]" />
              <div className="mt-2 h-7 w-28 rounded bg-ink-950/[0.06]" />
              <div className="mt-3 h-2.5 w-40 rounded bg-ink-950/[0.06]" />
              <span className="sr-only">{t('water.loading')}</span>
            </div>
          ) : riverError ? (
            <div className="mt-2.5">
              <p className="text-sm font-semibold leading-snug text-amber-900">
                {t('water.river.errorTitle')}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink-600">
                {t('water.errorText')}
              </p>
              {retryButton}
            </div>
          ) : riverLive ? (
            <>
              <p className="mt-2.5 text-[11px] text-ink-600">
                {t('water.river.todayLabel')}
              </p>
              <p className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 font-display text-2xl font-bold leading-none text-ink-950">
                <span>{formatNumber(river.today?.river_discharge_m3s, 2)}</span>
                <span className="text-xs font-semibold text-ink-700">
                  {river.unit || 'm³/s'}
                </span>
                {river.today?.date ? (
                  <span className="text-[11px] font-medium text-ink-600">
                    · {formatDayLabel(river.today.date, language)}
                  </span>
                ) : null}
              </p>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg border border-ink-950/[0.06] bg-white/70 px-2.5 py-2">
                  <dt className="text-[10px] leading-snug text-ink-600">
                    {t('water.river.peakLabel')}
                  </dt>
                  <dd className="mt-0.5 font-semibold leading-snug text-ink-950">
                    {river.peak_discharge_m3s !== null &&
                    river.peak_discharge_m3s !== undefined
                      ? t('water.river.peakValue', {
                          value: formatNumber(river.peak_discharge_m3s, 2),
                          unit: river.unit || 'm³/s',
                          date: formatDayLabel(river.peak_date, language),
                        })
                      : '—'}
                  </dd>
                </div>
                <div className="rounded-lg border border-ink-950/[0.06] bg-white/70 px-2.5 py-2">
                  <dt className="text-[10px] leading-snug text-ink-600">
                    {t('water.river.forecastLabel')}
                  </dt>
                  <dd className="mt-0.5 font-semibold leading-snug text-ink-950">
                    {t('water.river.daysValue', {
                      days: Array.isArray(river.daily) ? river.daily.length : 0,
                    })}
                  </dd>
                </div>
              </dl>
              <p className="mt-2 flex items-center gap-1.5 text-[10px] text-ink-600">
                {riverCached ? (
                  <Clock size={11} className="shrink-0 text-sky-700" aria-hidden="true" />
                ) : (
                  <Radio size={11} className="shrink-0 text-emerald-700" aria-hidden="true" />
                )}
                {t('water.river.source')}
              </p>
              {riverCached ? (
                <p className="mt-1.5 flex items-start gap-1.5 rounded-lg border border-sky-600/20 bg-sky-600/[0.06] px-2.5 py-1.5 text-[11px] leading-relaxed text-sky-900">
                  <Clock size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>
                    {typeof river.cache?.age_seconds === 'number'
                      ? `${t('water.cachedAt', {
                          minutes: Math.max(1, Math.round(river.cache.age_seconds / 60)),
                        })} · `
                      : ''}
                    {t('water.cachedNote')}
                  </span>
                </p>
              ) : null}
              <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
                {t('water.river.note')}
              </p>
            </>
          ) : (
            <div className="mt-2.5">
              <p className="text-sm font-semibold leading-snug text-amber-900">
                {t('water.river.unavailableTitle')}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink-600">
                {t('water.river.unavailableText')}
              </p>
              {retryButton}
              <p className="mt-2 text-[11px] leading-relaxed text-ink-600">
                {t('water.river.note')}
              </p>
            </div>
          )}
        </article>

        {/* Coastal / sea-level card */}
        <article
          className={`rounded-xl border border-ink-950/[0.08] bg-white/70 ${cardPadding}`}
          data-water-card="coastal"
          data-water-state={coastalState}
          data-water-cached={coastalCached ? 'true' : 'false'}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase leading-snug tracking-[0.14em] text-ink-600">
              <Globe2 size={13} className="shrink-0 text-sky-700" aria-hidden="true" />
              {t('water.coastal.title')}
            </p>
            {coastalBadge}
          </div>

          {coastalShowLoading ? (
            <div className="mt-3 animate-pulse" aria-live="polite">
              <div className="h-2.5 w-32 rounded bg-ink-950/[0.06]" />
              <div className="mt-2 h-5 w-44 rounded bg-ink-950/[0.06]" />
              <div className="mt-3 h-2.5 w-36 rounded bg-ink-950/[0.06]" />
              <span className="sr-only">{t('water.loading')}</span>
            </div>
          ) : coastalError ? (
            <div className="mt-2.5">
              <p className="text-sm font-semibold leading-snug text-amber-900">
                {t('water.coastal.errorTitle')}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink-600">
                {t('water.errorText')}
              </p>
              {retryButton}
            </div>
          ) : coastalInland ? (
            <div className="mt-2.5">
              <p className="flex items-start gap-2 text-sm font-semibold leading-snug text-sky-950">
                <Info size={15} className="mt-0.5 shrink-0 text-sky-700" aria-hidden="true" />
                {t('water.coastal.inlandTitle')}
              </p>
              <p className="mt-1.5 text-xs font-semibold leading-relaxed text-ink-800">
                {t('water.coastal.inlandDistance', {
                  distance: formatNumber(coastal.distance_to_coast_km, 0),
                })}
                {showElevation
                  ? ` · ${t('water.coastal.gridElevation', {
                      value: formatNumber(elevationM, 0),
                    })}`
                  : ''}
              </p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
                {t('water.coastal.inlandNote')}
              </p>
            </div>
          ) : coastalOutside ? (
            <div className="mt-2.5">
              <p className="text-sm font-semibold leading-snug text-ink-900">
                {t('water.coastal.outsideTitle')}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-ink-600">
                {t('water.coastal.outsideNote')}
              </p>
            </div>
          ) : coastalLive ? (
            <>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg border border-ink-950/[0.06] bg-white/70 px-2.5 py-2">
                  <dt className="text-[10px] leading-snug text-ink-600">
                    {t('water.coastal.seaLevelLabel')}
                  </dt>
                  <dd className="mt-0.5 font-semibold leading-snug text-ink-950">
                    {formatNumber(coastal.sea_level_height_msl_m, 2)} m
                  </dd>
                </div>
                <div className="rounded-lg border border-ink-950/[0.06] bg-white/70 px-2.5 py-2">
                  <dt className="text-[10px] leading-snug text-ink-600">
                    {t('water.coastal.waveHeightLabel')}
                  </dt>
                  <dd className="mt-0.5 font-semibold leading-snug text-ink-950">
                    {formatNumber(coastal.wave_height_m, 2)} m
                  </dd>
                </div>
                <div className="rounded-lg border border-ink-950/[0.06] bg-white/70 px-2.5 py-2">
                  <dt className="text-[10px] leading-snug text-ink-600">
                    {t('water.coastal.wavePeriodLabel')}
                  </dt>
                  <dd className="mt-0.5 font-semibold leading-snug text-ink-950">
                    {formatNumber(coastal.wave_period_s, 1)} s
                  </dd>
                </div>
                <div className="rounded-lg border border-ink-950/[0.06] bg-white/70 px-2.5 py-2">
                  <dt className="text-[10px] leading-snug text-ink-600">
                    {t('water.coastal.waveDirectionLabel')}
                  </dt>
                  <dd className="mt-0.5 font-semibold leading-snug text-ink-950">
                    {coastal.wave_direction_deg !== null &&
                    coastal.wave_direction_deg !== undefined
                      ? `${formatNumber(coastal.wave_direction_deg, 0)}°`
                      : '—'}
                  </dd>
                </div>
              </dl>
              <p className="mt-2 text-[11px] text-ink-600">
                {t('water.coastal.observedAt', {
                  time: formatStamp(coastal.observed_at),
                })}
              </p>
              {coastalCached ? (
                <p className="mt-1.5 flex items-start gap-1.5 rounded-lg border border-sky-600/20 bg-sky-600/[0.06] px-2.5 py-1.5 text-[11px] leading-relaxed text-sky-900">
                  <Clock size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>
                    {typeof coastal.cache?.age_seconds === 'number'
                      ? `${t('water.cachedAt', {
                          minutes: Math.max(1, Math.round(coastal.cache.age_seconds / 60)),
                        })} · `
                      : ''}
                    {t('water.cachedNote')}
                  </span>
                </p>
              ) : null}
              <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
                {t('water.coastal.liveNote')}
              </p>
            </>
          ) : (
            <div className="mt-2.5">
              <p className="text-sm font-semibold leading-snug text-amber-900">
                {t('water.coastal.unavailableTitle')}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink-600">
                {t('water.coastal.unavailableText')}
              </p>
              {retryButton}
            </div>
          )}
        </article>
      </div>
    </div>
  )
}
