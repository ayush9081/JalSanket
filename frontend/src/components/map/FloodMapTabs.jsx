import { Link } from 'react-router-dom'
import { Map as MapIcon, Waves } from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'

const BASE =
  'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600/70 focus-visible:ring-offset-2 focus-visible:ring-offset-paper sm:gap-2 sm:px-4'
const ACTIVE =
  'border-white/50 bg-[#e6ebf2] text-brand-800 shadow-[inset_4px_4px_8px_rgba(163,177,198,0.48),inset_-4px_-4px_8px_rgba(255,255,255,0.85)]'
const INACTIVE =
  'border-transparent text-ink-700 hover:border-white/60 hover:bg-[#e6ebf2] hover:text-ink-950 hover:shadow-[4px_4px_10px_rgba(163,177,198,0.42),-4px_-4px_10px_rgba(255,255,255,0.85)]'

/** Segmented navigation between the local flood map and the Bihar risk map. */
export default function FloodMapTabs({ active = 'local', className = 'mt-4' }) {
  const { t } = useLanguage()
  const isLocal = active === 'local'

  return (
    <div
      role="group"
      aria-label={t('floodRisk.tabs.label')}
      className={`neu-inset ${className} inline-flex max-w-full flex-wrap items-center gap-1 rounded-[22px] p-1`}
    >
      <Link
        to="/map"
        aria-current={isLocal ? 'page' : undefined}
        className={`${BASE} ${isLocal ? ACTIVE : INACTIVE}`}
      >
        <MapIcon size={15} aria-hidden="true" />
        {t('floodRisk.tabs.local')}
      </Link>
      <Link
        to="/flood-risk"
        aria-current={!isLocal ? 'page' : undefined}
        className={`${BASE} ${!isLocal ? ACTIVE : INACTIVE}`}
      >
        <Waves size={15} aria-hidden="true" />
        {t('floodRisk.tabs.risk')}
      </Link>
    </div>
  )
}
