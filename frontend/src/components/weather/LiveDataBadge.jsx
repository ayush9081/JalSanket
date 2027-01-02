import { Clock, CloudOff, Loader2, Radio } from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'

const BASE =
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none'

/**
 * Explicit source pill for live-weather cards fed by GET /api/weather/live:
 * - green "Live Data" when Open-Meteo answered with a fresh fetch
 * - blue "Cached data" when that live answer came from the in-process cache
 * - amber "Fallback estimate" / "Partly live" for fallback or mixed payloads
 * - neutral loading state
 */
export default function LiveDataBadge({
  isLive = false,
  cached = false,
  partial = false,
  loading = false,
  className = '',
}) {
  const { t } = useLanguage()

  if (loading) {
    return (
      <span
        className={`${BASE} border-ink-950/15 bg-white/80 text-ink-700 ${className}`}
        data-live-state="loading"
      >
        <Loader2 size={12} className="animate-spin" aria-hidden="true" />
        {t('weather.liveData.loadingBadge')}
      </span>
    )
  }

  if (isLive && cached) {
    return (
      <span
        className={`${BASE} border-sky-600/35 bg-sky-600/10 text-sky-800 ${className}`}
        data-live-state="cached"
      >
        <Clock size={12} aria-hidden="true" />
        {t('weather.liveData.cachedBadge')}
      </span>
    )
  }

  if (isLive) {
    return (
      <span
        className={`${BASE} border-emerald-600/35 bg-emerald-600/10 text-emerald-800 ${className}`}
        data-live-state="live"
      >
        <Radio size={12} aria-hidden="true" />
        {t('weather.liveData.badge')}
      </span>
    )
  }

  if (partial) {
    return (
      <span
        className={`${BASE} border-amber-600/35 bg-amber-500/10 text-amber-800 ${className}`}
        data-live-state="partial"
      >
        <Radio size={12} aria-hidden="true" />
        {t('weather.liveData.partialBadge')}
      </span>
    )
  }

  return (
    <span
      className={`${BASE} border-amber-600/35 bg-amber-600/10 text-amber-800 ${className}`}
      data-live-state="fallback"
    >
      <CloudOff size={12} aria-hidden="true" />
      {t('weather.liveData.fallbackBadge')}
    </span>
  )
}
