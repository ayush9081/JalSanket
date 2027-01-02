import { useState } from 'react'
import { AlertCircle, Eye, EyeOff, Lock } from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'

/**
 * Password field with leading lock icon, accessible show/hide toggle and
 * inline hint / error messaging.
 */
export default function PasswordInput({
  id,
  label,
  value,
  onChange,
  placeholder,
  autoComplete = 'current-password',
  error,
  hint,
}) {
  const [visible, setVisible] = useState(false)
  const { t } = useLanguage()

  const describedBy =
    [error ? `${id}-error` : null, hint && !error ? `${id}-hint` : null]
      .filter(Boolean)
      .join(' ') || undefined

  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4 text-ink-600">
          <Lock size={17} aria-hidden="true" />
        </span>
        <input
          id={id}
          name={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          className={`input-field pl-11 pr-12 ${error ? 'input-field-error' : ''}`}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? t('auth.fields.hidePassword') : t('auth.fields.showPassword')}
          aria-pressed={visible}
          className="absolute right-0.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-ink-600 transition hover:bg-ink-950/[0.04] hover:text-brand-700"
        >
          {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
      {hint && !error ? (
        <p id={`${id}-hint`} className="mt-1 text-[11px] leading-snug text-ink-600 sm:mt-1.5 sm:text-xs sm:leading-relaxed">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="field-error" role="alert">
          <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  )
}
