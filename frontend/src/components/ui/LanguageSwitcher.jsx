import { useLanguage } from '../../context/LanguageContext'
import { useAuth } from '../../context/AuthContext'

const OPTIONS = [
  { code: 'en', label: 'EN', lang: 'en', ariaKey: 'nav.switchToEnglish' },
  { code: 'hi', label: 'हिंदी', lang: 'hi', ariaKey: 'nav.switchToHindi' },
]

/**
 * EN / हिंदी segmented toggle.
 * Saves locally via LanguageContext and syncs to the backend when logged in.
 */
export default function LanguageSwitcher({ className = '' }) {
  const { language, setLanguage, t } = useLanguage()
  const { user, updatePreferredLanguage } = useAuth()

  const handleSelect = (code) => {
    if (code === language) return
    setLanguage(code)
    if (user) {
      // Optimistic local switch; sync failure is logged and local choice stays.
      updatePreferredLanguage(code)
    }
  }

  return (
    <div
      role="group"
      aria-label={t('nav.languageGroup')}
      className={`inline-flex shrink-0 items-center rounded-xl border border-ink-950/15 bg-paper-light/95 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.9)] backdrop-blur ${className}`}
    >
      {OPTIONS.map((option) => {
        const active = language === option.code
        return (
          <button
            key={option.code}
            type="button"
            lang={option.lang}
            aria-pressed={active}
            aria-label={t(option.ariaKey)}
            title={t(option.ariaKey)}
            onClick={() => handleSelect(option.code)}
            className={`inline-flex h-11 min-w-[44px] items-center justify-center rounded-[11px] px-2.5 text-xs font-bold transition duration-200 sm:px-3.5 ${
              active
                ? 'bg-brand-700 text-white shadow-[0_6px_16px_-8px_rgba(15,76,58,0.8)]'
                : 'text-ink-800 hover:bg-ink-950/[0.06] hover:text-ink-950'
            }`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
