import { useState } from 'react'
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
  const { user, register, logout, resendVerification, fetchVerificationStatus } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  const [form, setForm] = useState(INITIAL_FORM)
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  // Set after a successful sign-up that still needs email verification.
  const [pending, setPending] = useState(null)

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
    if (submitting) return

    const { errors: nextErrors, payload } = validate()
    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      setError('')
      return
    }

    setSubmitting(true)
    setError('')
    try {
      const result = await register(payload)
      if (result?.verification_required) {
        // Stay on the signup screen and show the verification-pending state.
        setPending({
          email: result.user?.email || payload.email,
          deliveryConfigured: Boolean(result.email_delivery_configured),
          cooldown: Number(result.resend_after_seconds) || 0,
          sent: Boolean(result.verification_email_sent),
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
      } else if (!err.response) {
        setError(t('auth.errors.network'))
      } else {
        setError(t('auth.errors.generic'))
      }
    } finally {
      setSubmitting(false)
    }
  }

  // After the in-page signup the full metadata is known. On a later refresh
  // while still signed in but unverified, fall back to the session user and let
  // the pending panel fetch the authoritative status.
  const activePending =
    pending ??
    (user && !user.email_verified
      ? { email: user.email, deliveryConfigured: null, cooldown: 0, sent: null }
      : null)

  const handleSwitchAccount = () => {
    setPending(null)
    logout()
    setForm(INITIAL_FORM)
    setFieldErrors({})
    setError('')
  }

  if (activePending) {
    return (
      <div className="glass-panel p-6 sm:p-8" data-signup-pending="true">
        <EmailVerificationPending
          email={activePending.email}
          deliveryConfigured={activePending.deliveryConfigured}
          initialCooldown={activePending.cooldown}
          initialSent={activePending.sent}
          onResend={resendVerification}
          fetchStatus={fetchVerificationStatus}
        >
          <div className="flex flex-col items-center gap-2 text-center text-sm text-ink-600">
            <p>
              {t('auth.verify.haveVerified')}{' '}
              <Link to="/login" state={location.state} className="link-accent">
                {t('auth.signup.loginLink')}
              </Link>
            </p>
            <button type="button" onClick={handleSwitchAccount} className="link-accent text-xs">
              {t('auth.verify.switchAccount')}
            </button>
          </div>
        </EmailVerificationPending>
      </div>
    )
  }

  return (
    <div className="glass-panel p-6 sm:p-8">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-600/20 bg-brand-600/[0.07] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-brand-700">
          <ShieldCheck size={12} aria-hidden="true" />
          {t('common.phase4')} · {t('common.signup')}
        </span>
        <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-ink-950 sm:text-3xl">
          {t('auth.signup.title')}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-600">{t('auth.signup.subtitle')}</p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-4">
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

        <button type="submit" disabled={submitting} className="btn btn-primary w-full">
          {submitting ? (
            <Loader2 size={18} className="animate-spin" aria-hidden="true" />
          ) : (
            <UserPlus size={17} aria-hidden="true" />
          )}
          {submitting ? t('auth.signup.submitting') : t('auth.signup.submit')}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-ink-600">
        {t('auth.signup.haveAccount')}{' '}
        <Link to="/login" state={location.state} className="link-accent">
          {t('auth.signup.loginLink')}
        </Link>
      </p>
    </div>
  )
}
