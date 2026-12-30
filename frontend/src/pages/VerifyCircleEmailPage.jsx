import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertCircle, ArrowRight, BadgeCheck, Loader2, MailCheck } from 'lucide-react'
import api from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'

/**
 * Public landing page for the Family Circle email verification link:
 * /verify-circle-email?token=...
 *
 * Works whether or not this browser holds a session. The backend endpoint is
 * idempotent: opening a link that already verified the address succeeds and
 * reports `already_verified` so the page can say so honestly.
 */
export default function VerifyCircleEmailPage() {
  const [searchParams] = useSearchParams()
  const token = (searchParams.get('token') || '').trim()
  const { user } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const startedRef = useRef(false)
  const [result, setResult] = useState(() => ({
    status: token ? 'verifying' : 'missing',
    memberName: '',
    errorKind: token ? '' : 'missing',
  }))

  useEffect(() => {
    if (!token || startedRef.current) return
    startedRef.current = true
    // No cleanup/cancelled flag on purpose: React StrictMode re-runs effects
    // while the first request is still in flight, and this call is idempotent.
    api
      .post('/circle/verify-email', { token })
      .then(({ data }) => {
        setResult({
          status: data?.already_verified ? 'already' : 'success',
          memberName: data?.member_name || '',
          errorKind: '',
        })
      })
      .catch((error) => {
        const status = error?.response?.status
        const detail = error?.response?.data?.detail
        const code = typeof detail === 'object' && detail !== null ? detail.code : undefined
        let errorKind = 'invalid'
        if (!error?.response) errorKind = 'network'
        else if (code === 'token_expired') errorKind = 'expired'
        else if (status && status >= 500) errorKind = 'generic'
        setResult({ status: 'error', memberName: '', errorKind })
      })
  }, [token])

  const familyTarget = user ? '/family' : '/login'
  const primaryLabel = user
    ? t('verifyCircleEmail.goToFamily')
    : t('verifyCircleEmail.goToLogin')

  const badge = (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-600/20 bg-brand-600/[0.07] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-brand-700">
      <MailCheck size={12} aria-hidden="true" />
      {t('verifyCircleEmail.eyebrow')}
    </span>
  )

  const homeLink = (
    <Link to="/" className="btn btn-ghost w-full text-sm">
      {t('common.backHome')}
    </Link>
  )

  if (result.status === 'verifying') {
    return (
      <div className="glass-panel p-6 text-center sm:p-8" data-verify-circle-page="verifying">
        <div className="flex justify-center">{badge}</div>
        <span className="mx-auto mt-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-brand-600/20 bg-brand-600/[0.08] text-brand-700">
          <Loader2 size={26} className="animate-spin" aria-hidden="true" />
        </span>
        <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-ink-950 sm:text-3xl">
          {t('verifyCircleEmail.verifyingTitle')}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-600">
          {t('verifyCircleEmail.verifyingBody')}
        </p>
      </div>
    )
  }

  if (result.status === 'success' || result.status === 'already') {
    const isAlready = result.status === 'already'
    const title = isAlready
      ? t('verifyCircleEmail.alreadyTitle')
      : t('verifyCircleEmail.successTitle')
    const body = isAlready
      ? t('verifyCircleEmail.alreadyBody', { name: result.memberName || '—' })
      : t('verifyCircleEmail.successBody', { name: result.memberName || '—' })
    return (
      <div className="glass-panel p-6 text-center sm:p-8" data-verify-circle-page={result.status}>
        <div className="flex justify-center">{badge}</div>
        <span className="mx-auto mt-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-600/25 bg-emerald-600/10 text-emerald-700">
          <BadgeCheck size={28} aria-hidden="true" />
        </span>
        <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-ink-950 sm:text-3xl">
          {title}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-600">{body}</p>
        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            onClick={() => navigate(familyTarget, { replace: true })}
            className="btn btn-primary w-full"
          >
            {primaryLabel}
            <ArrowRight size={17} aria-hidden="true" />
          </button>
          {homeLink}
        </div>
      </div>
    )
  }

  let errorText = t('verifyCircleEmail.invalidToken')
  if (result.status === 'missing' || result.errorKind === 'missing') {
    errorText = t('verifyCircleEmail.missingToken')
  } else if (result.errorKind === 'expired') {
    errorText = t('verifyCircleEmail.expiredToken')
  } else if (result.errorKind === 'network') {
    errorText = t('verifyCircleEmail.networkError')
  } else if (result.errorKind === 'generic') {
    errorText = t('verifyCircleEmail.genericError')
  }

  return (
    <div className="glass-panel p-6 text-center sm:p-8" data-verify-circle-page="error">
      <div className="flex justify-center">{badge}</div>
      <span className="mx-auto mt-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-600/25 bg-rose-600/10 text-rose-700">
        <AlertCircle size={28} aria-hidden="true" />
      </span>
      <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-ink-950 sm:text-3xl">
        {t('verifyCircleEmail.errorTitle')}
      </h1>
      <div
        role="alert"
        data-role="verify-circle-error"
        className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-600/30 bg-rose-600/10 px-4 py-3 text-left text-sm leading-relaxed text-rose-800"
      >
        <AlertCircle size={18} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
        <span>{errorText}</span>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-ink-600">
        {t('verifyCircleEmail.errorBody')}
      </p>
      <div className="mt-6 space-y-2.5">
        <Link to={familyTarget} className="btn btn-primary w-full">
          {primaryLabel}
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
        {homeLink}
      </div>
    </div>
  )
}
