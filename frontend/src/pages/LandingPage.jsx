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
  Sparkles,
  UserPlus,
  Users,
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
  { key: 'bullet1', iconClass: 'text-brand-700' },
  { key: 'bullet2', iconClass: 'text-blue-700' },
  { key: 'bullet3', iconClass: 'text-emerald-700' },
  { key: 'bullet4', iconClass: 'text-amber-700' },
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

// Sample advisory rows shown in the floating "Advisory preview" card.
const ADVISORY_ROWS = [
  { key: 'watch', tone: 'border-amber-700/35 bg-amber-50 text-amber-900', dot: 'bg-amber-600' },
  { key: 'prepare', tone: 'border-rose-700/30 bg-rose-50 text-rose-900', dot: 'bg-rose-600' },
  { key: 'check', tone: 'border-brand-700/30 bg-brand-50 text-brand-900', dot: 'bg-brand-700' },
]

const STEPS = [
  {
    number: '01',
    icon: UserPlus,
    key: 'step1',
    live: true,
    bar: 'from-brand-700 to-brand-400',
    num: 'text-brand-700',
    tile: 'border-brand-700/20 bg-brand-50 text-brand-700',
  },
  {
    number: '02',
    icon: MapPinned,
    key: 'step2',
    live: true,
    bar: 'from-blue-700 to-sky-400',
    num: 'text-blue-800',
    tile: 'border-blue-700/20 bg-blue-50 text-blue-800',
  },
  {
    number: '03',
    icon: BrainCircuit,
    key: 'step3',
    live: true,
    bar: 'from-amber-700 to-amber-400',
    num: 'text-amber-800',
    tile: 'border-amber-700/20 bg-amber-50 text-amber-800',
  },
  {
    number: '04',
    icon: HeartHandshake,
    key: 'step4',
    live: true,
    bar: 'from-rose-700 to-rose-400',
    num: 'text-rose-800',
    tile: 'border-rose-700/20 bg-rose-50 text-rose-800',
  },
]

// Six colour-coded landing features. Each opens the matching protected module
// route; all six are live pages as of Phase 4 (only Profile stays planned).
const FEATURES = [
  {
    key: 'hyperlocalRisk',
    path: '/map',
    phase: 'Phase 2',
    icon: MapPinned,
    card: 'border-brand-700/25 bg-gradient-to-br from-brand-50 via-white/95 to-white/85 hover:border-brand-700/60 hover:shadow-[0_28px_56px_-32px_rgba(15,76,58,0.45)]',
    tile: 'border-brand-800/30 bg-brand-700 text-white',
    orb: 'bg-brand-500/15',
    titleHover: 'group-hover:text-brand-800',
    link: 'text-brand-700 group-hover:text-brand-800',
    bar: 'from-brand-700 to-brand-400',
  },
  {
    key: 'mapRoutes',
    path: '/routes',
    phase: 'Phase 3',
    icon: Route,
    card: 'border-emerald-700/25 bg-gradient-to-br from-emerald-50 via-white/95 to-white/85 hover:border-emerald-700/60 hover:shadow-[0_28px_56px_-32px_rgba(4,120,87,0.42)]',
    tile: 'border-emerald-800/30 bg-emerald-700 text-white',
    orb: 'bg-emerald-500/15',
    titleHover: 'group-hover:text-emerald-800',
    link: 'text-emerald-700 group-hover:text-emerald-800',
    bar: 'from-emerald-700 to-emerald-400',
  },
  {
    key: 'reporting',
    path: '/report',
    phase: 'Phase 3',
    icon: Megaphone,
    card: 'border-amber-700/25 bg-gradient-to-br from-amber-50 via-white/95 to-white/85 hover:border-amber-700/60 hover:shadow-[0_28px_56px_-32px_rgba(180,83,9,0.4)]',
    tile: 'border-amber-800/30 bg-amber-700 text-white',
    orb: 'bg-amber-500/15',
    titleHover: 'group-hover:text-amber-800',
    link: 'text-amber-800 group-hover:text-amber-900',
    bar: 'from-amber-700 to-amber-400',
  },
  {
    key: 'family',
    path: '/family',
    phase: 'Phase 4',
    icon: Users,
    card: 'border-rose-700/25 bg-gradient-to-br from-rose-50 via-white/95 to-white/85 hover:border-rose-700/60 hover:shadow-[0_28px_56px_-32px_rgba(190,18,60,0.38)]',
    tile: 'border-rose-800/30 bg-rose-700 text-white',
    orb: 'bg-rose-500/15',
    titleHover: 'group-hover:text-rose-800',
    link: 'text-rose-700 group-hover:text-rose-800',
    bar: 'from-rose-700 to-rose-400',
  },
  {
    key: 'alerts',
    path: '/alerts',
    phase: 'Phase 4',
    icon: BellRing,
    card: 'border-blue-700/25 bg-gradient-to-br from-blue-50 via-white/95 to-white/85 hover:border-blue-700/60 hover:shadow-[0_28px_56px_-32px_rgba(29,78,216,0.38)]',
    tile: 'border-blue-800/30 bg-blue-700 text-white',
    orb: 'bg-blue-500/15',
    titleHover: 'group-hover:text-blue-800',
    link: 'text-blue-700 group-hover:text-blue-800',
    bar: 'from-blue-700 to-sky-400',
  },
  {
    key: 'assistance',
    path: '/assistance',
    phase: 'Phase 4',
    icon: HeartHandshake,
    card: 'border-violet-700/25 bg-gradient-to-br from-violet-50 via-white/95 to-white/85 hover:border-violet-700/60 hover:shadow-[0_28px_56px_-32px_rgba(109,40,217,0.36)]',
    tile: 'border-violet-800/30 bg-violet-700 text-white',
    orb: 'bg-violet-500/15',
    titleHover: 'group-hover:text-violet-800',
    link: 'text-violet-700 group-hover:text-violet-800',
    bar: 'from-violet-700 to-violet-400',
  },
]

// Practical, general flood-preparedness habits (not live guidance).
const READINESS = [
  {
    key: 'kit',
    icon: Backpack,
    tile: 'border-brand-800/30 bg-brand-700 text-white',
    halo: 'bg-brand-500/10',
    border: 'hover:border-brand-700/40',
  },
  {
    key: 'shelter',
    icon: Signpost,
    tile: 'border-blue-800/30 bg-blue-700 text-white',
    halo: 'bg-blue-500/10',
    border: 'hover:border-blue-700/40',
  },
  {
    key: 'contacts',
    icon: PhoneCall,
    tile: 'border-amber-800/30 bg-amber-700 text-white',
    halo: 'bg-amber-500/10',
    border: 'hover:border-amber-700/40',
  },
  {
    key: 'water',
    icon: Siren,
    tile: 'border-rose-800/30 bg-rose-700 text-white',
    halo: 'bg-rose-500/10',
    border: 'hover:border-rose-700/40',
  },
  {
    key: 'power',
    icon: Zap,
    tile: 'border-emerald-800/30 bg-emerald-700 text-white',
    halo: 'bg-emerald-500/10',
    border: 'hover:border-emerald-700/40',
  },
  {
    key: 'alerts',
    icon: Megaphone,
    tile: 'border-indigo-800/30 bg-indigo-700 text-white',
    halo: 'bg-indigo-500/10',
    border: 'hover:border-indigo-700/40',
  },
]

function StepCard({ step, index, t }) {
  const Icon = step.icon
  return (
    <li
      className="animate-fade-up group relative flex h-full flex-col overflow-hidden rounded-2xl border border-ink-950/10 bg-white/85 p-6 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.92),0_20px_44px_-30px_rgba(24,40,32,0.38)] backdrop-blur-xl transition duration-300 hover:-translate-y-1 hover:border-ink-950/20 motion-reduce:hover:translate-y-0 sm:p-7"
      style={{ animationDelay: `${120 + index * 80}ms` }}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${step.bar}`}
      />
      <div className="flex items-start justify-between gap-3">
        <span className={`icon-tile ${step.tile}`}>
          <Icon size={20} aria-hidden="true" />
        </span>
        <span className="badge-pill shrink-0 whitespace-nowrap border-emerald-700/30 text-emerald-900">
          <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-emerald-600" aria-hidden="true" />
          {t('landing.howItWorks.liveNow')}
        </span>
      </div>

      <h3 className="mt-6 font-display text-lg font-semibold leading-snug tracking-[-0.01em] text-ink-950">
        <span className={`mr-2 font-display font-semibold ${step.num}`}>{step.number}</span>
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
      className={`animate-fade-up group relative flex h-full flex-col overflow-hidden rounded-2xl border p-6 shadow-[0_20px_44px_-32px_rgba(24,40,32,0.32)] backdrop-blur-md transition duration-300 hover:-translate-y-1.5 motion-reduce:hover:translate-y-0 sm:p-7 ${feature.card}`}
      style={{ animationDelay: `${Math.min(index * 70, 350)}ms` }}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${feature.bar}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full blur-2xl transition duration-300 group-hover:scale-125 ${feature.orb}`}
      />

      <div className="relative flex items-start justify-between gap-3">
        <span
          className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl border shadow-[0_12px_24px_-16px_rgba(24,40,32,0.5)] ${feature.tile}`}
        >
          <Icon size={22} aria-hidden="true" />
        </span>
        <span className="badge-pill shrink-0 whitespace-nowrap border-emerald-700/30 text-emerald-900">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
          {t('landing.features.liveBadge')} · {feature.phase}
        </span>
      </div>

      <h3
        className={`relative mt-6 font-display text-xl font-semibold leading-snug tracking-[-0.01em] text-ink-950 transition-colors ${feature.titleHover}`}
      >
        {t(`landing.features.${feature.key}.title`)}
      </h3>
      <p className="relative mt-3 flex-1 text-sm leading-relaxed text-ink-600">
        {t(`landing.features.${feature.key}.description`)}
      </p>
      <span
        className={`relative mt-6 inline-flex items-center gap-1.5 text-sm font-semibold transition ${feature.link}`}
      >
        {t('common.openModule')}
        <ArrowUpRight
          size={16}
          className="transition duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          aria-hidden="true"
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
      value: `${liveModules} / ${MODULES.length}`,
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
      icon: ShieldAlert,
      iconClass: 'text-amber-700',
      value: t('landing.metrics.advisoryValue'),
      labelKey: 'landing.metrics.advisoryLabel',
      noteKey: 'landing.metrics.advisoryNote',
    },
  ]

  return (
    <>
      {/* ------------------------------------------------------------------ */}
      {/* HERO — calm riverside editorial canvas with floating cards          */}
      {/* ------------------------------------------------------------------ */}
      <section className="relative isolate overflow-hidden pb-12 sm:pb-16 lg:pb-20">
        {/* Hero stage: fills the viewport below the 72px header and centers the
            headline, CTAs and Zone preview card comfortably above the fold. */}
        <div className="relative flex min-h-[calc(100vh-4rem)] items-center overflow-hidden pb-12 pt-12 sm:pt-16 lg:pt-20 [@media(min-width:1024px)_and_(max-height:850px)]:pb-8 [@media(min-width:1024px)_and_(max-height:850px)]:pt-8">
          <HeroBackdrop />

          <div className="section-shell relative z-10">
            <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 xl:gap-16">
            <div className="min-w-0">
              <div className="animate-fade-up">
                <span className="eyebrow">
                  <Sparkles size={13} aria-hidden="true" />
                  {t('landing.hero.eyebrow')}
                </span>
              </div>

              <h1
                className="animate-fade-up mt-6 font-display text-[2.15rem] font-semibold leading-[1.05] tracking-[-0.022em] text-ink-950 min-[380px]:text-[2.45rem] sm:mt-7 sm:text-[3.15rem] md:text-[3.45rem] lg:text-[3.05rem] xl:text-[3.75rem]"
                style={{ animationDelay: '60ms' }}
              >
                <span className="block">{t('landing.hero.titleLine1')}</span>
                <span className="text-gradient mt-1.5 block pb-1.5">{t('landing.hero.titleLine2')}</span>
              </h1>

              <p
                className="animate-fade-up mt-6 max-w-xl text-base leading-relaxed text-ink-700 sm:mt-7 sm:text-lg"
                style={{ animationDelay: '120ms' }}
              >
                {t('landing.hero.description')}
              </p>

              <div
                className="animate-fade-up mt-8 flex flex-col gap-3 min-[420px]:flex-row min-[420px]:items-center sm:mt-9"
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
                      className="btn btn-secondary w-full px-6 text-[15px] min-[420px]:w-auto"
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
                      className="btn btn-secondary w-full px-6 text-[15px] min-[420px]:w-auto"
                    >
                      <LogIn size={17} aria-hidden="true" />
                      {t('landing.hero.ctaSignIn')}
                    </Link>
                  </>
                )}
              </div>

              <ul
                className="animate-fade-up mt-9 grid gap-2.5 text-[13px] text-ink-900 sm:mt-10 sm:text-sm min-[470px]:grid-cols-2"
                style={{ animationDelay: '240ms' }}
              >
                {HERO_BULLETS.map((bullet) => (
                  <li
                    key={bullet.key}
                    className="flex items-start gap-2.5 rounded-xl border border-ink-950/10 bg-[#fbfaf7]/90 px-3.5 py-2.5 font-medium leading-snug text-ink-950 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.9),0_6px_16px_-12px_rgba(24,40,32,0.35)] backdrop-blur-md"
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

      <div className="section-shell relative z-10">
          {/* Live weather strip: Open-Meteo via GET /api/weather/live (default zone) */}
          <LiveWeatherStrip />

          {/* Quick-action rail */}
          <nav aria-label={t('landing.quickRail.label')} className="animate-fade-up">
            <div className="glass-card relative overflow-hidden p-3.5 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-1">
                <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-800">
                  <Sparkles size={13} aria-hidden="true" />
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
                        className="group flex min-h-[48px] items-center gap-2.5 rounded-xl border border-ink-950/[0.06] bg-paper-light/70 px-2.5 py-2 text-xs font-semibold text-ink-900 transition duration-200 hover:border-brand-700/30 hover:bg-white hover:text-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600/60 sm:px-3 sm:text-[13px]"
                      >
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-ink-950/10 bg-white text-brand-700 transition duration-200 group-hover:border-brand-700/30 group-hover:bg-brand-50">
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

          {/* Bottom floating cards: advisory preview, honest metrics, dark quick action */}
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
                    className="flex items-start gap-3 rounded-xl border border-ink-950/10 bg-paper-light/90 px-3.5 py-3"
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
                      className="flex min-w-0 flex-col rounded-xl border border-ink-950/10 bg-paper-light/90 px-3.5 py-3"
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

            <article className="relative isolate flex flex-col overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-brand-800 via-brand-900 to-brand-950 p-6 text-paper-light shadow-[0_30px_60px_-32px_rgba(6,33,26,0.7)] sm:p-7 lg:col-span-3">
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

          {/* Prototype / non-official advisory disclaimer */}
          <p className="mt-5 flex items-start gap-2.5 rounded-2xl border border-amber-700/35 bg-amber-50/95 px-4 py-3.5 text-xs leading-relaxed text-amber-950 shadow-[0_10px_26px_-22px_rgba(120,53,15,0.45)] backdrop-blur">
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
        className="relative border-y border-ink-950/[0.08] bg-white/60 py-16 sm:py-20 lg:py-24"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_100%_0%,rgba(15,76,58,0.07),transparent_60%),radial-gradient(ellipse_45%_40%_at_0%_100%,rgba(201,133,43,0.08),transparent_62%)]"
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
            <p className="flex max-w-sm items-start gap-2.5 rounded-2xl border border-amber-700/35 bg-amber-50/95 px-4 py-3 text-xs leading-relaxed text-amber-950 backdrop-blur-sm lg:shrink-0">
              <Info size={15} className="mt-0.5 shrink-0 text-amber-800" aria-hidden="true" />
              <span>{t('landing.features.plannedNote')}</span>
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
          <div className="relative overflow-hidden rounded-[2rem] border border-ink-950/10 bg-white/85 p-1.5 shadow-card-deep backdrop-blur-xl">
            <div className="relative overflow-hidden rounded-[calc(2rem-0.375rem)] bg-gradient-to-br from-white via-paper-light to-brand-50/80 px-5 py-8 sm:px-8 sm:py-10 lg:px-10 lg:py-12">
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

                  <p className="mt-6 flex items-start gap-2.5 rounded-2xl border border-amber-700/35 bg-amber-50/95 px-4 py-3 text-xs leading-relaxed text-amber-950">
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
                        className={`group relative min-w-0 overflow-hidden rounded-2xl border border-ink-950/10 bg-paper-light/95 p-4 shadow-[0_10px_24px_-22px_rgba(24,40,32,0.4)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_36px_-26px_rgba(24,40,32,0.4)] motion-reduce:hover:translate-y-0 sm:p-5 ${item.border}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full blur-2xl ${item.halo}`}
                        />
                        <div className="relative flex items-start gap-3">
                          <span
                            className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border ${item.tile}`}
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
          <div className="relative isolate overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-800 via-brand-900 to-brand-950 px-6 py-10 text-paper-light shadow-[0_34px_70px_-36px_rgba(6,33,26,0.7)] sm:px-10 sm:py-12 lg:px-14 lg:py-16">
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
                  <Sparkles size={13} aria-hidden="true" />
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
