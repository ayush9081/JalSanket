import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertCircle, ArrowRight, BadgeCheck, Info, Loader2, MailCheck } from 'lucide-react'
import OtpVerificationForm from '../components/auth/OtpVerificationForm'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { getHomePath } from '../utils/authRedirect'

/**
 * Public /verify-email screen.
 *
 * Primary flow: enter the 6-digit code sent by email, then request a fresh
 * code after the resend countdown. Signed-in users only need the code; signed
 * out visitors also confirm their account email on this screen.
 *
 * Legacy /verify-email?token=... links from older emails are still consumed
 * through the link endpoint so existing messages keep working.
 */
export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams()
  const token = (searchParams.get('token') || '').trim()
  const { user, loading, verifyEmail, fetchVerificationStatus } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const location = useLocation()
  // When an unverified account signs in, LoginPage forwards the email and the
  // backend's fresh-code metadata here instead of creating a session.
  const loginState =
    !user && location.state?.fromLogin ? location.state : null
  const guestEmail =
    typeof loginState?.email === 'string' ? loginState.email.trim() : ''
  const loginNotice = loginState
    ? loginState.sent
      ? t('auth.verify.loginCodeSent', { email: guestEmail })
      : loginState.deliveryConfigured
        ? t('auth.verify.loginCodeCooldown', { email: guestEmail })
        : ''
    : ''
  const startedRef = useRef(false)
  const [otpVerified, setOtpVerified] = useState(false)
  const [legacy, setLegacy] = useState(() => ({
    status: token ? 'verifying' : 'idle',
    errorKey: '',
  }))

  useEffect(() => {
    if (!token || startedRef.current) return
    startedRef.current = true
    // Link tokens are single-use. `startedRef` ensures React StrictMode's
    // double-effect invocation submits the token exactly once.
    verifyEmail(token)
      .then(() => setLegacy({ status: 'success', errorKey: '' }))
      .catch((error) => {
        const detail = error?.response?.data?.detail
        const code = typeof detail === 'object' && detail !== null ? detail.code : undefined
        const status = error?.response?.status
        let errorKey = 'auth.verify.invalidToken'
        if (!error?.response) errorKey = 'auth.verify.verifyNetwork'
        else if (status === 429) errorKey = 'auth.verify.rateLimited'
        else if (code === 'token_expired') errorKey = 'auth.verify.expiredToken'
        setLegacy({ status: 'error', errorKey })
      })
  }, [token, verifyEmail])

  const verifiedBySession = !token && !loading && Boolean(user?.email_verified)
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

  if (token && legacy.status === 'verifying') {
    return (
      <div className="glass-panel p-4 text-center sm:p-8" data-verify-page="verifying">
        <div className="flex justify-center">{badge}</div>
        <span className="mx-auto mt-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl sm:mt-5 sm:h-14 sm:w-14 border border-brand-600/20 bg-brand-600/[0.08] text-brand-700">
          <Loader2 size={26} className="animate-spin" aria-hidden="true" />
        </span>
        <h1 className="mt-2 font-display text-[22px] font-bold leading-tight tracking-tight text-ink-950 sm:mt-4 sm:text-3xl">
          {t('auth.verify.verifyingTitle')}
        </h1>
        <p className="mt-1 text-[13px] leading-snug text-ink-600 sm:mt-2 sm:text-sm sm:leading-relaxed">
          {t('auth.verify.verifyingBody')}
        </p>
      </div>
    )
  }

  if (
    (token && legacy.status === 'success') ||
    verifiedBySession ||
    (!token && otpVerified)
  ) {
    return (
      <div className="glass-panel p-4 text-center sm:p-8" data-verify-page="success">
        <div className="flex justify-center">{badge}</div>
        <span className="mx-auto mt-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl sm:mt-5 sm:h-14 sm:w-14 border border-brand-600/25 bg-brand-600/10 text-brand-700">
          <BadgeCheck size={28} aria-hidden="true" />
        </span>
        <h1 className="mt-2 font-display text-[22px] font-bold leading-tight tracking-tight text-ink-950 sm:mt-4 sm:text-3xl">
          {t('auth.verify.successTitle')}
        </h1>
        <p className="mt-1 text-[13px] leading-snug text-ink-600 sm:mt-2 sm:text-sm sm:leading-relaxed">
          {t('auth.verify.successBody')}
        </p>
        <div className="mt-3 space-y-2 sm:mt-6 sm:space-y-2.5">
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

  if (token && legacy.status === 'error') {
    return (
      <div className="glass-panel p-4 text-center sm:p-8" data-verify-page="error">
        <div className="flex justify-center">{badge}</div>
        <span className="mx-auto mt-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl sm:mt-5 sm:h-14 sm:w-14 border border-rose-600/25 bg-rose-600/10 text-rose-700">
          <AlertCircle size={28} aria-hidden="true" />
        </span>
        <h1 className="mt-2 font-display text-[22px] font-bold leading-tight tracking-tight text-ink-950 sm:mt-4 sm:text-3xl">
          {t('auth.verify.errorTitle')}
        </h1>
        <div
          role="alert"
          className="mt-3 flex items-start gap-2.5 rounded-xl border border-rose-600/30 bg-rose-600/10 px-3 py-2.5 text-left text-[13px] leading-snug text-rose-800 sm:mt-4 sm:px-4 sm:py-3 sm:text-sm sm:leading-relaxed"
        >
          <AlertCircle size={18} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
          <span>
            {legacy.errorKey === 'auth.verify.rateLimited'
              ? t('auth.verify.rateLimited', { seconds: 60 })
              : t(legacy.errorKey || 'auth.verify.invalidToken')}
          </span>
        </div>
        <p className="mt-2 text-[13px] leading-snug text-ink-600 sm:mt-3 sm:text-sm sm:leading-relaxed">{t('auth.verify.errorBody')}</p>
        <div className="mt-3 space-y-2 sm:mt-6 sm:space-y-2.5">
          <Link to={user ? '/verify-email' : '/login'} className="btn btn-primary w-full">
            {user ? t('auth.verify.enterCodeCta') : t('auth.verify.goToLogin')}
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
          {homeLink}
        </div>
      </div>
    )
  }

  // Primary 6-digit OTP screen.
  return (
    <div className="glass-panel p-4 sm:p-8" data-verify-page="otp">
      <div className="text-center">
        <div className="flex justify-center">{badge}</div>
        <span className="mx-auto mt-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl sm:mt-5 sm:h-14 sm:w-14 border border-brand-600/20 bg-brand-600/[0.08] text-brand-700">
          <MailCheck size={26} aria-hidden="true" />
        </span>
        <h1 className="mt-2 font-display text-[22px] font-bold leading-tight tracking-tight text-ink-950 sm:mt-4 sm:text-3xl">
          {t('auth.verify.pendingTitle')}
        </h1>
        <p className="mt-1 break-words text-[13px] leading-snug text-ink-600 sm:mt-2 sm:text-sm sm:leading-relaxed">
          {user
            ? t('auth.verify.pendingDescription', { email: user.email })
            : guestEmail
              ? t('auth.verify.pendingDescription', { email: guestEmail })
              : t('auth.verify.enterEmailAndCode')}
        </p>
      </div>

      {loginNotice ? (
        <div
          role="status"
          data-callout="login-code"
          className="mt-3 flex items-start gap-2.5 rounded-xl border border-brand-600/25 bg-brand-600/[0.08] px-3 py-2.5 text-left text-[13px] leading-snug text-brand-900 sm:mt-4 sm:px-4 sm:py-3 sm:text-sm sm:leading-relaxed"
        >
          <Info size={18} className="mt-0.5 shrink-0 text-brand-700" aria-hidden="true" />
          <span>{loginNotice}</span>
        </div>
      ) : null}

      <OtpVerificationForm
        key={user?.email || guestEmail || 'guest'}
        email={user?.email || guestEmail}
        emailEditable={!user}
        deliveryConfigured={user ? null : loginState ? loginState.deliveryConfigured : null}
        initialCooldown={user ? 0 : Number(loginState?.cooldown) || 0}
        initialSent={user ? null : loginState?.sent ? true : null}
        allowResend={Boolean(user)}
        fetchStatus={user ? fetchVerificationStatus : null}
        onVerified={() => setOtpVerified(true)}
        inputId="verify-page-otp"
      />

      <p className="mt-2.5 text-center text-xs leading-relaxed text-ink-600 sm:mt-4">
        {t('auth.verify.pendingHint')}
      </p>

      <div className="mt-3 flex flex-col items-center gap-1 border-t border-ink-950/10 pt-3 text-center text-sm text-ink-600 sm:mt-5 sm:gap-2 sm:pt-4">
        {user ? (
          <Link
            to={user.email_verified ? homePath : '/'}
            className="link-accent inline-flex min-h-[44px] items-center text-xs"
          >
            {t('common.backHome')}
          </Link>
        ) : (
          <p className="flex flex-wrap items-center justify-center gap-x-1">
            <span>{t('auth.verify.haveVerified')}</span>
            <Link to="/login" className="link-accent inline-flex min-h-[44px] items-center">
              {t('auth.verify.goToLogin')}
            </Link>
          </p>
        )}
      </div>
    </div>
  )
}
