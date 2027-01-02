import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Loader2,
  Mail,
  Send,
  ShieldCheck,
  Timer,
} from 'lucide-react'
import PasswordInput from '../components/ui/PasswordInput'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DEFAULT_COOLDOWN_SECONDS = 60

/** Format seconds as m:ss (e.g. 60 -> "1:00", 45 -> "0:45"). */
function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Math.ceil(Number(totalSeconds) || 0))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

function apiErrorCode(error) {
  const detail = error?.response?.data?.detail
  return (
    error?.apiCode ||
    (detail && typeof detail === 'object' ? detail.code : undefined)
  )
}

function apiRetryAfter(error, fallback = DEFAULT_COOLDOWN_SECONDS) {
  const detail = error?.response?.data?.detail
  const fromError = Number(error?.retryAfterSeconds)
  const fromDetail = Number(detail?.retry_after_seconds)
  const seconds =
    Number.isFinite(fromError) && fromError > 0
      ? fromError
      : Number.isFinite(fromDetail) && fromDetail > 0
        ? fromDetail
        : fallback
  return Math.max(1, Math.ceil(seconds))
}

/**
 * Public /forgot-password screen.
 *
 * Step 1: enter the account email and request a 6-digit code.
 * Step 2: enter the code, choose a new password, confirm it, and optionally
 * resend after the 60-second countdown.
 *
 * The backend always returns the same generic success for step 1, so the UI
 * never reveals whether an email belongs to an account either.
 */
export default function ForgotPasswordPage() {
  const { t, language } = useLanguage()
  const { forgotPassword, resetPassword, logout } = useAuth()
  const location = useLocation()

  const [step, setStep] = useState('email')
  const [email, setEmail] = useState(() =>
    typeof location.state?.email === 'string' ? location.state.email : '',
  )
  const [otp, setOtp] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  // Store a locale key + interpolation values rather than a rendered string so
  // the banner and notice re-translate immediately when EN/HI is switched.
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [resending, setResending] = useState(false)
  const [deadline, setDeadline] = useState(0)
  const [now, setNow] = useState(() => Date.now())

  const mountedRef = useRef(true)
  const submittingRef = useRef(false)
  const resendingRef = useRef(false)
  const focusOtpRef = useRef(false)
  const otpInputRef = useRef(null)
  const emailInputRef = useRef(null)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const remaining = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0
  const coolingDown = remaining > 0

  useEffect(() => {
    if (!coolingDown) return undefined
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [coolingDown])

  useEffect(() => {
    if (step === 'reset' && focusOtpRef.current) {
      focusOtpRef.current = false
      otpInputRef.current?.focus()
    }
  }, [step])

  const beginCooldown = (seconds) => {
    const value =
      Number(seconds) > 0 ? Number(seconds) : DEFAULT_COOLDOWN_SECONDS
    const stamp = Date.now()
    setNow(stamp)
    setDeadline(stamp + value * 1000)
  }

  const handleFieldChange = (field, setter) => (event) => {
    setter(event.target.value)
    if (fieldErrors[field]) {
      setFieldErrors((previous) => ({ ...previous, [field]: undefined }))
    }
    if (error) setError(null)
  }

  const handleOtpChange = (event) => {
    setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))
    if (fieldErrors.otp) {
      setFieldErrors((previous) => ({ ...previous, otp: undefined }))
    }
    if (error) setError(null)
  }

  const handleSendCode = async (event) => {
    event.preventDefault()
    if (submittingRef.current) return

    const cleanEmail = email.trim().toLowerCase()
    const nextErrors = {}
    if (!cleanEmail) nextErrors.email = t('auth.errors.emailRequired')
    else if (!EMAIL_PATTERN.test(cleanEmail) || cleanEmail.length > 254) {
      nextErrors.email = t('auth.errors.emailInvalid')
    }
    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      emailInputRef.current?.focus()
      return
    }

    submittingRef.current = true
    setSubmitting(true)
    setError(null)
    setNotice(null)
    try {
      const data = await forgotPassword({
        email: cleanEmail,
        preferredLanguage: language,
      })
      if (!mountedRef.current) return
      setEmail(cleanEmail)
      setOtp('')
      setNewPassword('')
      setConfirmPassword('')
      setFieldErrors({})
      beginCooldown(data?.resend_after_seconds ?? DEFAULT_COOLDOWN_SECONDS)
      focusOtpRef.current = true
      setStep('reset')
    } catch (err) {
      if (!mountedRef.current) return
      const status = err?.response?.status
      if (status === 429) {
        setError({
          key: 'auth.forgot.rateLimited',
          vars: { seconds: apiRetryAfter(err) },
        })
      } else if (status === 422) {
        setError({ key: 'auth.errors.validation' })
      } else if (!err?.response) {
        setError({ key: 'auth.forgot.network' })
      } else {
        setError({ key: 'auth.forgot.genericError' })
      }
    } finally {
      submittingRef.current = false
      if (mountedRef.current) setSubmitting(false)
    }
  }

  const validateReset = () => {
    const errors = {}
    if (!/^\d{6}$/.test(otp)) {
      errors.otp = t('auth.forgot.otpIncomplete')
    }

    const passwordBytes = new TextEncoder().encode(newPassword).length
    if (!newPassword) {
      errors.newPassword = t('auth.errors.passwordRequired')
    } else if (newPassword.length < 8) {
      errors.newPassword = t('auth.errors.passwordShort')
    } else if (passwordBytes > 72) {
      errors.newPassword = t('auth.errors.passwordLong')
    } else if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      errors.newPassword = t('auth.errors.passwordWeak')
    }

    if (!confirmPassword) {
      errors.confirmPassword = t('auth.errors.confirmRequired')
    } else if (confirmPassword !== newPassword) {
      errors.confirmPassword = t('auth.errors.passwordMismatch')
    }

    return errors
  }

  const handleReset = async (event) => {
    event.preventDefault()
    if (submittingRef.current) return

    const nextErrors = validateReset()
    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      setError(null)
      if (nextErrors.otp) otpInputRef.current?.focus()
      return
    }

    submittingRef.current = true
    setSubmitting(true)
    setError(null)
    setNotice(null)
    try {
      await resetPassword({
        email: email.trim().toLowerCase(),
        otp,
        newPassword,
      })
      if (!mountedRef.current) return
      // The backend revoked every older JWT for this account; clear any local
      // session too so "Go to login" opens a clean login screen.
      logout()
      setDeadline(0)
      setOtp('')
      setNewPassword('')
      setConfirmPassword('')
      setStep('success')
    } catch (err) {
      if (!mountedRef.current) return
      const status = err?.response?.status
      const code = apiErrorCode(err)
      let nextError
      if (!err?.response) {
        nextError = { key: 'auth.forgot.network' }
      } else if (status === 429 && code === 'too_many_attempts') {
        nextError = { key: 'auth.forgot.tooManyAttempts' }
      } else if (status === 429) {
        nextError = {
          key: 'auth.forgot.rateLimited',
          vars: { seconds: apiRetryAfter(err) },
        }
      } else if (code === 'otp_expired') {
        nextError = { key: 'auth.forgot.expiredOtp' }
      } else if (code === 'invalid_otp' || status === 400) {
        nextError = { key: 'auth.forgot.invalidOtp' }
      } else if (status === 422) {
        nextError = { key: 'auth.errors.validation' }
      } else {
        nextError = { key: 'auth.forgot.genericError' }
      }
      setError(nextError)
      if (
        code === 'invalid_otp' ||
        code === 'otp_expired' ||
        code === 'too_many_attempts'
      ) {
        otpInputRef.current?.focus()
      }
    } finally {
      submittingRef.current = false
      if (mountedRef.current) setSubmitting(false)
    }
  }

  const handleResend = async () => {
    if (resendingRef.current || coolingDown) return
    resendingRef.current = true
    setResending(true)
    setError(null)
    setNotice(null)
    try {
      const data = await forgotPassword({
        email: email.trim().toLowerCase(),
        preferredLanguage: language,
      })
      if (!mountedRef.current) return
      setOtp('')
      setFieldErrors((previous) => ({ ...previous, otp: undefined }))
      beginCooldown(data?.resend_after_seconds ?? DEFAULT_COOLDOWN_SECONDS)
      setNotice('auth.forgot.resendSuccess')
      otpInputRef.current?.focus()
    } catch (err) {
      if (!mountedRef.current) return
      const status = err?.response?.status
      if (status === 429) {
        const seconds = apiRetryAfter(err)
        beginCooldown(seconds)
        setError({
          key: 'auth.forgot.rateLimited',
          vars: { seconds },
        })
      } else if (!err?.response) {
        setError({ key: 'auth.forgot.network' })
      } else {
        setError({ key: 'auth.forgot.genericError' })
      }
    } finally {
      resendingRef.current = false
      if (mountedRef.current) setResending(false)
    }
  }

  const handleChangeEmail = () => {
    setStep('email')
    setOtp('')
    setNewPassword('')
    setConfirmPassword('')
    setFieldErrors({})
    setError(null)
    setNotice(null)
    setDeadline(0)
  }

  const badge = (
    <span className="badge-pill gap-1.5 px-3 py-1.5 text-[10px] tracking-[0.16em] text-brand-700">
      <KeyRound size={12} aria-hidden="true" />
      {t('auth.forgot.eyebrow')}
    </span>
  )

  const errorBanner = error ? (
    <div
      role="alert"
      aria-live="assertive"
      data-testid="forgot-error"
      className="flex items-start gap-2.5 rounded-xl border border-rose-600/30 bg-rose-600/10 px-4 py-3 text-left text-sm leading-relaxed text-rose-800"
    >
      <AlertCircle
        size={18}
        className="mt-0.5 shrink-0 text-rose-700"
        aria-hidden="true"
      />
      <span>{t(error.key, error.vars)}</span>
    </div>
  ) : null

  if (step === 'success') {
    return (
      <div
        className="glass-panel p-4 text-center sm:p-8"
        data-forgot-password="success"
      >
        <div className="flex justify-center">{badge}</div>
        <span className="mx-auto mt-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-brand-600/25 bg-brand-600/10 text-brand-700 sm:mt-5 sm:h-14 sm:w-14">
          <CheckCircle2 size={28} aria-hidden="true" />
        </span>
        <h1 className="mt-2 font-display text-[22px] font-bold leading-tight tracking-tight text-ink-950 sm:mt-4 sm:text-3xl">
          {t('auth.forgot.successTitle')}
        </h1>
        <p className="mt-1 text-[13px] leading-snug text-ink-600 sm:mt-2 sm:text-sm sm:leading-relaxed">
          {t('auth.forgot.successBody')}
        </p>
        <div className="mt-3 space-y-2 sm:mt-6 sm:space-y-2.5">
          <Link
            to="/login"
            state={{ email: email.trim().toLowerCase() || undefined }}
            className="btn btn-primary w-full"
          >
            {t('auth.forgot.goToLogin')}
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
          <Link to="/" className="btn btn-ghost w-full text-sm">
            {t('common.backHome')}
          </Link>
        </div>
      </div>
    )
  }

  if (step === 'email') {
    return (
      <div className="glass-panel p-4 sm:p-8" data-forgot-password="email">
        <div>
          <div className="flex items-center justify-between gap-2">
            {badge}
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-600">
              {t('auth.forgot.stepLabel', { step: 1 })}
            </span>
          </div>
          <h1 className="mt-2 font-display text-[22px] font-bold leading-tight tracking-tight text-ink-950 sm:mt-4 sm:text-3xl">
            {t('auth.forgot.title')}
          </h1>
          <p className="mt-1 text-[13px] leading-snug text-ink-600 sm:mt-2 sm:text-sm sm:leading-relaxed">
            {t('auth.forgot.subtitle')}
          </p>
        </div>

        <form onSubmit={handleSendCode} noValidate className="mt-3 space-y-2.5 sm:mt-7 sm:space-y-5">
          <div>
            <label htmlFor="forgot-email" className="field-label">
              {t('auth.fields.email')}
            </label>
            <div className="relative">
              <Mail
                size={17}
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-600"
                aria-hidden="true"
              />
              <input
                ref={emailInputRef}
                id="forgot-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                placeholder={t('auth.fields.emailPlaceholder')}
                value={email}
                onChange={handleFieldChange('email', setEmail)}
                disabled={submitting}
                aria-invalid={fieldErrors.email ? 'true' : undefined}
                aria-describedby={
                  fieldErrors.email ? 'forgot-email-error' : undefined
                }
                className={`input-field pl-11 ${fieldErrors.email ? 'input-field-error' : ''}`}
              />
            </div>
            {fieldErrors.email ? (
              <p id="forgot-email-error" className="field-error" role="alert">
                <AlertCircle
                  size={14}
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{fieldErrors.email}</span>
              </p>
            ) : null}
          </div>

          {errorBanner}

          <button
            type="submit"
            disabled={submitting}
            aria-busy={submitting}
            data-action="send-reset-code"
            className="btn btn-primary w-full"
          >
            {submitting ? (
              <Loader2 size={18} className="animate-spin" aria-hidden="true" />
            ) : (
              <Send size={17} aria-hidden="true" />
            )}
            {submitting
              ? t('auth.forgot.sendingCode')
              : t('auth.forgot.sendCode')}
          </button>
        </form>

        <p className="mt-2 flex flex-wrap items-center justify-center gap-x-1 text-center text-sm text-ink-600 sm:mt-5">
          <span>{t('auth.forgot.remembered')}</span>
          <Link
            to="/login"
            state={{ email: email.trim() || undefined }}
            className="link-accent inline-flex min-h-[44px] items-center"
          >
            {t('auth.forgot.backToLogin')}
          </Link>
        </p>
      </div>
    )
  }

  return (
    <div className="glass-panel p-4 sm:p-8" data-forgot-password="reset">
      <div>
        <div className="flex items-center justify-between gap-2">
          {badge}
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-600">
            {t('auth.forgot.stepLabel', { step: 2 })}
          </span>
        </div>
        <h1 className="mt-2 font-display text-[22px] font-bold leading-tight tracking-tight text-ink-950 sm:mt-4 sm:text-3xl">
          {t('auth.forgot.step2Title')}
        </h1>
        <p className="mt-1 break-words text-[13px] leading-snug text-ink-600 sm:mt-2 sm:text-sm sm:leading-relaxed">
          {t('auth.forgot.step2Subtitle', { email })}
        </p>
      </div>

      {notice ? (
        <div
          role="status"
          data-callout="reset-code-resent"
          className="mt-2.5 flex items-start gap-2.5 rounded-xl border border-brand-600/25 bg-brand-600/[0.08] px-3 py-2.5 text-left text-[13px] leading-snug text-brand-900 sm:mt-4 sm:px-4 sm:py-3 sm:text-sm sm:leading-relaxed"
        >
          <CheckCircle2
            size={18}
            className="mt-0.5 shrink-0 text-brand-700"
            aria-hidden="true"
          />
          <span>{t(notice)}</span>
        </div>
      ) : null}

      <form onSubmit={handleReset} noValidate className="mt-3 space-y-2.5 text-left sm:mt-6 sm:space-y-4">
        <div>
          <label htmlFor="forgot-otp" className="field-label">
            {t('auth.forgot.otpLabel')}
          </label>
          <input
            ref={otpInputRef}
            id="forgot-otp"
            name="otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            placeholder={t('auth.forgot.otpPlaceholder')}
            value={otp}
            onChange={handleOtpChange}
            disabled={submitting}
            aria-invalid={fieldErrors.otp ? 'true' : undefined}
            aria-describedby={
              fieldErrors.otp ? 'forgot-otp-error' : 'forgot-otp-hint'
            }
            className={`input-field text-center text-2xl font-bold tracking-[0.42em] placeholder:text-base placeholder:font-normal placeholder:tracking-normal ${
              fieldErrors.otp ? 'input-field-error' : ''
            }`}
          />
          {fieldErrors.otp ? (
            <p id="forgot-otp-error" className="field-error" role="alert">
              <AlertCircle
                size={14}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <span>{fieldErrors.otp}</span>
            </p>
          ) : (
            <p
              id="forgot-otp-hint"
              className="mt-1.5 text-xs leading-relaxed text-ink-600"
            >
              {t('auth.forgot.securityNote')}
            </p>
          )}
        </div>

        <PasswordInput
          id="forgot-new-password"
          label={t('auth.forgot.newPassword')}
          value={newPassword}
          onChange={handleFieldChange('newPassword', setNewPassword)}
          placeholder={t('auth.fields.newPasswordPlaceholder')}
          autoComplete="new-password"
          hint={t('auth.forgot.passwordHint')}
          error={fieldErrors.newPassword}
        />

        <PasswordInput
          id="forgot-confirm-password"
          label={t('auth.forgot.confirmPassword')}
          value={confirmPassword}
          onChange={handleFieldChange('confirmPassword', setConfirmPassword)}
          placeholder={t('auth.fields.confirmPlaceholder')}
          autoComplete="new-password"
          error={fieldErrors.confirmPassword}
        />

        {errorBanner}

        <button
          type="submit"
          disabled={submitting}
          aria-busy={submitting}
          data-action="reset-password"
          className="btn btn-primary w-full"
        >
          {submitting ? (
            <Loader2 size={18} className="animate-spin" aria-hidden="true" />
          ) : (
            <ShieldCheck size={17} aria-hidden="true" />
          )}
          {submitting ? t('auth.forgot.resetting') : t('auth.forgot.reset')}
        </button>
      </form>

      <div className="mt-3 border-t border-ink-950/10 pt-3 sm:mt-4 sm:pt-4">
        <button
          type="button"
          data-action="resend-reset-code"
          onClick={handleResend}
          disabled={resending || coolingDown}
          aria-disabled={resending || coolingDown}
          className="btn btn-secondary w-full"
        >
          {resending ? (
            <Loader2 size={18} className="animate-spin" aria-hidden="true" />
          ) : (
            <Send size={16} aria-hidden="true" />
          )}
          {resending ? t('auth.forgot.resending') : t('auth.forgot.resend')}
        </button>

        {coolingDown ? (
          <p
            data-testid="reset-resend-cooldown"
            role="timer"
            className="mt-2.5 flex items-center justify-center gap-1.5 text-xs font-semibold text-ink-700"
          >
            <Timer size={14} aria-hidden="true" />
            {t('auth.forgot.resendCooldown', {
              time: formatCountdown(remaining),
            })}
          </p>
        ) : null}

        <div className="mt-2 flex flex-col items-center gap-1 text-center text-xs text-ink-600 sm:mt-4 sm:gap-2">
          <button
            type="button"
            onClick={handleChangeEmail}
            data-action="change-reset-email"
            className="link-accent inline-flex min-h-[44px] items-center gap-1 font-semibold"
          >
            <ArrowLeft size={13} aria-hidden="true" />
            {t('auth.forgot.changeEmail')}
          </button>
          <p className="flex flex-wrap items-center justify-center gap-x-1">
            <span>{t('auth.forgot.remembered')}</span>
            <Link
              to="/login"
              state={{ email: email.trim() || undefined }}
              className="link-accent inline-flex min-h-[44px] items-center"
            >
              {t('auth.forgot.backToLogin')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
