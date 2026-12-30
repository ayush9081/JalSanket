import { CloudOff, FlaskConical, Radio, ShieldAlert, Sparkles } from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'

const BASE =
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none'

/**
 * Transparent badges for where the numbers and words on the page came from:
 * live vs fallback weather, sample data, AI vs rule-based analysis, prototype.
 */
export default function DataSourceBadges({ weather, analysis, className = '' }) {
  const { t } = useLanguage()
  const live = weather?.data_source === 'live_open_meteo'
  const ai = analysis?.source_label === 'ai_generated'

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      {weather ? (
        <span
          className={`${BASE} ${
            live
              ? 'border-emerald-600/30 bg-emerald-600/10 text-emerald-800'
              : 'border-amber-600/35 bg-amber-600/10 text-amber-800'
          }`}
        >
          {live ? (
            <Radio size={12} aria-hidden="true" />
          ) : (
            <CloudOff size={12} aria-hidden="true" />
          )}
          {live ? t('weather.source.live') : t('weather.source.fallback')}
        </span>
      ) : null}
      {weather ? (
        <span className={`${BASE} border-indigo-600/30 bg-indigo-600/10 text-indigo-800`}>
          <FlaskConical size={12} aria-hidden="true" />
          {t('weather.source.sampleBadge')}
        </span>
      ) : null}
      {analysis ? (
        <span className={`${BASE} border-violet-600/30 bg-violet-600/10 text-violet-800`}>
          <Sparkles size={12} aria-hidden="true" />
          {ai ? t('ai.source.aiShort') : t('ai.source.ruleShort')}
        </span>
      ) : null}
      <span className={`${BASE} border-rose-600/25 bg-rose-600/[0.07] text-rose-800`}>
        <ShieldAlert size={12} aria-hidden="true" />
        {t('weather.source.prototypeBadge')}
      </span>
    </div>
  )
}
