import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Check,
  KeyRound,
  Loader2,
  LockKeyhole,
  Mail,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import PasswordInput from '../components/ui/PasswordInput'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { getPostAuthPath } from '../utils/authRedirect'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Quick-fill buttons are only shown while running the Vite dev server (or when
// explicitly enabled with VITE_SHOW_DEMO_CREDENTIALS=true).
const SHOW_DEMO_ACCOUNTS =
  import.meta.env.DEV || import.meta.env.VITE_SHOW_DEMO_CREDENTIALS === 'true'

const DEMO_ACCOUNTS = [
  {
    key: 'demoUserLabel',
    email: 'demo@jalsanket.example',
    password: 'Demo@12345',
    icon: UserRound,
  },
  {
    key: 'demoAdminLabel',
    email: 'admin@jalsanket.example',
    password: 'Admin@12345',
    icon: ShieldCheck,
  },
]

export default function LoginPage() {
  const { t } = useLanguage()
  const { login } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  const [form, setForm] = useState({ email: '', password: '' })
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [filledKey, setFilledKey] = useState('')

  const updateField = (field) => (event) => {
    const { value } = event.target
    setForm((previous) => ({ ...previous, [field]: value }))
    if (fieldErrors[field]) {
      setFieldErrors((previous) => ({ ...previous, [field]: undefined }))
    }
    if (error) setError('')
    if (filledKey) setFilledKey('')
  }

  const fillDemo = (account) => {
    setForm({ email: account.email, password: account.password })
    setFieldErrors({})
    setError('')
    setFilledKey(account.key)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submitting) return

    const email = form.email.trim()
    const nextErrors = {}
    if (!email) nextErrors.email = t('auth.errors.emailRequired')
    else if (!EMAIL_PATTERN.test(email) || email.length > 254) {
      nextErrors.email = t('auth.errors.emailInvalid')
    }
    if (!form.password) nextErrors.password = t('auth.errors.passwordRequired')

    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSubmitting(true)
    setError('')
    try {
      const loggedInUser = await login({ email, password: form.password })
      navigate(getPostAuthPath(location.state, loggedInUser), { replace: true })
    } catch (err) {
      const status = err.response?.status
      if (status === 401) setError(t('auth.errors.invalidCredentials'))
      else if (status === 422) setError(t('auth.errors.validation'))
      else if (!err.response) setError(t('auth.errors.network'))
      else setError(t('auth.errors.generic'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="glass-panel p-6 sm:p-8">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-600/20 bg-brand-600/[0.07] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-brand-700">
          <ShieldCheck size={12} aria-hidden="true" />
          {t('common.phase4')} · {t('common.protected')}
        </span>
        <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-ink-950 sm:text-3xl">
          {t('auth.login.title')}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-600">{t('auth.login.subtitle')}</p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-5">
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

        <PasswordInput
          id="login-password"
          label={t('auth.fields.password')}
          value={form.password}
          onChange={updateField('password')}
          placeholder={t('auth.fields.passwordPlaceholder')}
          autoComplete="current-password"
          error={fieldErrors.password}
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
            <LockKeyhole size={17} aria-hidden="true" />
          )}
          {submitting ? t('auth.login.submitting') : t('auth.login.submit')}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-ink-600">
        {t('auth.login.noAccount')}{' '}
        <Link to="/signup" state={location.state} className="link-accent">
          {t('auth.login.createAccount')}
        </Link>
      </p>

      {SHOW_DEMO_ACCOUNTS ? (
        <div className="mt-7 border-t border-ink-950/10 pt-5">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink-600">
            <KeyRound size={14} className="text-amber-700" aria-hidden="true" />
            {t('auth.login.demoTitle')}
          </p>
          <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
            {t('auth.login.demoHint')}
          </p>
          <div className="mt-3 grid gap-2">
            {DEMO_ACCOUNTS.map((account) => {
              const Icon = account.icon
              const isFilled = filledKey === account.key
              return (
                <div
                  key={account.email}
                  className="flex items-center justify-between gap-2 rounded-xl border border-ink-950/10 bg-white/75 py-2 pl-3 pr-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Icon size={16} className="shrink-0 text-brand-700" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-semibold text-ink-700">
                        {t(`auth.login.${account.key}`)}
                      </p>
                      <p className="truncate font-mono text-[11px] text-ink-600">
                        {account.email}
                      </p>
                      <p className="truncate font-mono text-[10px] text-ink-600">
                        {account.password}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => fillDemo(account)}
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-brand-600/20 bg-brand-600/5 px-3 text-xs font-semibold text-brand-700 transition hover:border-brand-700/40 hover:bg-brand-600/10"
                  >
                    {isFilled ? (
                      <Check size={13} aria-hidden="true" />
                    ) : (
                      <ArrowRight size={13} aria-hidden="true" />
                    )}
                    {isFilled ? t('auth.login.filled') : t('auth.login.fill')}
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      ) : null}
    </div>
  )
}
