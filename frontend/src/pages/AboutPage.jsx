import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  CircleDot,
  Clock3,
  Compass,
  Languages,
  Layers,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserCheck,
  Users,
  Waves,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'

const PILLARS = [
  { key: 'pillar1', icon: Layers, tone: 'border-brand-600/25 bg-brand-600/10 text-brand-700' },
  { key: 'pillar2', icon: Clock3, tone: 'border-blue-600/25 bg-blue-600/10 text-blue-700' },
  { key: 'pillar3', icon: UserCheck, tone: 'border-emerald-600/25 bg-emerald-600/10 text-emerald-700' },
]

const NOW_ITEMS = [
  'now1',
  'now2',
  'now3',
  'now4',
  'now5',
  'now6',
  'now7',
  'now8',
  'now9',
  'now10',
]
const NEXT_ITEMS = ['next1', 'next2']

const TEAM_VALUES = [
  { key: 'value1', icon: Users, tone: 'border-brand-600/25 bg-brand-600/10 text-brand-700' },
  { key: 'value2', icon: ShieldCheck, tone: 'border-emerald-600/25 bg-emerald-600/10 text-emerald-700' },
  { key: 'value3', icon: Languages, tone: 'border-blue-600/25 bg-blue-600/10 text-blue-700' },
  { key: 'value4', icon: Smartphone, tone: 'border-violet-600/25 bg-violet-600/10 text-violet-700' },
]

export default function AboutPage() {
  const { t } = useLanguage()
  const { user } = useAuth()

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden pb-12 pt-12 sm:pb-14 sm:pt-16 lg:pb-16 lg:pt-20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(15,76,58,0.12),transparent_58%)]"
        />
        <div className="section-shell relative">
          <div className="mx-auto max-w-3xl text-center">
            <span className="eyebrow">
              <Sparkles size={13} aria-hidden="true" />
              {t('about.hero.eyebrow')}
            </span>
            <h1 className="mt-5 font-display text-[2rem] font-extrabold leading-[1.12] tracking-tight text-ink-950 sm:text-5xl lg:text-[3.3rem]">
              {t('about.hero.title')}
            </h1>
            <p className="section-copy mx-auto mt-5 max-w-2xl">{t('about.hero.description')}</p>
          </div>
        </div>
      </section>

      {/* Vision */}
      <section className="section-shell pb-4">
        <div className="glass-panel relative overflow-hidden p-6 sm:p-8 lg:p-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full border border-brand-600/10"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-6 -top-10 h-44 w-44 rounded-full border border-brand-600/10"
          />

          <div className="relative grid gap-8 lg:grid-cols-[0.92fr_1.08fr] lg:items-center lg:gap-12">
            <div>
              <span className="eyebrow">
                <Compass size={13} aria-hidden="true" />
                {t('about.vision.eyebrow')}
              </span>
              <h2 className="section-title mt-5">{t('about.vision.title')}</h2>
              <p className="mt-6 border-l-2 border-brand-600 pl-4 font-display text-lg font-semibold leading-snug text-brand-800">
                “{t('about.vision.quote')}”
              </p>
            </div>
            <div className="space-y-5">
              <p className="text-[15px] leading-relaxed text-ink-700 sm:text-base">
                {t('about.vision.paragraph1')}
              </p>
              <p className="text-[15px] leading-relaxed text-ink-600 sm:text-base">
                {t('about.vision.paragraph2')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Data honesty */}
      <section className="py-16 sm:py-20 lg:py-24">
        <div className="section-shell grid gap-8 lg:grid-cols-[0.95fr_1.05fr] lg:items-center lg:gap-14">
          <div>
            <span className="eyebrow border-amber-600/25 bg-amber-600/[0.07] text-amber-800">
              <ShieldCheck size={13} aria-hidden="true" />
              {t('about.honesty.eyebrow')}
            </span>
            <h2 className="section-title mt-5">{t('about.honesty.title')}</h2>
            <p className="section-copy mt-5">{t('about.honesty.description')}</p>

            <div className="mt-7 flex items-start gap-3.5 rounded-2xl border border-brand-600/25 bg-brand-600/[0.07] p-4 sm:p-5">
              <span className="icon-tile h-10 w-10 border-brand-600/25 bg-brand-600/10 text-brand-700">
                <ShieldCheck size={19} aria-hidden="true" />
              </span>
              <p className="pt-1.5 text-sm font-semibold leading-relaxed text-brand-800">
                {t('about.honesty.commitment')}
              </p>
            </div>
          </div>

          <ul className="space-y-3.5">
            {PILLARS.map((pillar, index) => {
              const Icon = pillar.icon
              return (
                <li
                  key={pillar.key}
                  className="glass-card card-interactive flex gap-4 p-5 sm:items-start sm:p-6"
                  style={{ animationDelay: `${index * 80}ms` }}
                >
                  <span className={`icon-tile ${pillar.tone}`}>
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-display text-base font-bold text-ink-950 sm:text-lg">
                      {t(`about.honesty.${pillar.key}Title`)}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-600">
                      {t(`about.honesty.${pillar.key}Description`)}
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      </section>

      {/* Phase status — honest about what is and isn't built */}
      <section className="border-y border-ink-950/[0.06] bg-white/75 py-16 sm:py-20 lg:py-24">
        <div className="section-shell">
          <div className="mx-auto max-w-3xl text-center">
            <span className="eyebrow">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-700" aria-hidden="true" />
              {t('about.status.eyebrow')}
            </span>
            <h2 className="section-title mt-5">{t('about.status.title')}</h2>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-2">
            <div className="glass-panel p-6 sm:p-8">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="icon-tile h-10 w-10 border-emerald-600/25 bg-emerald-600/10 text-emerald-700">
                    <CheckCircle2 size={19} aria-hidden="true" />
                  </span>
                  <h3 className="font-display text-lg font-bold text-ink-950">
                    {t('about.status.nowTitle')}
                  </h3>
                </div>
                <span className="shrink-0 rounded-full border border-emerald-600/25 bg-emerald-600/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                  {t('common.phase4')}
                </span>
              </div>
              <ul className="mt-5 space-y-3">
                {NOW_ITEMS.map((key) => (
                  <li key={key} className="flex items-start gap-2.5 text-sm leading-relaxed text-ink-700">
                    <CheckCircle2
                      size={16}
                      className="mt-0.5 shrink-0 text-emerald-700"
                      aria-hidden="true"
                    />
                    <span>{t(`about.status.${key}`)}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="glass-panel p-6 sm:p-8">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="icon-tile h-10 w-10 border-amber-600/25 bg-amber-600/10 text-amber-700">
                    <Clock3 size={19} aria-hidden="true" />
                  </span>
                  <h3 className="font-display text-lg font-bold text-ink-950">
                    {t('about.status.nextTitle')}
                  </h3>
                </div>
                <span className="shrink-0 rounded-full border border-ink-950/15 bg-[rgba(251,250,247,0.92)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-ink-800">
                  {t('common.planned')}
                </span>
              </div>
              <ul className="mt-5 space-y-3">
                {NEXT_ITEMS.map((key) => (
                  <li key={key} className="flex items-start gap-2.5 text-sm leading-relaxed text-ink-600">
                    <CircleDot size={16} className="mt-0.5 shrink-0 text-brand-700/70" aria-hidden="true" />
                    <span>{t(`about.status.${key}`)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Team */}
      <section className="py-16 sm:py-20 lg:py-24">
        <div className="section-shell">
          <div className="glass-panel relative overflow-hidden p-6 sm:p-8 lg:p-12">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-28 -left-20 h-72 w-72 rounded-full bg-blue-600/10 blur-[90px]"
            />
            <div className="relative grid gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-12">
              <div>
                <span className="eyebrow">
                  <Users size={13} aria-hidden="true" />
                  {t('about.team.eyebrow')}
                </span>
                <h2 className="mt-5 font-display text-3xl font-bold tracking-tight text-ink-950 sm:text-4xl">
                  {t('about.team.title')}
                </h2>
                <p className="section-copy mt-5">{t('about.team.description')}</p>

                <dl className="mt-7 space-y-3.5">
                  <div className="flex items-start gap-3">
                    <BadgeCheck size={18} className="mt-0.5 shrink-0 text-brand-700" aria-hidden="true" />
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink-600">
                        {t('about.team.challengeLabel')}
                      </dt>
                      <dd className="mt-0.5 text-sm font-semibold text-ink-900">
                        {t('about.team.challengeValue')}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Waves size={18} className="mt-0.5 shrink-0 text-brand-700" aria-hidden="true" />
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink-600">
                        {t('about.team.projectLabel')}
                      </dt>
                      <dd className="mt-0.5 text-sm font-semibold text-ink-900">
                        {t('about.team.projectValue')}
                      </dd>
                    </div>
                  </div>
                </dl>
              </div>

              <ul className="grid gap-3.5 sm:grid-cols-2">
                {TEAM_VALUES.map((value) => {
                  const Icon = value.icon
                  return (
                    <li key={value.key} className="glass-card p-5">
                      <span className={`icon-tile ${value.tone}`}>
                        <Icon size={19} aria-hidden="true" />
                      </span>
                      <p className="mt-4 font-display text-sm font-bold leading-snug text-ink-950 sm:text-base">
                        {t(`about.team.${value.key}`)}
                      </p>
                    </li>
                  )
                })}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="section-shell pb-4">
        <div className="relative overflow-hidden rounded-3xl border border-brand-600/20 bg-gradient-to-r from-brand-500/[0.11] via-paper to-blue-600/[0.11] px-6 py-9 text-center sm:px-10 sm:py-11">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full border border-brand-600/10"
          />
          <div className="relative">
            <h2 className="font-display text-2xl font-bold tracking-tight text-ink-950 sm:text-3xl">
              {t('about.cta.title')}
            </h2>
            <p className="section-copy mx-auto mt-3 max-w-2xl">{t('about.cta.description')}</p>
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                to={user ? '/dashboard' : '/signup'}
                className="btn btn-primary w-full px-6 sm:w-auto"
              >
                {user ? t('about.cta.secondary') : t('about.cta.primary')}
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
              {!user ? (
                <Link to="/login" className="btn btn-secondary w-full px-6 sm:w-auto">
                  {t('common.login')}
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
