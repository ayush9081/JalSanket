import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  Loader2,
  LockKeyhole,
  Mail,
  ShieldCheck,
} from 'lucide-react'
import PasswordInput from '../components/ui/PasswordInput'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { getPostAuthPath } from '../utils/authRedirect'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function LoginPage() {
  const { t } = useLanguage()
  const { login } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  // The reset-password success screen passes the email back via router state
  // so the user only has to type the new password.
  const [form, setForm] = useState(() => ({
    email:
      typeof location.state?.email === 'string' ? location.state.email : '',
    password: '',
  }))
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  // Synchronous in-flight guard: stops a rapid double click / double Enter
  // before React has committed the disabled button state.
  const submittingRef = useRef(false)

  const updateField = (field) => (event) => {
    const { value } = event.target
    setForm((previous) => ({ ...previous, [field]: value }))
    if (fieldErrors[field]) {
      setFieldErrors((previous) => ({ ...previous, [field]: undefined }))
    }
    if (error) setError('')
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submittingRef.current) return

    const email = form.email.trim()
    const nextErrors = {}
    if (!email) nextErrors.email = t('auth.errors.emailRequired')
    else if (!EMAIL_PATTERN.test(email) || email.length > 254) {
      nextErrors.email = t('auth.errors.emailInvalid')
    }
    if (!form.password) nextErrors.password = t('auth.errors.passwordRequired')

    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    submittingRef.current = true
    setSubmitting(true)
    setError('')
    try {
      const loggedInUser = await login({ email, password: form.password })
      navigate(getPostAuthPath(location.state, loggedInUser), { replace: true })
    } catch (err) {
      const status = err.response?.status
      if (status === 403 && err.apiCode === 'email_not_verified') {
        // An unverified account is not logged in: no token is issued. The
        // backend sends a fresh code when the cooldown allows it, and the OTP
        // screen finishes verification.
        const detail = err.response.data.detail
        navigate('/verify-email', {
          replace: true,
          state: {
            fromLogin: true,
            email: detail.email || email.trim().toLowerCase(),
            deliveryConfigured: Boolean(detail.email_delivery_configured),
            sent: Boolean(detail.verification_email_sent),
            cooldown: Number(detail.resend_after_seconds) || 0,
          },
        })
        return
      }
      if (status === 401) setError(t('auth.errors.invalidCredentials'))
      else if (status === 422) setError(t('auth.errors.validation'))
      else if (status === 429) {
        setError(
          t('auth.errors.rateLimited', {
            seconds: Math.max(1, Number(err.retryAfterSeconds) || 60),
          }),
        )
      } else if (!err.response) setError(t('auth.errors.network'))
      else setError(t('auth.errors.generic'))
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  return (
    <div className="glass-panel p-4 sm:p-8">
      <div>
        <span className="badge-pill gap-1.5 px-3 py-1.5 text-[10px] tracking-[0.16em] text-brand-700">
          <ShieldCheck size={12} aria-hidden="true" />
          {t('common.protected')}
        </span>
        <h1 className="mt-2 font-display text-[22px] font-bold leading-tight tracking-tight text-ink-950 sm:mt-4 sm:text-3xl">
          {t('auth.login.title')}
        </h1>
        <p className="mt-1 text-[13px] leading-snug text-ink-600 sm:mt-2 sm:text-sm sm:leading-relaxed">{t('auth.login.subtitle')}</p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-3 space-y-2.5 sm:mt-7 sm:space-y-5">
        <div>
          <label htmlFor="login-email" className="field-label">
            {t('auth.fields.email')}
          </label>
          <div className="relative">
            <Mail
              size={17}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-600"
              aria-hidden="true"
            />
            <input
              id="login-email"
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
              aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
              className={`input-field pl-11 ${fieldErrors.email ? 'input-field-error' : ''}`}
            />
          </div>
          {fieldErrors.email ? (
            <p id="login-email-error" className="field-error" role="alert">
              <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{fieldErrors.email}</span>
            </p>
          ) : null}
        </div>

        <div>
          <PasswordInput
            id="login-password"
            label={t('auth.fields.password')}
            value={form.password}
            onChange={updateField('password')}
            placeholder={t('auth.fields.passwordPlaceholder')}
            autoComplete="current-password"
            error={fieldErrors.password}
          />
          <div className="-mt-2 flex justify-end sm:-mt-1">
            <Link
              to="/forgot-password"
              state={{ email: form.email.trim() || undefined }}
              className="link-accent inline-flex min-h-[44px] items-center text-xs font-semibold"
            >
              {t('auth.login.forgotPassword')}
            </Link>
          </div>
        </div>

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
            <LockKeyhole size={17} aria-hidden="true" />
          )}
          {submitting ? t('auth.login.submitting') : t('auth.login.submit')}
        </button>
      </form>

      <p className="mt-2 flex flex-wrap items-center justify-center gap-x-1 text-center text-sm text-ink-600 sm:mt-5">
        <span>{t('auth.login.noAccount')}</span>
        <Link
          to="/signup"
          state={location.state}
          className="link-accent inline-flex min-h-[44px] items-center"
        >
          {t('auth.login.createAccount')}
        </Link>
      </p>
    </div>
  )
}
