import {
  Clock,
  CloudRain,
  Droplets,
  Info,
  Radio,
  RefreshCw,
  Thermometer,
} from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'
import useLiveWeather from '../../hooks/useLiveWeather'
import { formatTime, metric } from '../../utils/format'
import LiveDataBadge from '../weather/LiveDataBadge'

/**
 * Compact live-weather strip for the public landing page.
 *
 * It calls GET /api/weather/live without coordinates, so the backend uses its
 * default zone: Bhagalpur's Ganga riverside ward. Live Open-Meteo temperature,
 * rainfall and humidity are shown with source and freshness badges.
 */
export default function LiveWeatherStrip() {
  const { t, language } = useLanguage()
  const { live, loading, refreshing, error, refresh } = useLiveWeather({ useDefault: true })

  const current = live?.current
  const rainfall = live?.rainfall
  const isLive = live?.is_live === true
  const cached = isLive && live?.cache?.hit === true
  const areaLabel = live?.location?.is_default
    ? t('landing.liveWeather.defaultZone')
    : live?.location?.area_name || t('landing.liveWeather.defaultZone')

  const temperature =
    current?.temperature_c !== null && current?.temperature_c !== undefined
      ? `${Math.round(Number(current.temperature_c))}°C`
      : '—'
  const last24 = metric(rainfall?.last_24h_mm, 1)
  const next24 = metric(rainfall?.next_24h_mm, 1)
  const humidity =
    current?.humidity_pct !== null && current?.humidity_pct !== undefined
      ? `${Math.round(Number(current.humidity_pct))}%`
      : '—'

  return (
    <section
      id="live-weather-strip"
      aria-label={t('landing.liveWeather.eyebrow')}
      aria-busy={loading && !live ? 'true' : undefined}
      className="glass-card relative mb-5 overflow-hidden p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-800">
            <Radio size={13} aria-hidden="true" />
            {t('landing.liveWeather.eyebrow')}
          </span>
          <LiveDataBadge isLive={isLive} cached={cached} loading={loading && !live} />
          <p className="min-w-0 text-sm font-semibold leading-snug text-ink-950">
            {live
              ? t('landing.liveWeather.title', { area: areaLabel })
              : loading
                ? t('landing.liveWeather.loading')
                : t('landing.liveWeather.error')}
          </p>
        </div>
        {live ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] text-ink-600">
            <Clock size={12} aria-hidden="true" />
            {t('landing.liveWeather.updatedAt', { time: formatTime(live.fetched_at, language) })}
          </span>
        ) : null}
      </div>

      {live ? (
        <>
          <dl className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2.5">
            <div className="flex items-baseline gap-2">
              <dt className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-600">
                <Thermometer size={13} className="text-brand-700" aria-hidden="true" />
                {t('landing.liveWeather.temperature')}
              </dt>
              <dd className="font-display text-base font-bold leading-none text-ink-950">
                {temperature}
              </dd>
            </div>
            <div className="flex items-baseline gap-2">
              <dt className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-600">
                <CloudRain size={13} className="text-blue-700" aria-hidden="true" />
                {t('landing.liveWeather.rainLast24')}
              </dt>
              <dd className="font-display text-base font-bold leading-none text-ink-950">
                {last24 !== null ? t('weather.mm', { value: last24 }) : '—'}
              </dd>
            </div>
            <div className="flex items-baseline gap-2">
              <dt className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-600">
                <CloudRain size={13} className="text-blue-700" aria-hidden="true" />
                {t('landing.liveWeather.rainNext24')}
              </dt>
              <dd className="font-display text-base font-bold leading-none text-ink-950">
                {next24 !== null ? t('weather.mm', { value: next24 }) : '—'}
              </dd>
            </div>
            <div className="flex items-baseline gap-2">
              <dt className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-600">
                <Droplets size={13} className="text-sky-700" aria-hidden="true" />
                {t('landing.liveWeather.humidity')}
              </dt>
              <dd className="font-display text-base font-bold leading-none text-ink-950">
                {humidity}
              </dd>
            </div>
          </dl>
          <p className="mt-2.5 flex items-start gap-2 text-[11px] leading-relaxed text-ink-600">
            <Info size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              {isLive
                ? cached
                  ? t('landing.liveWeather.cached')
                  : t('landing.liveWeather.note')
                : t('landing.liveWeather.fallback')}
            </span>
          </p>
          {error ? (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
              <p
                role="status"
                className="flex items-start gap-2 text-xs leading-relaxed text-amber-800"
              >
                <Info size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{t('weather.liveData.staleRefreshNote')}</span>
              </p>
              <button
                type="button"
                onClick={refresh}
                disabled={refreshing}
                className="btn btn-secondary min-h-[44px] shrink-0 px-3 py-2 text-xs"
              >
                <RefreshCw
                  size={13}
                  className={refreshing ? 'animate-spin' : undefined}
                  aria-hidden="true"
                />
                {refreshing ? t('weather.refreshing') : t('weather.retry')}
              </button>
            </div>
          ) : null}
        </>
      ) : error ? (
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="flex items-start gap-2 text-xs leading-relaxed text-amber-800">
            <Info size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{t('landing.liveWeather.error')}</span>
          </p>
          <button
            type="button"
            onClick={refresh}
            disabled={refreshing}
            className="btn btn-secondary min-h-[44px] shrink-0 px-3 py-2 text-xs"
          >
            <RefreshCw
              size={13}
              className={refreshing ? 'animate-spin' : undefined}
              aria-hidden="true"
            />
            {refreshing ? t('weather.refreshing') : t('weather.retry')}
          </button>
        </div>
      ) : null}
    </section>
  )
}
