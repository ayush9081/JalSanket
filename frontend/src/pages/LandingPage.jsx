import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  Backpack,
  BellRing,
  BookOpen,
  BrainCircuit,
  Building2,
  CheckCircle2,
  CloudRain,
  Compass,
  Flag,
  HeartHandshake,
  History,
  Info,
  Languages,
  LayoutDashboard,
  LogIn,
  Map,
  MapPin,
  MapPinned,
  Megaphone,
  PhoneCall,
  Radar,
  Route,
  ShieldAlert,
  ShieldCheck,
  Signpost,
  Siren,
  UserPlus,
  Users,
  Waves,
  Zap,
} from 'lucide-react'
import FloodPreviewCard from '../components/landing/FloodPreviewCard'
import HeroBackdrop from '../components/landing/HeroBackdrop'
import LiveWeatherStrip from '../components/landing/LiveWeatherStrip'
import { PRESET_LOCATIONS } from '../config/locations'
import { MODULES } from '../config/modules'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'

const HERO_BULLETS = [
  { key: 'bullet1', iconClass: 'text-teal-300' },
  { key: 'bullet2', iconClass: 'text-sky-300' },
  { key: 'bullet3', iconClass: 'text-emerald-300' },
  { key: 'bullet4', iconClass: 'text-amber-300' },
]

// Quick-action rail: every live module in one editorial index row.
const QUICK_ACTIONS = [
  { key: 'dashboard', to: '/dashboard', icon: LayoutDashboard, labelKey: 'nav.dashboard' },
  { key: 'map', to: '/map', icon: Map, labelKey: 'nav.map' },
  { key: 'shelters', to: '/shelters', icon: Building2, labelKey: 'nav.shelters' },
  { key: 'report', to: '/report', icon: Flag, labelKey: 'nav.report' },
  { key: 'routes', to: '/routes', icon: Route, labelKey: 'nav.routes' },
  { key: 'timeline', to: '/timeline', icon: History, labelKey: 'nav.timeline' },
  { key: 'alerts', to: '/alerts', icon: BellRing, labelKey: 'nav.alerts' },
  { key: 'family', to: '/family', icon: Users, labelKey: 'landing.quickRail.family' },
  { key: 'assistance', to: '/assistance', icon: HeartHandshake, labelKey: 'landing.quickRail.assistance' },
  { key: 'guide', to: '/guide', icon: BookOpen, labelKey: 'nav.guide' },
]

// General monsoon guidance rows shown in the advisory card.
const ADVISORY_ROWS = [
  { key: 'watch', tone: 'border-amber-700/35 bg-amber-50 text-amber-900', dot: 'bg-amber-600' },
  { key: 'prepare', tone: 'border-rose-700/30 bg-rose-50 text-rose-900', dot: 'bg-rose-600' },
  { key: 'check', tone: 'border-brand-700/30 bg-brand-50 text-brand-900', dot: 'bg-brand-700' },
]

const STEPS = [
  { number: '01', icon: UserPlus, key: 'step1', tone: 'text-teal-700', num: 'text-teal-700' },
  { number: '02', icon: MapPinned, key: 'step2', tone: 'text-blue-700', num: 'text-blue-700' },
  { number: '03', icon: BrainCircuit, key: 'step3', tone: 'text-amber-700', num: 'text-amber-700' },
  { number: '04', icon: HeartHandshake, key: 'step4', tone: 'text-rose-700', num: 'text-rose-700' },
]

// Six compact accent-coded feature cards. Each opens the matching protected
// module route with a clear, specific action label.
const FEATURES = [
  {
    key: 'hyperlocalRisk',
    path: '/map',
    icon: MapPinned,
    actionKey: 'landing.features.hyperlocalRisk.action',
    card: 'border-teal-600/35',
    text: 'text-teal-700',
    link: 'text-teal-700 group-hover:text-teal-800',
    titleHover: 'group-hover:text-teal-800',
  },
  {
    key: 'mapRoutes',
    path: '/routes',
    icon: Route,
    actionKey: 'landing.features.mapRoutes.action',
    card: 'border-emerald-600/35',
    text: 'text-emerald-700',
    link: 'text-emerald-700 group-hover:text-emerald-800',
    titleHover: 'group-hover:text-emerald-800',
  },
  {
    key: 'reporting',
    path: '/report',
    icon: Megaphone,
    actionKey: 'landing.features.reporting.action',
    card: 'border-amber-600/35',
    text: 'text-amber-700',
    link: 'text-amber-700 group-hover:text-amber-800',
    titleHover: 'group-hover:text-amber-800',
  },
  {
    key: 'family',
    path: '/family',
    icon: Users,
    actionKey: 'landing.features.family.action',
    card: 'border-rose-600/35',
    text: 'text-rose-700',
    link: 'text-rose-700 group-hover:text-rose-800',
    titleHover: 'group-hover:text-rose-800',
  },
  {
    key: 'alerts',
    path: '/alerts',
    icon: BellRing,
    actionKey: 'landing.features.alerts.action',
    card: 'border-blue-600/35',
    text: 'text-blue-700',
    link: 'text-blue-700 group-hover:text-blue-800',
    titleHover: 'group-hover:text-blue-800',
  },
  {
    key: 'assistance',
    path: '/assistance',
    icon: HeartHandshake,
    actionKey: 'landing.features.assistance.action',
    card: 'border-violet-600/35',
    text: 'text-violet-700',
    link: 'text-violet-700 group-hover:text-violet-800',
    titleHover: 'group-hover:text-violet-800',
  },
]

// Practical, general flood-preparedness habits (not live guidance).
const READINESS = [
  { key: 'kit', icon: Backpack, tone: 'text-teal-700' },
  { key: 'shelter', icon: Signpost, tone: 'text-blue-700' },
  { key: 'contacts', icon: PhoneCall, tone: 'text-amber-700' },
  { key: 'water', icon: Siren, tone: 'text-rose-700' },
  { key: 'power', icon: Zap, tone: 'text-emerald-700' },
  { key: 'alerts', icon: Megaphone, tone: 'text-indigo-700' },
]

function StepCard({ step, index, t }) {
  const Icon = step.icon
  return (
    <li
      className="animate-fade-up group relative flex h-full flex-col overflow-hidden rounded-3xl border border-white/60 bg-[#e6ebf2] p-6 shadow-[6px_6px_14px_rgba(163,177,198,0.45),-6px_-6px_14px_rgba(255,255,255,0.85)] transition duration-300 hover:-translate-y-1 hover:shadow-[8px_8px_18px_rgba(163,177,198,0.48),-8px_-8px_18px_rgba(255,255,255,0.88)] motion-reduce:hover:translate-y-0 sm:p-7"
      style={{ animationDelay: `${120 + index * 80}ms` }}
    >
      <div className="flex items-start justify-between gap-3">
        <span className={`icon-tile ${step.tone}`}>
          <Icon size={20} aria-hidden="true" />
        </span>
        <span className={`font-display text-2xl font-bold leading-none tracking-tight ${step.num}`}>
          {step.number}
        </span>
      </div>

      <h3 className="mt-6 font-display text-lg font-semibold leading-snug tracking-[-0.01em] text-ink-950">
        {t(`landing.howItWorks.${step.key}Title`)}
      </h3>
      <p className="mt-3 text-sm leading-relaxed text-ink-600">
        {t(`landing.howItWorks.${step.key}Description`)}
      </p>
    </li>
  )
}

function FeatureCard({ feature, index, t }) {
  const Icon = feature.icon
  return (
    <Link
      to={feature.path}
      className={`animate-fade-up group relative flex h-full flex-col overflow-hidden rounded-2xl border bg-[#e6ebf2] p-5 shadow-[6px_6px_14px_rgba(163,177,198,0.45),-6px_-6px_14px_rgba(255,255,255,0.85)] transition duration-300 hover:-translate-y-1 hover:shadow-[8px_8px_18px_rgba(163,177,198,0.48),-8px_-8px_18px_rgba(255,255,255,0.88)] motion-reduce:hover:translate-y-0 ${feature.card}`}
      style={{ animationDelay: `${Math.min(index * 70, 350)}ms` }}
    >
      <span className={`icon-tile h-11 w-11 rounded-xl ${feature.text}`}>
        <Icon size={20} aria-hidden="true" />
      </span>

      <h3
        className={`mt-4 font-display text-base font-semibold leading-snug tracking-[-0.01em] text-ink-950 transition-colors sm:text-[17px] ${feature.titleHover}`}
      >
        {t(`landing.features.${feature.key}.title`)}
      </h3>
      <p className="mt-2 line-clamp-2 flex-1 text-[13px] leading-relaxed text-ink-600">
        {t(`landing.features.${feature.key}.description`)}
      </p>
      <span
        className={`mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold transition ${feature.link}`}
      >
        {t(feature.actionKey)}
        <ArrowUpRight
          size={15}
          aria-hidden="true"
          className="transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
        />
      </span>
    </Link>
  )
}

export default function LandingPage() {
  const { t } = useLanguage()
  const { user } = useAuth()

  // Honest, derived figures only — no invented counts.
  const liveModules = MODULES.filter((module) => module.live).length
  const metrics = [
    {
      key: 'modules',
      icon: LayoutDashboard,
      iconClass: 'text-brand-700',
      value: String(liveModules),
      labelKey: 'landing.metrics.modulesLabel',
      noteKey: 'landing.metrics.modulesNote',
    },
    {
      key: 'locations',
      icon: MapPin,
      iconClass: 'text-blue-700',
      value: String(PRESET_LOCATIONS.length),
      labelKey: 'landing.metrics.locationsLabel',
      noteKey: 'landing.metrics.locationsNote',
    },
    {
      key: 'languages',
      icon: Languages,
      iconClass: 'text-emerald-700',
      value: t('landing.metrics.languagesValue'),
      labelKey: 'landing.metrics.languagesLabel',
      noteKey: 'landing.metrics.languagesNote',
    },
    {
      key: 'advisory',
      icon: CloudRain,
      iconClass: 'text-amber-700',
      value: t('landing.metrics.advisoryValue'),
      labelKey: 'landing.metrics.advisoryLabel',
      noteKey: 'landing.metrics.advisoryNote',
    },
  ]

  return (
    <>
      {/* ------------------------------------------------------------------ */}
      {/* HERO — river photo confined to the top hero banner only             */}
      {/* ------------------------------------------------------------------ */}
      <section className="relative isolate overflow-hidden bg-[#0b2226]">
        {/* Hero stage: fills the viewport below the 72px header and centers the
            headline, CTAs and Zone preview card comfortably above the fold. */}
        <div className="relative flex min-h-[calc(100vh-4rem)] items-center overflow-hidden pb-12 pt-12 sm:pt-16 lg:pt-20 [@media(min-width:1024px)_and_(max-height:850px)]:pb-8 [@media(min-width:1024px)_and_(max-height:850px)]:pt-8">
          <HeroBackdrop />

          <div className="section-shell relative z-10">
            <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 xl:gap-16">
            <div className="min-w-0">
              <div className="animate-fade-up">
                <span className="eyebrow hero-pill">
                  <Waves size={13} aria-hidden="true" />
                  {t('landing.hero.eyebrow')}
                </span>
              </div>

              <h1
                className="animate-fade-up mt-6 font-display text-[2.15rem] font-semibold leading-[1.05] tracking-[-0.022em] text-white min-[380px]:text-[2.45rem] sm:mt-7 sm:text-[3.15rem] md:text-[3.45rem] lg:text-[3.05rem] xl:text-[3.75rem] drop-shadow-[0_2px_18px_rgba(2,6,23,0.45)]"
                style={{ animationDelay: '60ms' }}
              >
                <span className="block">{t('landing.hero.titleLine1')}</span>
                <span className="text-gradient mt-1.5 block pb-1.5">{t('landing.hero.titleLine2')}</span>
              </h1>

              <p
                className="animate-fade-up mt-6 max-w-xl text-base leading-relaxed text-slate-100/90 sm:mt-7 sm:text-lg"
                style={{ animationDelay: '120ms' }}
              >
                {t('landing.hero.description')}
              </p>

              <div
                className="hero-actions animate-fade-up mt-8 flex flex-col gap-3 min-[420px]:flex-row min-[420px]:items-center sm:mt-9"
                style={{ animationDelay: '180ms' }}
              >
                {user ? (
                  <>
                    <Link
                      to="/dashboard"
                      className="btn btn-primary w-full px-6 text-[15px] min-[420px]:w-auto"
                    >
                      {t('landing.hero.ctaDashboard')}
                      <ArrowRight size={17} aria-hidden="true" />
                    </Link>
                    <Link
                      to="/#how-it-works"
                      className="btn btn-on-dark w-full px-6 text-[15px] min-[420px]:w-auto"
                    >
                      {t('landing.hero.ctaSecondary')}
                    </Link>
                  </>
                ) : (
                  <>
                    <Link
                      to="/signup"
                      className="btn btn-primary w-full px-6 text-[15px] min-[420px]:w-auto"
                    >
                      <UserPlus size={17} aria-hidden="true" />
                      {t('landing.hero.ctaGetStarted')}
                      <ArrowRight size={17} aria-hidden="true" />
                    </Link>
                    <Link
                      to="/login"
                      className="btn btn-on-dark w-full px-6 text-[15px] min-[420px]:w-auto"
                    >
                      <LogIn size={17} aria-hidden="true" />
                      {t('landing.hero.ctaSignIn')}
                    </Link>
                  </>
                )}
              </div>

              <ul
                className="animate-fade-up mt-9 grid gap-2.5 text-[13px] text-slate-50 sm:mt-10 sm:text-sm min-[470px]:grid-cols-2"
                style={{ animationDelay: '240ms' }}
              >
                {HERO_BULLETS.map((bullet) => (
                  <li
                    key={bullet.key}
                    className="hero-chip-soft flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 font-medium leading-snug"
                  >
                    <CheckCircle2
                      size={17}
                      className={`mt-0.5 shrink-0 ${bullet.iconClass}`}
                      aria-hidden="true"
                    />
                    <span>{t(`landing.hero.${bullet.key}`)}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="animate-fade-up min-w-0 lg:pl-2" style={{ animationDelay: '200ms' }}>
              <FloodPreviewCard />
            </div>
          </div>
        </div>
      </div>
      </section>

      {/* Below the hero the page returns to the solid soft-UI canvas so
          neumorphic shadows blend into #e6ebf2 with no dark/white halo. */}
      <section className="relative isolate bg-[#e6ebf2] pb-12 sm:pb-16 lg:pb-20">
      <div className="section-shell relative z-10">
          {/* Live weather strip: Open-Meteo via GET /api/weather/live (default zone) */}
          <LiveWeatherStrip />

          {/* Quick-action rail */}
          <nav aria-label={t('landing.quickRail.label')} className="animate-fade-up">
            <div className="glass-card relative overflow-hidden p-3.5 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-1">
                <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-800">
                  <Compass size={13} aria-hidden="true" />
                  {t('landing.quickRail.label')}
                </p>
                <p className="text-[11px] font-medium text-ink-600">{t('landing.quickRail.hint')}</p>
              </div>
              <ul className="mt-3.5 grid grid-cols-2 gap-2 min-[420px]:grid-cols-3 sm:grid-cols-5">
                {QUICK_ACTIONS.map((action) => {
                  const Icon = action.icon
                  return (
                    <li key={action.key} className="min-w-0">
                      <Link
                        to={action.to}
                        className="neu-press group flex min-h-[48px] items-center gap-2.5 rounded-xl border border-white/60 bg-[#e6ebf2] px-2.5 py-2 text-xs font-semibold text-ink-900 shadow-[inset_2px_2px_5px_rgba(163,177,198,0.42),inset_-2px_-2px_5px_rgba(255,255,255,0.85)] transition duration-200 hover:text-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600/60 sm:px-3 sm:text-[13px]"
                      >
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#e6ebf2] text-brand-700 shadow-[2px_2px_5px_rgba(163,177,198,0.4),-2px_-2px_5px_rgba(255,255,255,0.82)]">
                          <Icon size={15} aria-hidden="true" />
                        </span>
                        <span className="min-w-0 truncate">{t(action.labelKey)}</span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          </nav>

          {/* Bottom floating cards: monsoon advisory, live source metrics, quick action */}
          <div className="mt-5 grid gap-4 sm:gap-5 lg:grid-cols-12">
            <article className="glass-card relative flex flex-col overflow-hidden p-6 sm:p-7 lg:col-span-5">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-amber-500/15 blur-2xl"
              />
              <div className="relative flex flex-wrap items-center justify-between gap-2.5">
                <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-800">
                  <ShieldAlert size={13} aria-hidden="true" />
                  {t('landing.advisory.eyebrow')}
                </span>
                <span className="badge-pill border-amber-700/35 text-amber-900">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-600" aria-hidden="true" />
                  {t('landing.advisory.badge')}
                </span>
              </div>
              <h3 className="relative mt-4 font-display text-xl font-semibold leading-snug tracking-[-0.01em] text-ink-950 sm:text-[1.35rem]">
                {t('landing.advisory.title')}
              </h3>
              <p className="relative mt-2 text-sm leading-relaxed text-ink-600">
                {t('landing.advisory.description')}
              </p>
              <ul className="relative mt-5 space-y-2.5">
                {ADVISORY_ROWS.map((row) => (
                  <li
                    key={row.key}
                    className="flex items-start gap-3 rounded-xl border border-white/55 bg-[#e6ebf2] px-3.5 py-3 shadow-[inset_2px_2px_5px_rgba(163,177,198,0.42),inset_-2px_-2px_5px_rgba(255,255,255,0.85)]"
                  >
                    <span
                      className={`mt-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase leading-none tracking-wider ${row.tone}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${row.dot}`} aria-hidden="true" />
                      {t(`landing.advisory.${row.key}Label`)}
                    </span>
                    <span className="text-[13px] font-medium leading-snug text-ink-700">
                      {t(`landing.advisory.${row.key}Text`)}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="relative mt-5 flex items-start gap-2 text-[11px] leading-relaxed text-ink-600">
                <Info size={13} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
                <span>{t('landing.advisory.footnote')}</span>
              </p>
            </article>

            <article className="glass-card relative flex flex-col overflow-hidden p-6 sm:p-7 lg:col-span-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-800">
                  <Radar size={13} aria-hidden="true" />
                  {t('landing.metrics.eyebrow')}
                </span>
                <span className="badge-pill text-ink-800">
                  {t('landing.metrics.status')}
                </span>
              </div>
              <dl className="mt-5 grid flex-1 grid-cols-2 gap-3">
                {metrics.map((metric) => {
                  const Icon = metric.icon
                  return (
                    <div
                      key={metric.key}
                      className="flex min-w-0 flex-col rounded-xl border border-white/55 bg-[#e6ebf2] px-3.5 py-3 shadow-[inset_2px_2px_5px_rgba(163,177,198,0.42),inset_-2px_-2px_5px_rgba(255,255,255,0.85)]"
                    >
                      <dt className="flex items-center gap-1.5 text-[10px] font-bold uppercase leading-tight tracking-[0.1em] text-ink-600">
                        <Icon size={12} className={`shrink-0 ${metric.iconClass}`} aria-hidden="true" />
                        <span className="min-w-0">{t(metric.labelKey)}</span>
                      </dt>
                      <dd className="mt-1.5 break-words font-display text-[17px] font-semibold leading-tight tracking-[-0.01em] text-ink-950 sm:text-xl">
                        {metric.value}
                      </dd>
                      <dd className="mt-1 text-[11px] leading-snug text-ink-600">
                        {t(metric.noteKey)}
                      </dd>
                    </div>
                  )
                })}
              </dl>
            </article>

            <article className="relative isolate flex flex-col overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-brand-800 via-brand-900 to-brand-950 p-6 text-paper-light shadow-[8px_8px_18px_rgba(163,177,198,0.48),-8px_-8px_18px_rgba(255,255,255,0.88)] sm:p-7 lg:col-span-3">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-14 -top-14 h-44 w-44 rounded-full bg-brand-500/25 blur-2xl"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-16 -left-10 h-40 w-40 rounded-full border border-white/10"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-10 -left-4 h-28 w-28 rounded-full border border-white/10"
              />
              <p className="relative inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-100">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
                {t('landing.quickCard.eyebrow')}
              </p>
              <h3 className="relative mt-4 font-display text-xl font-semibold leading-snug text-paper-light sm:text-[1.35rem]">
                {t('landing.quickCard.title')}
              </h3>
              <p className="relative mt-2.5 flex-1 text-[13px] leading-relaxed text-paper-light/95">
                {t('landing.quickCard.description')}
              </p>
              <div className="relative mt-5 flex flex-col gap-2.5">
                <Link to="/report" className="btn btn-light w-full px-4">
                  {t('landing.quickCard.reportCta')}
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link to="/routes" className="btn btn-on-dark w-full px-4">
                  <Route size={16} aria-hidden="true" />
                  {t('landing.quickCard.routesCta')}
                </Link>
              </div>
              <p className="relative mt-4 flex items-center gap-1.5 text-[11px] font-semibold text-amber-100">
                <PhoneCall size={13} aria-hidden="true" />
                {t('landing.quickCard.emergency')}
              </p>
            </article>
          </div>

          {/* Weather source + emergency note */}
          <p className="mt-5 flex items-start gap-2.5 rounded-2xl border border-amber-700/30 bg-amber-50/90 px-4 py-3.5 text-xs leading-relaxed text-amber-950 shadow-[inset_2px_2px_5px_rgba(163,177,198,0.42),inset_-2px_-2px_5px_rgba(255,255,255,0.85)]">
            <ShieldAlert size={15} className="mt-0.5 shrink-0 text-amber-800" aria-hidden="true" />
            <span>{t('landing.disclaimer')}</span>
          </p>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* HOW IT WORKS — 4-step workflow                                      */}
      {/* ------------------------------------------------------------------ */}
      <section id="how-it-works" className="relative py-16 sm:py-20 lg:py-24">
        <div className="section-shell">
          <div className="mx-auto max-w-3xl text-center">
            <span className="eyebrow">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-600" aria-hidden="true" />
              {t('landing.howItWorks.eyebrow')}
            </span>
            <h2 className="section-title mt-5">{t('landing.howItWorks.title')}</h2>
            <p className="section-copy mx-auto mt-4 max-w-2xl">{t('landing.howItWorks.subtitle')}</p>
          </div>

          <ol className="mt-10 grid gap-4 sm:mt-12 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
            {STEPS.map((step, index) => (
              <StepCard key={step.number} step={step} index={index} t={t} />
            ))}
          </ol>

          <p className="mx-auto mt-6 flex max-w-2xl items-start justify-center gap-2 text-center text-xs leading-relaxed text-ink-600">
            <Info size={14} className="mt-0.5 shrink-0 text-brand-700" aria-hidden="true" />
            <span>{t('landing.howItWorks.footnote')}</span>
          </p>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* FEATURES — six colour-coded editorial cards                         */}
      {/* ------------------------------------------------------------------ */}
      <section
        id="features"
        className="relative border-y border-white/50 bg-[#e6ebf2] py-16 sm:py-20 lg:py-24"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_100%_0%,rgba(15,85,81,0.06),transparent_60%),radial-gradient(ellipse_45%_40%_at_0%_100%,rgba(19,107,102,0.05),transparent_62%)]"
        />
        <div className="section-shell relative">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <span className="eyebrow">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-600" aria-hidden="true" />
                {t('landing.features.eyebrow')}
              </span>
              <h2 className="section-title mt-5">{t('landing.features.title')}</h2>
              <p className="section-copy mt-4">{t('landing.features.subtitle')}</p>
            </div>
            <p className="flex max-w-sm items-start gap-2.5 rounded-2xl border border-amber-700/25 bg-amber-50/90 px-4 py-3 text-xs leading-relaxed text-amber-950 shadow-[inset_2px_2px_5px_rgba(163,177,198,0.42),inset_-2px_-2px_5px_rgba(255,255,255,0.85)] lg:shrink-0">
              <Info size={15} className="mt-0.5 shrink-0 text-amber-800" aria-hidden="true" />
              <span>{t('landing.features.note')}</span>
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:mt-12 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
            {FEATURES.map((feature, index) => (
              <FeatureCard key={feature.key} feature={feature} index={index} t={t} />
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* FLOOD READINESS HIGHLIGHTS                                          */}
      {/* ------------------------------------------------------------------ */}
      <section id="readiness" className="relative py-16 sm:py-20 lg:py-24">
        <div className="section-shell">
          <div className="neu-raised-lg relative overflow-hidden rounded-[2rem] p-2.5">
            <div className="relative overflow-hidden rounded-[1.6rem] bg-[#e6ebf2] px-5 py-8 sm:px-8 sm:py-10 lg:px-10 lg:py-12">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-24 top-0 h-72 w-72 rounded-full bg-brand-600/10 blur-[90px]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-24 right-0 h-72 w-72 rounded-full bg-amber-500/10 blur-[90px]"
              />

              <div className="relative grid gap-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-12">
                <div className="min-w-0">
                  <span className="eyebrow">
                    <ShieldCheck size={13} aria-hidden="true" />
                    {t('landing.readiness.eyebrow')}
                  </span>
                  <h2 className="section-title mt-5">{t('landing.readiness.title')}</h2>
                  <p className="section-copy mt-4">{t('landing.readiness.subtitle')}</p>

                  <div className="mt-6 flex items-center gap-1.5" aria-hidden="true">
                    <span className="h-2.5 w-8 rounded-full bg-brand-700" />
                    <span className="h-2.5 w-8 rounded-full bg-blue-700" />
                    <span className="h-2.5 w-8 rounded-full bg-emerald-600" />
                    <span className="h-2.5 w-8 rounded-full bg-amber-600" />
                    <span className="h-2.5 w-8 rounded-full bg-rose-600" />
                  </div>

                  <p className="mt-6 flex items-start gap-2.5 rounded-2xl border border-amber-700/25 bg-amber-50/85 px-4 py-3 text-xs leading-relaxed text-amber-950 shadow-[inset_2px_2px_5px_rgba(163,177,198,0.42),inset_-2px_-2px_5px_rgba(255,255,255,0.85)]">
                    <Info size={15} className="mt-0.5 shrink-0 text-amber-800" aria-hidden="true" />
                    <span>{t('landing.readiness.note')}</span>
                  </p>
                </div>

                <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4">
                  {READINESS.map((item) => {
                    const Icon = item.icon
                    return (
                      <li
                        key={item.key}
                        className="group relative min-w-0 overflow-hidden rounded-2xl border border-white/60 bg-[#e6ebf2] p-4 shadow-[6px_6px_14px_rgba(163,177,198,0.45),-6px_-6px_14px_rgba(255,255,255,0.85)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[6px_6px_14px_rgba(163,177,198,0.45),-6px_-6px_14px_rgba(255,255,255,0.85)] motion-reduce:hover:translate-y-0 sm:p-5"
                      >
                        <div className="relative flex items-start gap-3">
                          <span
                            className={`icon-tile h-10 w-10 rounded-xl ${item.tone}`}
                          >
                            <Icon size={19} aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <h3 className="font-display text-[15px] font-semibold leading-snug text-ink-950">
                              {t(`landing.readiness.${item.key}.title`)}
                            </h3>
                            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-600">
                              {t(`landing.readiness.${item.key}.text`)}
                            </p>
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* CTA — deep emerald editorial band                                   */}
      {/* ------------------------------------------------------------------ */}
      <section className="pb-4 pt-4 sm:pt-6 lg:pt-8">
        <div className="section-shell">
          <div className="relative isolate overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-800 via-brand-900 to-brand-950 px-6 py-10 text-paper-light shadow-[8px_8px_18px_rgba(163,177,198,0.48),-8px_-8px_18px_rgba(255,255,255,0.88)] sm:px-10 sm:py-12 lg:px-14 lg:py-16">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-20 -top-24 h-72 w-72 rounded-full bg-brand-500/25 blur-[90px]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-28 right-[-6%] h-80 w-80 rounded-full bg-emerald-500/15 blur-[100px]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-[30%] top-[-30%] h-64 w-64 rounded-full border border-white/10"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-[24%] top-[-46%] h-96 w-96 rounded-full border border-white/10"
            />

            <div className="relative grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/15 px-3 py-1.5 text-[11px] font-semibold uppercase leading-none tracking-[0.16em] text-paper-light">
                  <ShieldCheck size={13} aria-hidden="true" />
                  {t('landing.cta.eyebrow')}
                </span>
                <h2 className="mt-5 max-w-xl font-display text-3xl font-semibold leading-[1.08] tracking-[-0.015em] text-paper-light sm:text-4xl lg:text-[2.75rem]">
                  {t('landing.cta.title')}
                </h2>
                <p className="mt-4 max-w-xl text-base leading-relaxed text-paper-light/95 sm:text-lg">
                  {t('landing.cta.description')}
                </p>
                <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-paper-light/90">
                  <ShieldCheck size={15} className="mt-0.5 shrink-0 text-emerald-200" aria-hidden="true" />
                  <span>{t('landing.cta.note')}</span>
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
                <Link
                  to={user ? '/dashboard' : '/signup'}
                  className="btn btn-light w-full px-6 sm:flex-1 lg:flex-none"
                >
                  {user ? t('landing.cta.primaryUser') : t('landing.cta.primaryGuest')}
                  <ArrowRight size={17} aria-hidden="true" />
                </Link>
                <Link
                  to={user ? '/dashboard#modules' : '/login'}
                  className="btn btn-on-dark w-full px-6 sm:flex-1 lg:flex-none"
                >
                  {user ? t('landing.cta.secondaryUser') : t('landing.cta.secondaryGuest')}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
