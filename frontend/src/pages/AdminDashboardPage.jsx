import { Link } from 'react-router-dom'
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Database,
  Flag,
  Info,
  Layers,
  ListChecks,
  LockKeyhole,
  ShieldAlert,
  ShieldCheck,
  UserCog,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'

const STATS = [
  { key: 'Role', icon: ShieldCheck, tone: 'border-amber-600/25 bg-amber-600/10 text-amber-700' },
  { key: 'Phase', icon: Layers, tone: 'border-brand-600/25 bg-brand-600/10 text-brand-700' },
  { key: 'Queue', icon: ClipboardList, tone: 'border-blue-600/25 bg-blue-600/10 text-blue-700' },
  { key: 'Guard', icon: LockKeyhole, tone: 'border-emerald-600/25 bg-emerald-600/10 text-emerald-700' },
]

const TOOLS = [
  { key: 'tool1', icon: Flag, tone: 'border-rose-600/25 bg-rose-600/10 text-rose-700' },
  { key: 'tool2', icon: ShieldAlert, tone: 'border-amber-600/25 bg-amber-600/10 text-amber-700' },
  { key: 'tool3', icon: UserCog, tone: 'border-brand-600/25 bg-brand-600/10 text-brand-700' },
  { key: 'tool4', icon: Database, tone: 'border-blue-600/25 bg-blue-600/10 text-blue-700' },
]

const CHECKLIST = ['checklist1', 'checklist2', 'checklist3']

export default function AdminDashboardPage() {
  const { user } = useAuth()
  const { t } = useLanguage()

  if (!user) return null

  return (
    <div className="section-shell py-8 sm:py-10 lg:py-12">
      {/* Header */}
      <section className="glass-panel relative overflow-hidden p-5 sm:p-8 lg:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full bg-amber-600/[0.07] blur-[90px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full border border-amber-600/10"
        />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-3xl">
            <span className="eyebrow border-amber-600/25 bg-amber-600/[0.07] text-amber-800">
              <ShieldCheck size={13} aria-hidden="true" />
              {t('admin.eyebrow')}
            </span>
            <h1 className="mt-4 font-display text-2xl font-bold leading-tight tracking-tight text-ink-950 sm:text-3xl lg:text-4xl">
              {t('admin.title', { name: user.name })}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-ink-700/90 sm:text-base">
              {t('admin.subtitle')}
            </p>
          </div>
          <Link to="/dashboard" className="btn btn-secondary shrink-0 self-start px-4 text-sm">
            <ArrowLeft size={16} aria-hidden="true" />
            {t('admin.backToDashboard')}
          </Link>
        </div>
      </section>

      {/* Honest status cards */}
      <section className="mt-4 grid gap-3 sm:mt-5 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {STATS.map((stat) => {
          const Icon = stat.icon
          return (
            <div key={stat.key} className="glass-card p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className={`icon-tile h-10 w-10 ${stat.tone}`}>
                  <Icon size={18} aria-hidden="true" />
                </span>
                <span className="text-right text-[10px] font-bold uppercase tracking-[0.14em] text-ink-600">
                  {t(`admin.card${stat.key}Title`)}
                </span>
              </div>
              <p className="mt-4 font-display text-lg font-bold leading-snug text-ink-950">
                {t(`admin.card${stat.key}Value`)}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink-600">
                {t(`admin.card${stat.key}Hint`)}
              </p>
            </div>
          )
        })}
      </section>

      {/* Moderation preview + activity */}
      <div className="mt-5 grid gap-5 lg:grid-cols-[1.35fr_0.65fr]">
        <section className="glass-panel p-5 sm:p-6 lg:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-700/80">
                {t('admin.panelEyebrow')}
              </p>
              <h2 className="mt-1.5 font-display text-xl font-bold tracking-tight text-ink-950 sm:text-2xl">
                {t('admin.panelTitle')}
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-600/25 bg-amber-600/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-800">
              <Info size={11} aria-hidden="true" />
              {t('admin.panelBadge')}
            </span>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-ink-600">{t('admin.panelNote')}</p>

          <ul className="mt-5 space-y-3">
            {TOOLS.map((tool) => {
              const Icon = tool.icon
              return (
                <li
                  key={tool.key}
                  className="flex flex-col gap-3.5 rounded-2xl border border-ink-950/10 bg-white/70 p-4 sm:flex-row sm:items-start sm:p-5"
                >
                  <span className={`icon-tile ${tool.tone}`}>
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-[15px] font-bold text-ink-950">
                        {t(`admin.${tool.key}Title`)}
                      </h3>
                      <span className="rounded-full border border-ink-950/15 bg-[rgba(251,250,247,0.92)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-ink-800">
                        {t('common.planned')}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-600">
                      {t(`admin.${tool.key}Description`)}
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>

        <div className="space-y-5">
          <section className="glass-panel p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="icon-tile h-10 w-10 border-brand-600/25 bg-brand-600/10 text-brand-700">
                <Activity size={18} aria-hidden="true" />
              </span>
              <h2 className="font-display text-lg font-bold text-ink-950">
                {t('admin.activityTitle')}
              </h2>
            </div>
            <div className="mt-4 rounded-2xl border border-dashed border-ink-950/10 bg-white/65 px-4 py-6 text-center">
              <span className="mx-auto grid h-11 w-11 place-items-center rounded-full border border-ink-950/15 bg-[rgba(251,250,247,0.92)] text-ink-800">
                <Activity size={19} aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-semibold text-ink-900">
                {t('admin.activityEmptyTitle')}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-600">
                {t('admin.activityEmptyText')}
              </p>
            </div>
          </section>

          <section className="glass-card p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="icon-tile h-10 w-10 border-emerald-600/25 bg-emerald-600/10 text-emerald-700">
                <ListChecks size={18} aria-hidden="true" />
              </span>
              <h2 className="font-display text-lg font-bold text-ink-950">
                {t('admin.checklistTitle')}
              </h2>
            </div>
            <ul className="mt-4 space-y-3">
              {CHECKLIST.map((key) => (
                <li key={key} className="flex items-start gap-2.5 text-sm leading-relaxed text-ink-700">
                  <CheckCircle2
                    size={16}
                    className="mt-0.5 shrink-0 text-emerald-700"
                    aria-hidden="true"
                  />
                  <span>{t(`admin.${key}`)}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  )
}
