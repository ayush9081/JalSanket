import { MailCheck, ShieldCheck } from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'
import OtpVerificationForm from './OtpVerificationForm'

/**
 * "Check your email for a 6-digit code" panel.
 *
 * Shared by the signup success state and the protected-route verification gate.
 * It never pretends an email was sent: when the server has no provider
 * configured the form says so, and the resend endpoint is the single source of
 * truth for delivery + cooldown.
 */
export default function EmailVerificationPending({
  email,
  deliveryConfigured = null,
  initialCooldown = 0,
  initialSent = null,
  notice = '',
  fetchStatus,
  allowResend = true,
  onVerified,
  children,
}) {
  const { t } = useLanguage()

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

      {notice ? (
        <div
          role="status"
          data-callout="resumed-signup"
          className="mt-3 flex items-start gap-2.5 rounded-xl border border-brand-600/25 bg-brand-600/[0.08] px-3 py-2.5 text-left text-[13px] leading-snug text-brand-900 sm:mt-4 sm:px-4 sm:py-3 sm:text-sm sm:leading-relaxed"
        >
          <ShieldCheck size={18} className="mt-0.5 shrink-0 text-brand-700" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      ) : null}

      <h1 className="mt-2 font-display text-[22px] font-bold leading-tight tracking-tight text-ink-950 sm:mt-4 sm:text-3xl">
        {t('auth.verify.pendingTitle')}
      </h1>
      <p className="mt-1 break-words text-[13px] leading-snug text-ink-600 sm:mt-2 sm:text-sm sm:leading-relaxed">
        {t('auth.verify.pendingDescription', { email })}
      </p>

      <OtpVerificationForm
        email={email}
        deliveryConfigured={deliveryConfigured}
        initialCooldown={initialCooldown}
        initialSent={initialSent}
        fetchStatus={fetchStatus}
        allowResend={allowResend}
        onVerified={onVerified}
        inputId="pending-otp"
      />

      <p className="mt-2.5 text-center text-xs leading-relaxed text-ink-600 sm:mt-4">
        {t('auth.verify.pendingHint')}
      </p>

      {children ? (
        <div className="mt-3 border-t border-ink-950/10 pt-3 sm:mt-6 sm:pt-5">{children}</div>
      ) : null}
    </div>
  )
}
