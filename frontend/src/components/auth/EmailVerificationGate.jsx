import { useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, LogOut } from 'lucide-react'
import Logo from '../brand/Logo'
import LanguageSwitcher from '../ui/LanguageSwitcher'
import PageBackground from '../layout/PageBackground'
import EmailVerificationPending from './EmailVerificationPending'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'

/**
 * Full-screen verification prompt shown by ProtectedRoute instead of any
 * protected module while the signed-in account still has an unverified email.
 * The intended URL stays in the address bar, so verifying unlocks it directly.
 */
export default function EmailVerificationGate() {
  const { user, resendVerification, fetchVerificationStatus } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()

  // If the user verifies in another tab (opening the emailed link) and comes
  // back to this one, re-check status so the gate unlocks without a reload.
  useEffect(() => {
    const refresh = () => {
      fetchVerificationStatus().catch(() => {})
    }
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [fetchVerificationStatus])

  if (!user) return null

  return (
    <div className="relative flex min-h-screen flex-col">
      <PageBackground />

      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
        <header className="flex items-center justify-between gap-3">
          <Logo to="/" />
          <div className="flex items-center gap-1.5 sm:gap-2">
            <LanguageSwitcher />
            <button
              type="button"
              onClick={() => navigate('/logout', { replace: true })}
              className="btn btn-ghost px-3 text-sm"
            >
              <LogOut size={16} aria-hidden="true" />
              <span className="hidden sm:inline">{t('common.logout')}</span>
            </button>
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center py-8 sm:py-10">
          <section className="w-full min-w-0 max-w-lg" data-verification-gate="true">
            <div className="glass-panel p-6 sm:p-8">
              <EmailVerificationPending
                email={user.email}
                onResend={resendVerification}
                fetchStatus={fetchVerificationStatus}
              >
                <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                  <Link to="/" className="btn btn-secondary text-sm">
                    <ArrowLeft size={16} aria-hidden="true" />
                    {t('common.backHome')}
                  </Link>
                </div>
              </EmailVerificationPending>
            </div>
            <p className="mt-4 text-center text-xs leading-relaxed text-ink-600">
              {t('auth.verify.gateNote')}
            </p>
          </section>
        </main>

        <p className="pb-1 text-center text-[11px] tracking-wide text-ink-600">
          {t('auth.panel.footerNote')}
        </p>
      </div>
    </div>
  )
}
