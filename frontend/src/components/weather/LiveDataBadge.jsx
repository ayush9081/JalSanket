import { CloudOff, Loader2, Radio } from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'

const BASE =
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none'

/**
 * Explicit source pill for live-weather cards fed by GET /api/weather/live:
 * green "Live Data" when Open-Meteo answered, amber "Fallback estimate" when
 * the backend had to fall back, and a neutral loading state.
 */
export default function LiveDataBadge({
  isLive = false,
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
