import { ShieldCheck, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import Logo from '../brand/Logo'
import LanguageSwitcher from '../ui/LanguageSwitcher'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'

const linkClass =
  'inline-flex min-h-[44px] items-center rounded-lg text-sm text-ink-600 transition duration-200 hover:text-brand-800'

// Evaluated once per page load rather than on every render.
const CURRENT_YEAR = new Date().getFullYear()

export default function Footer() {
  const { t } = useLanguage()
  const { user, isAdmin } = useAuth()
  const year = CURRENT_YEAR

  return (
    <footer className="relative mt-20 border-t border-ink-950/10 bg-white/75 sm:mt-24">
      {/* Quiet emerald hairline across the top of the footer */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-700/40 to-transparent"
      />

      <div className="section-shell py-12 lg:py-14">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-[1.35fr_0.65fr_0.7fr_1.2fr] lg:gap-8">
          <div>
            <Logo />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-ink-600">{t('brand.tagline')}</p>
            <p className="mt-3 max-w-sm text-xs leading-relaxed text-ink-600">{t('footer.note')}</p>
            <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
              <span className="h-1.5 w-6 rounded-full bg-electric-cyan" />
              <span className="h-1.5 w-6 rounded-full bg-electric-indigo" />
              <span className="h-1.5 w-6 rounded-full bg-electric-emerald" />
              <span className="h-1.5 w-6 rounded-full bg-electric-amber" />
              <span className="h-1.5 w-6 rounded-full bg-electric-coral" />
            </div>
          </div>

          <div>
            <h2 className="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-600">
              {t('footer.explore')}
            </h2>
            <ul className="mt-3">
              <li>
                <Link to="/" className={linkClass}>
                  {t('nav.home')}
                </Link>
              </li>
              <li>
                <Link to="/about" className={linkClass}>
                  {t('nav.about')}
                </Link>
              </li>
              <li>
                <Link to="/#how-it-works" className={linkClass}>
                  {t('nav.howItWorks')}
                </Link>
              </li>
              <li>
                <Link to="/#features" className={linkClass}>
                  {t('nav.features')}
                </Link>
              </li>
              <li>
                <Link to="/#readiness" className={linkClass}>
                  {t('footer.readiness')}
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-600">
              {t('footer.account')}
            </h2>
            <ul className="mt-3">
              {user ? (
                <>
                  <li>
                    <Link to="/dashboard" className={linkClass}>
                      {t('nav.dashboard')}
                    </Link>
                  </li>
                  <li>
                    <Link to="/profile" className={linkClass}>
                      {t('modules.profile.title')}
                    </Link>
                  </li>
                  {isAdmin ? (
                    <li>
                      <Link to="/admin" className={linkClass}>
                        {t('nav.admin')}
                      </Link>
                    </li>
                  ) : null}
                </>
              ) : (
                <>
                  <li>
                    <Link to="/login" className={linkClass}>
                      {t('common.login')}
                    </Link>
                  </li>
                  <li>
                    <Link to="/signup" className={linkClass}>
                      {t('common.signup')}
                    </Link>
                  </li>
                </>
              )}
            </ul>
          </div>

          <div>
            <div className="rounded-2xl border border-amber-600/25 bg-amber-50/80 p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-amber-600/25 bg-amber-100/70 text-amber-800">
                  <ShieldCheck size={16} aria-hidden="true" />
                </span>
                <h2 className="font-display text-[15px] font-semibold text-ink-950">
                  {t('footer.disclaimerTitle')}
                </h2>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-ink-700">
                {t('footer.disclaimer')}
              </p>
            </div>
            <p className="mt-4 flex items-start gap-2.5 text-xs leading-relaxed text-ink-600">
              <Users size={15} className="mt-0.5 shrink-0 text-brand-700" aria-hidden="true" />
              <span>
                <span className="font-semibold text-ink-900">{t('footer.team')}</span>
                <br />
                {t('footer.challenge')}
              </span>
            </p>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-4 border-t border-ink-950/[0.07] pt-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1.5 text-xs text-ink-600">
            <p>{t('footer.rights', { year })}</p>
            <p className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
              {t('common.phase4')} · {t('common.prototype')}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-ink-600">{t('common.language')}</span>
            <LanguageSwitcher />
          </div>
        </div>
      </div>
    </footer>
  )
}
