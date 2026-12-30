import { Link } from 'react-router-dom'
import { Map as MapIcon, Waves } from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'

const BASE =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition duration-200'
const ACTIVE =
  'border-brand-700/45 bg-brand-600/10 text-brand-800 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.75)]'
const INACTIVE =
  'border-transparent text-ink-700 hover:border-ink-950/10 hover:bg-white hover:text-ink-950'

/** Segmented navigation between the local flood map and the Bihar risk map. */
export default function FloodMapTabs({ active = 'local' }) {
  const { t } = useLanguage()
  const isLocal = active === 'local'

  return (
    <div
      role="group"
      aria-label={t('floodRisk.tabs.label')}
      className="mt-4 inline-flex max-w-full flex-wrap items-center gap-1 rounded-[22px] border border-ink-950/10 bg-white/70 p-1 backdrop-blur"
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
