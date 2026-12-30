import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, Info, Loader2, MailCheck, Send, ShieldCheck, Timer } from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'

const DEFAULT_COOLDOWN_SECONDS = 60

/** Format seconds as m:ss (e.g. 60 -> "1:00", 45 -> "0:45"). */
function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Math.ceil(Number(totalSeconds) || 0))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

function errorCode(error) {
  const detail = error?.response?.data?.detail
  return typeof detail === 'object' && detail !== null ? detail.code : undefined
}

/**
 * "Check your email to verify your account" panel.
 *
 * Shared by the signup success state, the protected-route verification gate
 * and (for its copy) the /verify-email page. It never pretends an email was
 * sent: when the server has no provider configured it says so, and the resend
 * endpoint is the single source of truth for delivery + cooldown.
 */
export default function EmailVerificationPending({
  email,
  deliveryConfigured = null,
  initialCooldown = 0,
  initialSent = null,
  onResend,
  fetchStatus,
  children,
}) {
  const { t } = useLanguage()
  const [configured, setConfigured] = useState(deliveryConfigured)
  const [startFailed, setStartFailed] = useState(
    initialSent === false && deliveryConfigured !== false,
  )
  const [deadline, setDeadline] = useState(() =>
    initialCooldown > 0 ? Date.now() + initialCooldown * 1000 : 0,
  )
  const [now, setNow] = useState(() => Date.now())
  const [sending, setSending] = useState(false)
  const [feedback, setFeedback] = useState({ tone: '', message: '' })
  const sendingRef = useRef(false)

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
        if (cancelled || !status || sendingRef.current) return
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

  const handleResend = async () => {
    if (sendingRef.current || coolingDown) return
    sendingRef.current = true
    setSending(true)
    setFeedback({ tone: '', message: '' })
    try {
      const status = await onResend()
      if (status && status.email_delivery_configured === false) {
        setConfigured(false)
      } else {
        setConfigured(true)
        setStartFailed(false)
        beginCooldown(status?.resend_after_seconds ?? DEFAULT_COOLDOWN_SECONDS)
        setFeedback({ tone: 'success', message: t('auth.verify.resendSuccess') })
      }
    } catch (error) {
      const httpStatus = error?.response?.status
      const code = errorCode(error)
      const detail = error?.response?.data?.detail
      if (httpStatus === 429) {
        const retryAfter = Number(detail?.retry_after_seconds) || DEFAULT_COOLDOWN_SECONDS
        beginCooldown(retryAfter)
        setFeedback({
          tone: 'info',
          message: t('auth.verify.resendCooldownNotice', { time: formatCountdown(retryAfter) }),
        })
      } else if (httpStatus === 503 || code === 'email_delivery_not_configured') {
        setConfigured(false)
        setFeedback({ tone: 'info', message: t('auth.verify.resendNotConfigured') })
      } else if (httpStatus === 400 && code === 'already_verified') {
        setStartFailed(false)
        setFeedback({ tone: 'success', message: t('auth.verify.alreadyVerified') })
        // A 400 already_verified also tells AuthContext to unlock the session.
        if (fetchStatus) fetchStatus().catch(() => {})
      } else if (!error?.response) {
        setFeedback({ tone: 'error', message: t('auth.verify.resendNetwork') })
      } else {
        setFeedback({ tone: 'error', message: t('auth.verify.resendFailed') })
      }
    } finally {
      sendingRef.current = false
      setSending(false)
    }
  }

  const showNotConfigured = configured === false
  const showStartFailed = startFailed && configured !== false

  return (
    <div data-verification-pending="true">
      <div className="flex items-center gap-3">
        <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-brand-600/20 bg-brand-600/[0.08] text-brand-700">
          <MailCheck size={22} aria-hidden="true" />
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-600/20 bg-brand-600/[0.07] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-brand-700">
          <ShieldCheck size={12} aria-hidden="true" />
          {t('auth.verify.eyebrow')}
        </span>
      </div>

      <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-ink-950 sm:text-3xl">
        {t('auth.verify.pendingTitle')}
      </h1>
      <p className="mt-2 break-words text-sm leading-relaxed text-ink-600">
        {t('auth.verify.pendingDescription', { email })}
      </p>

      {showNotConfigured ? (
        <div
          role="status"
          data-callout="email-not-configured"
          className="mt-5 flex items-start gap-2.5 rounded-xl border border-amber-600/30 bg-amber-500/10 px-4 py-3 text-sm leading-relaxed text-amber-900"
        >
          <Info size={18} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <p className="font-semibold">{t('auth.verify.deliveryNotConfiguredTitle')}</p>
            <p className="mt-0.5 text-[13px]">{t('auth.verify.deliveryNotConfiguredBody')}</p>
          </div>
        </div>
      ) : null}

      {showStartFailed ? (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-600/30 bg-rose-600/10 px-4 py-3 text-sm leading-relaxed text-rose-800"
        >
          <AlertCircle size={18} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
          <span>{t('auth.verify.resendFailed')}</span>
        </div>
      ) : null}

      <div className="mt-6">
        <button
          type="button"
          data-action="resend-verification"
          onClick={handleResend}
          disabled={sending || coolingDown}
          aria-disabled={sending || coolingDown}
          className="btn btn-primary w-full"
        >
          {sending ? (
            <Loader2 size={18} className="animate-spin" aria-hidden="true" />
          ) : (
            <Send size={17} aria-hidden="true" />
          )}
          {sending ? t('auth.verify.resending') : t('auth.verify.resend')}
        </button>

        {coolingDown ? (
          <p
            data-testid="resend-cooldown"
            role="timer"
            className="mt-2.5 flex items-center justify-center gap-1.5 text-xs font-semibold text-ink-700"
          >
            <Timer size={14} aria-hidden="true" />
            {t('auth.verify.resendCooldown', { time: formatCountdown(remaining) })}
          </p>
        ) : null}

        {feedback.message ? (
          <p
            data-testid="resend-feedback"
            role={feedback.tone === 'error' ? 'alert' : 'status'}
            className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs font-medium leading-relaxed ${
              feedback.tone === 'success'
                ? 'border-brand-600/25 bg-brand-600/[0.08] text-brand-900'
                : feedback.tone === 'error'
                  ? 'border-rose-600/30 bg-rose-600/10 text-rose-800'
                  : 'border-amber-600/30 bg-amber-500/10 text-amber-900'
            }`}
          >
            {feedback.message}
          </p>
        ) : null}
      </div>

      <p className="mt-4 text-center text-xs leading-relaxed text-ink-600">
        {t('auth.verify.pendingHint')}
      </p>

      {children ? (
        <div className="mt-6 border-t border-ink-950/10 pt-5">{children}</div>
      ) : null}
    </div>
  )
}
