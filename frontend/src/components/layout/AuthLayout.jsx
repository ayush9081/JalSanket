import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import {
  ArrowLeft,
  BadgeCheck,
  Languages,
  ShieldCheck,
  Smartphone,
  Waves,
} from 'lucide-react'
import Logo from '../brand/Logo'
import LanguageSwitcher from '../ui/LanguageSwitcher'
import PageBackground from './PageBackground'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import { getHomePath, getSafeRedirect } from '../../utils/authRedirect'

const HIGHLIGHTS = [
  { key: 'point1', icon: ShieldCheck },
  { key: 'point2', icon: Languages },
  { key: 'point3', icon: Smartphone },
]

/** Shared split-screen shell for /login and /signup. */
export default function AuthLayout() {
  const { t } = useLanguage()
  const { user, loading } = useAuth()
  const location = useLocation()

  // Already signed in with a verified email? Skip the auth screens entirely.
  // Unverified accounts stay on /signup (pending panel), /login and
  // /verify-email so they can finish verifying or switch accounts. Email
  // landing pages (/verify-email, /verify-circle-email) also stay reachable
  // for signed-in users because the link may be opened in any browser, and
  // /forgot-password stays reachable so a signed-in user can still reset a
  // forgotten password (a successful reset revokes their old session).
  const isEmailLanding =
    location.pathname === '/verify-email' ||
    location.pathname === '/verify-circle-email' ||
    location.pathname === '/forgot-password'
  if (!loading && user && user.email_verified && !isEmailLanding) {
    return <Navigate to={getSafeRedirect(location.state, getHomePath(user))} replace />
  }

  return (
    <div className="relative flex min-h-screen flex-col">
      <PageBackground />

      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-3 sm:px-6 sm:py-6 lg:px-8">
        <header className="flex items-center justify-between gap-3">
          <Logo to="/" />
          <div className="flex items-center gap-1.5 sm:gap-2">
            <LanguageSwitcher />
            <Link
              to="/"
              aria-label={t('common.backHome')}
              className="btn btn-ghost min-w-[44px] px-3 text-sm"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span className="hidden sm:inline">{t('common.backHome')}</span>
            </Link>
          </div>
        </header>

        {/* grid-cols-1 = minmax(0, 1fr) so form inputs can shrink on very narrow phones */}
        <main className="grid flex-1 grid-cols-1 items-center gap-6 py-2 sm:gap-10 sm:py-8 lg:grid-cols-[1.06fr_0.94fr] lg:gap-14 lg:py-10">
          {/* Desktop brand / trust panel */}
          <section className="relative hidden lg:flex lg:flex-col lg:justify-center">
            <div
              aria-hidden="true"
              className="absolute -left-16 top-1/2 -z-10 h-72 w-72 -translate-y-1/2 rounded-full bg-brand-600/10 blur-[100px]"
            />
            <span className="eyebrow w-fit">
              <Waves size={13} aria-hidden="true" />
              {t('auth.panel.eyebrow')}
            </span>
            <h2 className="mt-6 max-w-xl font-display text-4xl font-semibold leading-[1.12] tracking-[-0.015em] text-ink-950 xl:text-[2.9rem]">
              {t('auth.panel.title')}
            </h2>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-600">
              {t('auth.panel.description')}
            </p>

            <ul className="mt-8 space-y-5">
              {HIGHLIGHTS.map(({ key, icon: Icon }) => (
                <li key={key} className="flex gap-3.5">
                  <span className="icon-tile border-brand-600/20 bg-brand-600/[0.08] text-brand-700">
                    <Icon size={19} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-ink-950">
                      {t(`auth.panel.${key}Title`)}
                    </p>
                    <p className="mt-1 max-w-md text-sm leading-relaxed text-ink-600">
                      {t(`auth.panel.${key}Description`)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-10 flex items-center gap-2 text-sm text-ink-600">
              <BadgeCheck size={17} className="shrink-0 text-brand-700" aria-hidden="true" />
              <span>{t('auth.panel.quote')}</span>
            </div>
          </section>

          {/* Form card */}
          <section className="auth-shell mx-auto w-full min-w-0 max-w-md">
            <p className="mb-2 text-center font-display text-base font-semibold leading-tight tracking-[-0.01em] text-ink-950 sm:mb-5 sm:text-xl lg:hidden">
              {t('brand.shortTagline')}
            </p>
            <Outlet />
          </section>
        </main>

        <p className="pb-0.5 text-center text-[10px] tracking-wide text-ink-600 sm:pb-1 sm:text-[11px]">
          {t('auth.panel.footerNote')}
        </p>
      </div>
    </div>
  )
}
