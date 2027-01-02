import {
  BellRing,
  CloudSun,
  Crown,
  ExternalLink,
  Globe,
  LayoutDashboard,
  Map,
  ShieldCheck,
  Siren,
  UserRound,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import Logo from '../brand/Logo'
import LanguageSwitcher from '../ui/LanguageSwitcher'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'

const linkClass =
  'group inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-lg text-[13px] font-medium leading-snug text-ink-600 transition-colors duration-200 hover:text-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600/70 focus-visible:ring-offset-2 focus-visible:ring-offset-paper sm:gap-2 sm:text-sm'

const EXPLORE_LINKS = [
  { to: '/', key: 'nav.home' },
  { to: '/about', key: 'nav.about' },
  { to: '/#how-it-works', key: 'nav.howItWorks' },
  { to: '/#features', key: 'nav.features' },
  { to: '/#readiness', key: 'footer.readiness' },
]

const ACCOUNT_LINKS = [
  { to: '/dashboard', key: 'nav.dashboard', icon: LayoutDashboard },
  { to: '/profile', key: 'modules.profile.title', icon: UserRound },
  { to: '/map', key: 'modules.map.title', icon: Map },
  { to: '/alerts', key: 'nav.alerts', icon: BellRing },
]

const TEAM_MEMBERS = [
  { name: 'Ayush Kumar', initials: 'AK', roleKey: 'footer.roles.lead', lead: true },
  { name: 'Yash Singh', initials: 'YS', roleKey: 'footer.roles.member' },
  { name: 'Himanshu Raj', initials: 'HR', roleKey: 'footer.roles.member' },
]

const ACCENT_SEGMENTS = [
  'w-7 bg-electric-cyan',
  'w-4 bg-electric-indigo',
  'w-5 bg-electric-emerald',
  'w-3 bg-electric-amber',
  'w-4 bg-electric-coral',
]

const HAIRLINE = 'border-ink-950/[0.07]'

// Evaluated once per page load rather than on every render.
const CURRENT_YEAR = new Date().getFullYear()

function ColumnHeading({ id, children }) {
  return (
    <h2
      id={id}
      className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-ink-600 sm:text-[11px] sm:tracking-[0.18em]"
    >
      <span className="h-1 w-1 rounded-full bg-brand-600" aria-hidden="true" />
      {children}
    </h2>
  )
}

export default function Footer() {
  const { t } = useLanguage()
  const { user, isAdmin } = useAuth()
  const year = CURRENT_YEAR

  return (
    <footer className="relative mt-12 bg-[#e6ebf2] pb-6 pt-2 sm:mt-20 sm:pb-10">
      <div className="section-shell">
        <div className="neu-raised-lg rounded-[1.75rem] border border-white/70 px-4 py-6 sm:rounded-[2rem] sm:px-8 sm:py-10 lg:px-12 lg:py-12">
          {/* Top: brand + navigation + honest by design */}
          <div className="grid grid-cols-1 gap-y-5 sm:grid-cols-2 sm:gap-x-8 sm:gap-y-8 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,0.72fr)_minmax(0,0.86fr)_minmax(0,1.35fr)] xl:gap-x-0 xl:gap-y-0">
            {/* Brand */}
            <div className="sm:col-span-2 xl:col-span-1 xl:pr-8">
              <Logo />
              <p className="mt-2.5 max-w-md text-[13px] font-medium leading-snug text-ink-700 sm:mt-3.5 sm:text-sm">
                {t('footer.brandTagline')}
              </p>
              <div className="mt-3.5 flex items-center gap-1.5 sm:mt-5" aria-hidden="true">
                {ACCENT_SEGMENTS.map((segment) => (
                  <span key={segment} className={`h-1.5 rounded-full ${segment}`} />
                ))}
              </div>
            </div>

            {/* Explore + Account share a 2-column grid on phones */}
            <div className={`grid grid-cols-2 gap-x-4 border-t ${HAIRLINE} pt-5 sm:contents`}>
            {/* Explore */}
            <nav
              aria-labelledby="footer-explore-heading"
              className={`min-w-0 ${HAIRLINE} sm:border-t-0 sm:pt-0 xl:border-l xl:pl-7 xl:pr-6`}
            >
              <ColumnHeading id="footer-explore-heading">{t('footer.explore')}</ColumnHeading>
              <ul className="mt-1.5 sm:mt-3">
                {EXPLORE_LINKS.map((link) => (
                  <li key={link.to}>
                    <Link to={link.to} className={linkClass}>
                      <span
                        aria-hidden="true"
                        className="h-1 w-1 shrink-0 rounded-full bg-ink-300 transition-colors duration-200 group-hover:bg-brand-600"
                      />
                      <span className="transition-transform duration-200 group-hover:translate-x-0.5">
                        {t(link.key)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            {/* Account */}
            <nav
              aria-labelledby="footer-account-heading"
              className={`min-w-0 ${HAIRLINE} sm:border-l sm:border-t-0 sm:pl-8 sm:pt-0 xl:pl-7 xl:pr-4`}
            >
              <ColumnHeading id="footer-account-heading">{t('footer.account')}</ColumnHeading>
              <ul className="mt-1.5 sm:mt-3">
                {ACCOUNT_LINKS.map(({ to, key, icon: Icon }) => (
                  <li key={to}>
                    <Link to={to} className={linkClass}>
                      <Icon
                        size={15}
                        aria-hidden="true"
                        className="shrink-0 text-brand-700/80 transition-colors duration-200 group-hover:text-brand-800"
                      />
                      <span>{t(key)}</span>
                    </Link>
                  </li>
                ))}
                {user && isAdmin ? (
                  <li>
                    <Link to="/admin" className={linkClass}>
                      <ShieldCheck
                        size={15}
                        aria-hidden="true"
                        className="shrink-0 text-brand-700/80 transition-colors duration-200 group-hover:text-brand-800"
                      />
                      <span>{t('nav.admin')}</span>
                    </Link>
                  </li>
                ) : null}
              </ul>
            </nav>
            </div>

            {/* Honest by design — compact inset card on phones, column on desktop */}
            <div
              className={`min-w-0 rounded-2xl border border-white/70 bg-white/50 p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:col-span-2 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 sm:pt-7 sm:shadow-none xl:col-span-1 xl:border-l xl:border-white/70 xl:pl-7 xl:pt-0`}
            >
              <div className="flex items-center gap-2">
                <ShieldCheck size={16} className="shrink-0 text-amber-700" aria-hidden="true" />
                <h2 className="font-display text-[14px] font-semibold leading-tight tracking-tight text-ink-950 sm:text-[15px]">
                  {t('footer.disclaimerTitle')}
                </h2>
              </div>
              <p className="mt-2 text-[11.5px] leading-snug text-ink-700 sm:mt-3 sm:text-xs sm:leading-relaxed">
                {t('footer.disclaimer')}
              </p>
              <p className="mt-2.5 flex items-start gap-2 text-[11.5px] leading-snug text-ink-700 sm:mt-3.5 sm:text-xs">
                <Siren size={14} className="mt-0.5 shrink-0 text-amber-700 sm:h-[15px] sm:w-[15px]" aria-hidden="true" />
                <span>
                  <span className="block font-semibold text-ink-950">
                    {t('footer.emergencyTitle')}
                  </span>
                  <span className="mt-0.5 block text-ink-600">
                    {t('footer.emergencyNote')}
                  </span>
                </span>
              </p>
              <a
                href="https://open-meteo.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex min-h-[44px] items-center gap-2 rounded-lg py-0.5 text-[11.5px] font-medium leading-snug text-ink-600 underline-offset-4 transition-colors duration-200 hover:text-brand-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600/70 focus-visible:ring-offset-2 focus-visible:ring-offset-paper sm:mt-3 sm:py-1 sm:text-xs"
              >
                <CloudSun size={15} className="shrink-0 text-brand-700" aria-hidden="true" />
                <span>
                  {t('footer.attribution')}
                  <span className="sr-only"> ({t('footer.opensInNewTab')})</span>
                </span>
                <ExternalLink size={12} className="shrink-0 text-ink-500" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Team credit */}
          <section
            aria-labelledby="footer-team-heading"
            className={`mt-6 border-t ${HAIRLINE} pt-5 sm:mt-10 sm:pt-8`}
          >
            <div className="flex flex-col gap-4 sm:gap-5 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
              <div>
                <ColumnHeading id="footer-team-heading">{t('footer.builtFor')}</ColumnHeading>
                <p className="mt-1 text-[13px] font-semibold leading-snug text-ink-900 sm:mt-1.5 sm:text-[15px]">
                  {t('footer.challenge')}
                </p>
              </div>

              <ul aria-label={t('footer.teamLabel')} className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-x-7 sm:gap-y-3.5">
                {TEAM_MEMBERS.map((member) => (
                  <li key={member.name} className="flex min-w-0 flex-col items-center gap-1.5 text-center sm:flex-row sm:gap-2.5 sm:text-left">
                    <span
                      aria-hidden="true"
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[10px] font-bold sm:h-7 sm:w-7 ${
                        member.lead
                          ? 'bg-brand-700 text-white'
                          : 'bg-brand-700/10 text-brand-800'
                      }`}
                    >
                      {member.initials}
                    </span>
                    <span className="flex min-w-0 flex-col leading-tight">
                      <span className="whitespace-nowrap text-[11px] font-semibold text-ink-950 sm:text-[13px]">
                        {member.name}
                      </span>
                      <span
                        className={`mt-0.5 flex items-center justify-center gap-0.5 text-[10px] font-medium sm:justify-start sm:gap-1 sm:text-[11px] ${
                          member.lead ? 'text-brand-800' : 'text-ink-600'
                        }`}
                      >
                        {member.lead ? <Crown size={11} aria-hidden="true" /> : null}
                        {t(member.roleKey)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Bottom bar */}
          <div className={`mt-6 border-t ${HAIRLINE} pt-4 sm:mt-8 sm:pt-5`}>
            <div className="flex flex-col items-center gap-3 text-center sm:gap-4 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:items-center lg:gap-6 lg:text-left">
              <p className="text-xs leading-relaxed text-ink-600">
                {t('footer.rights', { year })}
              </p>
              <p className="inline-flex items-center justify-center gap-2 text-xs font-semibold text-ink-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
                {t('brand.shortTagline')}
              </p>
              <div className="flex items-center justify-center gap-2 lg:justify-self-end">
                <Globe size={14} className="shrink-0 text-ink-500" aria-hidden="true" />
                <LanguageSwitcher />
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  )
}
