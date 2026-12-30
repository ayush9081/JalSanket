import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertCircle, ArrowRight, BadgeCheck, Loader2, MailCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { getHomePath } from '../utils/authRedirect'

/**
 * Landing page for the emailed verification link: /verify-email?token=...
 * Public — works whether or not this browser already holds a session. On
 * success the backend returns a fresh session which AuthContext applies.
 */
export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams()
  const token = (searchParams.get('token') || '').trim()
  const { user, loading, verifyEmail } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const startedRef = useRef(false)
  const [result, setResult] = useState(() => ({
    status: token ? 'verifying' : 'idle',
    errorKey: '',
  }))

  useEffect(() => {
    if (!token || startedRef.current) return
    startedRef.current = true
    // No cleanup/cancelled flag on purpose: React StrictMode re-runs effects
    // while the first request is still in flight, and this call is idempotent.
    verifyEmail(token)
      .then(() => setResult({ status: 'success', errorKey: '' }))
      .catch((error) => {
        const detail = error?.response?.data?.detail
        const code = typeof detail === 'object' && detail !== null ? detail.code : undefined
        let errorKey = 'auth.verify.invalidToken'
        if (!error?.response) errorKey = 'auth.verify.verifyNetwork'
        else if (code === 'token_expired') errorKey = 'auth.verify.expiredToken'
        setResult({ status: 'error', errorKey })
      })
  }, [token, verifyEmail])

  let status = result.status
  if (!token && result.status === 'idle') {
    // No token in the URL: already-verified accounts get a shortcut instead.
    status = !loading && user?.email_verified ? 'success' : 'missing'
  }

  const homePath = user ? getHomePath(user) : '/dashboard'
  const dashboardLabel =
    user?.role === 'admin' ? t('auth.verify.goToAdmin') : t('auth.verify.goToDashboard')

  const badge = (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-600/20 bg-brand-600/[0.07] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-brand-700">
      <MailCheck size={12} aria-hidden="true" />
      {t('auth.verify.eyebrow')}
    </span>
  )

  const homeLink = (
    <Link to="/" className="btn btn-ghost w-full text-sm">
      {t('common.backHome')}
    </Link>
  )

  if (status === 'verifying') {
    return (
      <div className="glass-panel p-6 text-center sm:p-8" data-verify-page="verifying">
        <div className="flex justify-center">{badge}</div>
        <span className="mx-auto mt-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-brand-600/20 bg-brand-600/[0.08] text-brand-700">
          <Loader2 size={26} className="animate-spin" aria-hidden="true" />
        </span>
        <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-ink-950 sm:text-3xl">
          {t('auth.verify.verifyingTitle')}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-600">
          {t('auth.verify.verifyingBody')}
        </p>
      </div>
    )
  }

  if (status === 'success') {
    return (
      <div className="glass-panel p-6 text-center sm:p-8" data-verify-page="success">
        <div className="flex justify-center">{badge}</div>
        <span className="mx-auto mt-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-brand-600/25 bg-brand-600/10 text-brand-700">
          <BadgeCheck size={28} aria-hidden="true" />
        </span>
        <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-ink-950 sm:text-3xl">
          {t('auth.verify.successTitle')}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-600">
          {t('auth.verify.successBody')}
        </p>
        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            onClick={() => navigate(user ? homePath : '/login', { replace: true })}
            className="btn btn-primary w-full"
          >
            {user ? dashboardLabel : t('auth.verify.goToLogin')}
            <ArrowRight size={17} aria-hidden="true" />
          </button>
          {homeLink}
        </div>
      </div>
    )
  }

  const isMissing = status === 'missing'

  return (
    <div className="glass-panel p-6 text-center sm:p-8" data-verify-page={status}>
      <div className="flex justify-center">{badge}</div>
      <span className="mx-auto mt-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-600/25 bg-rose-600/10 text-rose-700">
        <AlertCircle size={28} aria-hidden="true" />
      </span>
      <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-ink-950 sm:text-3xl">
        {t('auth.verify.errorTitle')}
      </h1>
      <div
        role="alert"
        className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-600/30 bg-rose-600/10 px-4 py-3 text-left text-sm leading-relaxed text-rose-800"
      >
        <AlertCircle size={18} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
        <span>
          {isMissing ? t('auth.verify.missingToken') : t(result.errorKey || 'auth.verify.invalidToken')}
        </span>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-ink-600">{t('auth.verify.errorBody')}</p>
      <div className="mt-6 space-y-2.5">
        {user ? (
          <Link to={homePath} className="btn btn-primary w-full">
            {dashboardLabel}
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        ) : (
          <Link to="/login" className="btn btn-primary w-full">
            {t('auth.verify.goToLogin')}
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        )}
        {homeLink}
      </div>
    </div>
  )
}
