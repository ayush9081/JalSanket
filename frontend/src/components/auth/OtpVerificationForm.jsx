import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Info, Loader2, Send, ShieldCheck, Timer } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'

const DEFAULT_COOLDOWN_SECONDS = 60
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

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

function apiRetryAfter(error) {
  const detail = error?.response?.data?.detail
  const fromDetail = Number(detail?.retry_after_seconds)
  const fromError = Number(error?.retryAfterSeconds)
  const seconds = Number.isFinite(fromError) && fromError > 0
    ? fromError
    : Number.isFinite(fromDetail) && fromDetail > 0
      ? fromDetail
      : DEFAULT_COOLDOWN_SECONDS
  return Math.max(1, Math.ceil(seconds))
}

/**
 * 6-digit email OTP entry + resend countdown.
 *
 * Shared by the signup/gate verification panel and the dedicated
 * /verify-email screen. Handles synchronous double-submit guards, localized
 * 400/422/429/502/503 errors, and the 60-second resend cooldown.
 */
export default function OtpVerificationForm({
  email = '',
  emailEditable = false,
  deliveryConfigured = null,
  initialCooldown = 0,
  initialSent = null,
  allowResend = true,
  fetchStatus = null,
  onVerified = null,
  inputId = 'verify-email-otp',
  showStatus = true,
}) {
  const { t } = useLanguage()
  const { verifyEmailOtp, resendVerification } = useAuth()

  const mountedRef = useRef(true)
  const verifyingRef = useRef(false)
  const resendingRef = useRef(false)
  const otpInputRef = useRef(null)
  const emailInputRef = useRef(null)

  const [emailValue, setEmailValue] = useState(email || '')
  const [otp, setOtp] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [verifyFeedback, setVerifyFeedback] = useState({ tone: '', message: '' })
  const [configured, setConfigured] = useState(deliveryConfigured)
  const [startFailed, setStartFailed] = useState(
    initialSent === false && deliveryConfigured !== false,
  )
  const [resending, setResending] = useState(false)
  const [deadline, setDeadline] = useState(() =>
    initialCooldown > 0 ? Date.now() + initialCooldown * 1000 : 0,
  )
  const [now, setNow] = useState(() => Date.now())
  const [resendFeedback, setResendFeedback] = useState({ tone: '', message: '' })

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

  const beginCooldown = useCallback((seconds) => {
    const value = Number(seconds) > 0 ? Number(seconds) : DEFAULT_COOLDOWN_SECONDS
    const stamp = Date.now()
    setNow(stamp)
    setDeadline(stamp + value * 1000)
  }, [])

  // Pull the authoritative delivery/cooldown state once on mount.
  useEffect(() => {
    if (!fetchStatus) return undefined
    let cancelled = false
    fetchStatus()
      .then((status) => {
        if (cancelled || !status || resendingRef.current || verifyingRef.current) return
        setConfigured(Boolean(status.email_delivery_configured))
        if (status.resend_after_seconds > 0) {
          const stamp = Date.now()
          setNow(stamp)
          setDeadline(stamp + Number(status.resend_after_seconds) * 1000)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [fetchStatus])

  const handleOtpChange = (event) => {
    const digits = event.target.value.replace(/\D/g, '').slice(0, 6)
    setOtp(digits)
    if (verifyFeedback.tone) setVerifyFeedback({ tone: '', message: '' })
  }

  const handleEmailChange = (event) => {
    setEmailValue(event.target.value)
    if (verifyFeedback.tone) setVerifyFeedback({ tone: '', message: '' })
  }

  const handleVerify = async (event) => {
    event.preventDefault()
    if (verifyingRef.current) return

    const cleanEmail = emailValue.trim().toLowerCase()
    if (!cleanEmail) {
      setVerifyFeedback({ tone: 'error', message: t('auth.verify.emailRequired') })
      emailInputRef.current?.focus()
      return
    }
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setVerifyFeedback({ tone: 'error', message: t('auth.errors.emailInvalid') })
      emailInputRef.current?.focus()
      return
    }
    if (!/^\d{6}$/.test(otp)) {
      setVerifyFeedback({ tone: 'error', message: t('auth.verify.otpIncomplete') })
      otpInputRef.current?.focus()
      return
    }

    verifyingRef.current = true
    setSubmitting(true)
    setVerifyFeedback({ tone: '', message: '' })
    try {
      const data = await verifyEmailOtp({ email: cleanEmail, otp })
      if (!mountedRef.current) return
      setVerifyFeedback({ tone: 'success', message: t('auth.verify.successTitle') })
      if (onVerified) onVerified(data)
    } catch (error) {
      if (!mountedRef.current) return
      const status = error?.response?.status
      const code = apiErrorCode(error)
      let message
      if (!error?.response) {
        message = t('auth.verify.verifyNetwork')
      } else if (status === 429 && code === 'too_many_attempts') {
        message = t('auth.verify.tooManyAttempts')
      } else if (status === 429) {
        message = t('auth.verify.rateLimited', { seconds: apiRetryAfter(error) })
      } else if (code === 'otp_expired' || code === 'token_expired') {
        message = t('auth.verify.expiredOtp')
      } else if (
        code === 'invalid_otp' ||
        code === 'invalid_token' ||
        status === 400 ||
        status === 422
      ) {
        message = t('auth.verify.invalidOtp')
      } else {
        message = t('auth.verify.genericError')
      }
      setVerifyFeedback({ tone: 'error', message })
      otpInputRef.current?.focus()
      otpInputRef.current?.select?.()
    } finally {
      verifyingRef.current = false
      if (mountedRef.current) setSubmitting(false)
    }
  }

  const handleResend = async () => {
    if (resendingRef.current || coolingDown || !allowResend) return
    resendingRef.current = true
    setResending(true)
    setResendFeedback({ tone: '', message: '' })
    try {
      const status = await resendVerification()
      if (!mountedRef.current) return
      if (status && status.email_delivery_configured === false) {
        setConfigured(false)
        setResendFeedback({ tone: 'info', message: t('auth.verify.resendNotConfigured') })
      } else {
        setConfigured(true)
        setStartFailed(false)
        beginCooldown(status?.resend_after_seconds ?? DEFAULT_COOLDOWN_SECONDS)
        setResendFeedback({ tone: 'success', message: t('auth.verify.resendSuccess') })
        setOtp('')
        setVerifyFeedback({ tone: '', message: '' })
        otpInputRef.current?.focus()
      }
    } catch (error) {
      if (!mountedRef.current) return
      const status = error?.response?.status
      const code = apiErrorCode(error)
      if (status === 429) {
        const retryAfter = apiRetryAfter(error)
        beginCooldown(retryAfter)
        setResendFeedback({
          tone: 'info',
          message: t('auth.verify.resendCooldownNotice', { time: formatCountdown(retryAfter) }),
        })
      } else if (status === 503 || code === 'email_delivery_not_configured') {
        setConfigured(false)
        setResendFeedback({ tone: 'info', message: t('auth.verify.resendNotConfigured') })
      } else if (status === 400 && code === 'already_verified') {
        setStartFailed(false)
        setResendFeedback({ tone: 'success', message: t('auth.verify.alreadyVerified') })
        if (fetchStatus) fetchStatus().catch(() => {})
      } else if (!error?.response) {
        setResendFeedback({ tone: 'error', message: t('auth.verify.resendNetwork') })
      } else {
        setResendFeedback({ tone: 'error', message: t('auth.verify.resendFailed') })
      }
    } finally {
      resendingRef.current = false
      if (mountedRef.current) setResending(false)
    }
  }

  const showNotConfigured = configured === false
  const showStartFailed = startFailed && configured !== false
  const invalidField = verifyFeedback.tone === 'error'

  return (
    <div className="mt-3 sm:mt-5">
      {showNotConfigured && showStatus ? (
        <div
          role="status"
          data-callout="email-not-configured"
          className="mb-3 flex items-start gap-2.5 rounded-xl border border-amber-600/30 bg-amber-500/10 px-3 py-2.5 text-left text-[13px] leading-snug text-amber-900 sm:mb-4 sm:px-4 sm:py-3 sm:text-sm sm:leading-relaxed"
        >
          <Info size={18} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <p className="font-semibold">{t('auth.verify.deliveryNotConfiguredTitle')}</p>
            <p className="mt-0.5 text-[13px]">{t('auth.verify.deliveryNotConfiguredBody')}</p>
          </div>
        </div>
      ) : null}

      {showStartFailed && showStatus ? (
        <div
          role="alert"
          className="mb-3 flex items-start gap-2.5 rounded-xl border border-rose-600/30 bg-rose-600/10 px-3 py-2.5 text-left text-[13px] leading-snug text-rose-800 sm:mb-4 sm:px-4 sm:py-3 sm:text-sm sm:leading-relaxed"
        >
          <AlertCircle size={18} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
          <span>{t('auth.verify.resendFailed')}</span>
        </div>
      ) : null}

      <form onSubmit={handleVerify} noValidate className="space-y-2.5 text-left sm:space-y-4">
        {emailEditable ? (
          <div>
            <label htmlFor={`${inputId}-email`} className="field-label">
              {t('auth.fields.email')}
            </label>
            <input
              ref={emailInputRef}
              id={`${inputId}-email`}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={t('auth.fields.emailPlaceholder')}
              value={emailValue}
              onChange={handleEmailChange}
              disabled={submitting}
              aria-invalid={invalidField && !EMAIL_PATTERN.test(emailValue.trim()) ? 'true' : undefined}
              className={`input-field ${invalidField && !EMAIL_PATTERN.test(emailValue.trim()) ? 'input-field-error' : ''}`}
            />
          </div>
        ) : null}

        <div>
          <label htmlFor={inputId} className="field-label">
            {t('auth.verify.otpLabel')}
          </label>
          <input
            ref={otpInputRef}
            id={inputId}
            name="otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            placeholder={t('auth.verify.otpPlaceholder')}
            value={otp}
            onChange={handleOtpChange}
            disabled={submitting}
            aria-invalid={invalidField ? 'true' : undefined}
            aria-describedby={verifyFeedback.message ? `${inputId}-feedback` : undefined}
            className={`input-field text-center text-2xl font-bold tracking-[0.42em] placeholder:text-base placeholder:font-normal placeholder:tracking-normal ${
              invalidField ? 'input-field-error' : ''
            }`}
          />
        </div>

        {verifyFeedback.message && showStatus ? (
          <div
            id={`${inputId}-feedback`}
            data-testid="verify-otp-feedback"
            role={verifyFeedback.tone === 'error' ? 'alert' : 'status'}
            className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-[13px] leading-snug sm:px-4 sm:py-3 sm:text-sm sm:leading-relaxed ${
              verifyFeedback.tone === 'success'
                ? 'border-emerald-600/30 bg-emerald-600/10 text-emerald-800'
                : 'border-rose-600/30 bg-rose-600/10 text-rose-800'
            }`}
          >
            {verifyFeedback.tone === 'success' ? (
              <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
            ) : (
              <AlertCircle size={18} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
            )}
            <span>{verifyFeedback.message}</span>
          </div>
        ) : null}

        <button
          type="submit"
          data-action="verify-otp"
          disabled={submitting}
          aria-busy={submitting}
          className="btn btn-primary w-full"
        >
          {submitting ? (
            <Loader2 size={18} className="animate-spin" aria-hidden="true" />
          ) : (
            <ShieldCheck size={17} aria-hidden="true" />
          )}
          {submitting ? t('auth.verify.verifying') : t('auth.verify.verify')}
        </button>
      </form>

      <div className="mt-3 sm:mt-4">
        {allowResend ? (
          <>
            <button
              type="button"
              data-action="resend-verification"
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
              {resending ? t('auth.verify.resending') : t('auth.verify.resend')}
            </button>

            {coolingDown ? (
              <p
                data-testid="resend-cooldown"
                role="timer"
                className="mt-1.5 flex items-center justify-center gap-1.5 text-xs font-semibold text-ink-700 sm:mt-2.5"
              >
                <Timer size={14} aria-hidden="true" />
                {t('auth.verify.resendCooldown', { time: formatCountdown(remaining) })}
              </p>
            ) : null}
          </>
        ) : (
          <p className="rounded-xl border border-ink-950/10 bg-ink-950/[0.03] px-3.5 py-2.5 text-center text-xs leading-relaxed text-ink-600">
            {t('auth.verify.resendNeedsLogin')}
          </p>
        )}

        {resendFeedback.message && showStatus ? (
          <p
            data-testid="resend-feedback"
            role={resendFeedback.tone === 'error' ? 'alert' : 'status'}
            className={`mt-2 rounded-xl border px-3 py-2 text-xs font-medium leading-relaxed sm:mt-3 sm:px-3.5 sm:py-2.5 ${
              resendFeedback.tone === 'success'
                ? 'border-brand-600/25 bg-brand-600/[0.08] text-brand-900'
                : resendFeedback.tone === 'error'
                  ? 'border-rose-600/30 bg-rose-600/10 text-rose-800'
                  : 'border-amber-600/30 bg-amber-500/10 text-amber-900'
            }`}
          >
            {resendFeedback.message}
          </p>
        ) : null}
      </div>
    </div>
  )
}
