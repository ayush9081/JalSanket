import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  Loader2,
  Mail,
  Phone,
  ShieldCheck,
  UserPlus,
  UserRound,
} from 'lucide-react'
import EmailVerificationPending from '../components/auth/EmailVerificationPending'
import PasswordInput from '../components/ui/PasswordInput'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { getPostAuthPath } from '../utils/authRedirect'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_PATTERN = /^\+?[0-9]{10,15}$/

const INITIAL_FORM = {
  name: '',
  email: '',
  phone: '',
  password: '',
  confirmPassword: '',
}

export default function SignupPage() {
  const { t } = useLanguage()
  const { user, register, logout, fetchVerificationStatus } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  const [form, setForm] = useState(INITIAL_FORM)
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  // Set after a successful sign-up that still needs email verification.
  const [pending, setPending] = useState(null)
  // Synchronous in-flight guard against rapid double clicks / double Enter.
  const submittingRef = useRef(false)

  const updateField = (field) => (event) => {
    const { value } = event.target
    setForm((previous) => ({ ...previous, [field]: value }))
    if (fieldErrors[field]) {
      setFieldErrors((previous) => ({ ...previous, [field]: undefined }))
    }
    if (error) setError('')
  }

  const validate = () => {
    const errors = {}

    const name = form.name.trim().replace(/\s+/g, ' ')
    if (!name) errors.name = t('auth.errors.nameRequired')
    else if (name.length < 2) errors.name = t('auth.errors.nameShort')
    else if (name.length > 120) errors.name = t('auth.errors.nameLong')

    const email = form.email.trim().toLowerCase()
    if (!email) errors.email = t('auth.errors.emailRequired')
    else if (!EMAIL_PATTERN.test(email) || email.length > 254) {
      errors.email = t('auth.errors.emailInvalid')
    }

    const phone = form.phone.trim()
    if (phone) {
      const cleaned = phone.replace(/[\s\-().]/g, '')
      if (!PHONE_PATTERN.test(cleaned)) errors.phone = t('auth.errors.phoneInvalid')
    }

    const passwordBytes = new TextEncoder().encode(form.password).length
    if (!form.password) errors.password = t('auth.errors.passwordRequired')
    else if (form.password.length < 8) errors.password = t('auth.errors.passwordShort')
    else if (passwordBytes > 72) errors.password = t('auth.errors.passwordLong')
    else if (!/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) {
      errors.password = t('auth.errors.passwordWeak')
    }

    if (!form.confirmPassword) errors.confirmPassword = t('auth.errors.confirmRequired')
    else if (form.confirmPassword !== form.password) {
      errors.confirmPassword = t('auth.errors.passwordMismatch')
    }

    return { errors, payload: { name, email, phone, password: form.password } }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submittingRef.current) return

    const { errors: nextErrors, payload } = validate()
    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      setError('')
      return
    }

    submittingRef.current = true
    setSubmitting(true)
    setError('')
    try {
      const result = await register(payload)
      if (result?.verification_required) {
        // Stay on the signup screen and show the verification-pending state.
        // `resumed` is set when the backend found an existing *unverified*
        // account for this email and re-issued a fresh 6-digit code.
        setPending({
          email: result.user?.email || payload.email,
          deliveryConfigured: Boolean(result.email_delivery_configured),
          cooldown: Number(result.resend_after_seconds) || 0,
          sent: Boolean(result.verification_email_sent),
          resumed: Boolean(result.pending_registration_resumed),
        })
      } else {
        navigate(getPostAuthPath(location.state, result.user), { replace: true })
      }
    } catch (err) {
      const status = err.response?.status
      if (status === 409) {
        const message = t('auth.errors.emailInUse')
        setFieldErrors((previous) => ({ ...previous, email: message }))
        setError(message)
      } else if (status === 422) {
        setError(t('auth.errors.validation'))
      } else if (status === 429) {
        setError(
          t('auth.errors.rateLimited', {
            seconds: Math.max(1, Number(err.retryAfterSeconds) || 60),
          }),
        )
      } else if (!err.response) {
        setError(t('auth.errors.network'))
      } else {
        setError(t('auth.errors.generic'))
      }
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  // After the in-page signup the full metadata is known. On a later refresh
  // while still signed in but unverified, fall back to the session user and let
  // the pending panel fetch the authoritative status.
  const activePending =
    pending ??
    (user && !user.email_verified
      ? { email: user.email, deliveryConfigured: null, cooldown: 0, sent: null, resumed: false }
      : null)

  const resumedNotice = activePending?.resumed
    ? activePending.sent
      ? t('auth.verify.resumedSentNotice', { email: activePending.email })
      : t('auth.verify.resumedPendingNotice', { email: activePending.email })
    : ''

  const handleSwitchAccount = () => {
    setPending(null)
    logout()
    setForm(INITIAL_FORM)
    setFieldErrors({})
    setError('')
  }

  const handleVerified = (data) => {
    // The OTP was accepted and the verified session is already applied.
    setPending(null)
    navigate(getPostAuthPath(location.state, data?.user ?? user), { replace: true })
  }

  if (activePending) {
    return (
      <div className="glass-panel p-4 sm:p-8" data-signup-pending="true">
        <EmailVerificationPending
          email={activePending.email}
          deliveryConfigured={activePending.deliveryConfigured}
          initialCooldown={activePending.cooldown}
          initialSent={activePending.sent}
          notice={resumedNotice}
          fetchStatus={fetchVerificationStatus}
          onVerified={handleVerified}
        >
          <div className="flex flex-col items-center gap-1 text-center text-sm text-ink-600">
            <p className="flex flex-wrap items-center justify-center gap-x-1">
              <span>{t('auth.verify.haveVerified')}</span>
              <Link
                to="/login"
                state={location.state}
                className="link-accent inline-flex min-h-[44px] items-center px-2"
              >
                {t('auth.signup.loginLink')}
              </Link>
            </p>
            <button
              type="button"
              onClick={handleSwitchAccount}
              className="link-accent inline-flex min-h-[44px] items-center text-xs"
            >
              {t('auth.verify.switchAccount')}
            </button>
          </div>
        </EmailVerificationPending>
      </div>
    )
  }

  return (
    <div className="glass-panel p-4 sm:p-8">
      <div>
        <span className="badge-pill gap-1.5 px-3 py-1.5 text-[10px] tracking-[0.16em] text-brand-700">
          <ShieldCheck size={12} aria-hidden="true" />
          {t('common.signup')}
        </span>
        <h1 className="mt-2 font-display text-[22px] font-bold leading-tight tracking-tight text-ink-950 sm:mt-4 sm:text-3xl">
          {t('auth.signup.title')}
        </h1>
        <p className="mt-1 text-[13px] leading-snug text-ink-600 sm:mt-2 sm:text-sm sm:leading-relaxed">{t('auth.signup.subtitle')}</p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-3 space-y-2 sm:mt-7 sm:space-y-4">
        <div>
          <label htmlFor="signup-name" className="field-label">
            {t('auth.fields.name')}
          </label>
          <div className="relative">
            <UserRound
              size={17}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-600"
              aria-hidden="true"
            />
            <input
              id="signup-name"
              name="name"
              type="text"
              autoComplete="name"
              placeholder={t('auth.fields.namePlaceholder')}
              value={form.name}
              onChange={updateField('name')}
              maxLength={120}
              aria-invalid={fieldErrors.name ? 'true' : undefined}
              aria-describedby={fieldErrors.name ? 'signup-name-error' : undefined}
              className={`input-field pl-11 ${fieldErrors.name ? 'input-field-error' : ''}`}
            />
          </div>
          {fieldErrors.name ? (
            <p id="signup-name-error" className="field-error" role="alert">
              <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{fieldErrors.name}</span>
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="signup-email" className="field-label">
            {t('auth.fields.email')}
          </label>
          <div className="relative">
            <Mail
              size={17}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-600"
              aria-hidden="true"
            />
            <input
              id="signup-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={t('auth.fields.emailPlaceholder')}
              value={form.email}
              onChange={updateField('email')}
              aria-invalid={fieldErrors.email ? 'true' : undefined}
              aria-describedby={fieldErrors.email ? 'signup-email-error' : undefined}
              className={`input-field pl-11 ${fieldErrors.email ? 'input-field-error' : ''}`}
            />
          </div>
          {fieldErrors.email ? (
            <p id="signup-email-error" className="field-error" role="alert">
              <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{fieldErrors.email}</span>
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="signup-phone" className="field-label">
            {t('auth.signup.phoneOptional')}
          </label>
          <div className="relative">
            <Phone
              size={17}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-600"
              aria-hidden="true"
            />
            <input
              id="signup-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder={t('auth.fields.phonePlaceholder')}
              value={form.phone}
              onChange={updateField('phone')}
              aria-invalid={fieldErrors.phone ? 'true' : undefined}
              aria-describedby={fieldErrors.phone ? 'signup-phone-error' : undefined}
              className={`input-field pl-11 ${fieldErrors.phone ? 'input-field-error' : ''}`}
            />
          </div>
          {fieldErrors.phone ? (
            <p id="signup-phone-error" className="field-error" role="alert">
              <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{fieldErrors.phone}</span>
            </p>
          ) : null}
        </div>

        <PasswordInput
          id="signup-password"
          label={t('auth.fields.password')}
          value={form.password}
          onChange={updateField('password')}
          placeholder={t('auth.fields.newPasswordPlaceholder')}
          autoComplete="new-password"
          error={fieldErrors.password}
          hint={t('auth.signup.passwordHint')}
        />

        <PasswordInput
          id="signup-confirm-password"
          label={t('auth.signup.confirmPassword')}
          value={form.confirmPassword}
          onChange={updateField('confirmPassword')}
          placeholder={t('auth.fields.confirmPlaceholder')}
          autoComplete="new-password"
          error={fieldErrors.confirmPassword}
        />

        {error ? (
          <div
            role="alert"
            aria-live="assertive"
            className="flex items-start gap-2.5 rounded-xl border border-rose-600/30 bg-rose-600/10 px-4 py-3 text-sm leading-relaxed text-rose-800"
          >
            <AlertCircle size={18} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

        <button
          type="submit"
          disabled={submitting}
          aria-busy={submitting}
          data-submitting={submitting ? 'true' : 'false'}
          className="btn btn-primary w-full"
        >
          {submitting ? (
            <Loader2 size={18} className="animate-spin" aria-hidden="true" />
          ) : (
            <UserPlus size={17} aria-hidden="true" />
          )}
          {submitting ? t('auth.signup.submitting') : t('auth.signup.submit')}
        </button>
      </form>

      <p className="mt-2 flex flex-wrap items-center justify-center gap-x-1 text-center text-sm text-ink-600 sm:mt-5">
        <span>{t('auth.signup.haveAccount')}</span>
        <Link
          to="/login"
          state={location.state}
          className="link-accent inline-flex min-h-[44px] items-center px-2"
        >
          {t('auth.signup.loginLink')}
        </Link>
      </p>
    </div>
  )
}
