import { Link } from 'react-router-dom'
import { ArrowLeft, ChevronRight, Clock3, Info, LockKeyhole, ShieldCheck } from 'lucide-react'
import { MODULE_TONES, getModule } from '../config/modules'
import { useLanguage } from '../context/LanguageContext'

/**
 * Honest placeholder shown on protected module routes (/map, /alerts, ...)
 * until each real module is built in a later phase.
 */
export default function ModulePlaceholderPage({ moduleKey }) {
  const { t } = useLanguage()
  const moduleInfo = getModule(moduleKey)
  if (!moduleInfo) return null

  const Icon = moduleInfo.icon
  const title = t(`modules.${moduleKey}.title`)
  const phase = t(`modules.${moduleKey}.phase`)

  return (
    <div className="section-shell py-8 sm:py-10 lg:py-12">
      <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-1.5 text-xs text-ink-600">
        <Link
          to="/dashboard"
          className="inline-flex min-h-[36px] items-center rounded px-1 font-medium text-ink-600 transition hover:text-brand-700"
        >
          {t('placeholder.breadcrumbDashboard')}
        </Link>
        <ChevronRight size={13} aria-hidden="true" />
        <span className="font-semibold text-ink-700">{title}</span>
      </nav>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr] lg:gap-8">
        <section className="glass-panel p-6 sm:p-8 lg:p-10">
          <div className="flex flex-wrap items-center gap-3">
            <span className={`icon-tile h-14 w-14 rounded-2xl ${MODULE_TONES[moduleInfo.tone]}`}>
              <Icon size={26} aria-hidden="true" />
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-600/20 bg-brand-600/[0.07] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-brand-700">
              <LockKeyhole size={11} aria-hidden="true" />
              {t('placeholder.badge')}
            </span>
          </div>

          <p className="mt-6 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-700/80">
            {t('placeholder.eyebrow')}
          </p>
          <h1 className="mt-2 font-display text-2xl font-bold leading-tight tracking-tight text-ink-950 sm:text-3xl lg:text-4xl">
            {title}
          </h1>
          <p className="mt-3 font-display text-base font-semibold text-brand-800 sm:text-lg">
            {t('placeholder.title')}
          </p>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-700/90">
            {t(`modules.${moduleKey}.description`)}
          </p>
          <p className="mt-3 text-sm leading-relaxed text-ink-600">
            {t('placeholder.description', { module: title })}
          </p>

          <div className="mt-8 rounded-2xl border border-ink-950/10 bg-white/70 p-5">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-ink-600">
              <Info size={14} className="text-brand-700" aria-hidden="true" />
              {t('placeholder.expectTitle')}
            </div>
            <p className="mt-3 text-sm leading-relaxed text-ink-700">
              {t(`modules.${moduleKey}.expect`)}
            </p>
            <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-600">
              <Clock3 size={14} aria-hidden="true" />
              <span>{t('placeholder.phaseLabel')}:</span>
              <span className="font-semibold text-brand-700">{phase}</span>
            </p>
          </div>

          <Link to="/dashboard" className="btn btn-primary mt-7 w-full sm:w-auto">
            <ArrowLeft size={17} aria-hidden="true" />
            {t('placeholder.backButton')}
          </Link>
        </section>

        <aside className="space-y-4">
          <div className="glass-card border-emerald-600/20 p-5 sm:p-6">
            <span className="icon-tile border-emerald-600/25 bg-emerald-600/10 text-emerald-700">
              <ShieldCheck size={19} aria-hidden="true" />
            </span>
            <p className="mt-4 font-display text-sm font-bold text-ink-950 sm:text-base">
              {t('footer.disclaimerTitle')}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-ink-600">
              {t('placeholder.honestNote')}
            </p>
          </div>

          <div className="glass-card p-5 sm:p-6">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink-600">
              {t('placeholder.phaseLabel')}
            </p>
            <div className="mt-3 flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-brand-600/25 bg-brand-600/10 text-brand-700">
                <Clock3 size={19} aria-hidden="true" />
              </span>
              <div>
                <p className="font-display text-lg font-bold text-ink-950">{phase}</p>
                <p className="text-xs text-ink-600">{t('common.plannedModule')}</p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
