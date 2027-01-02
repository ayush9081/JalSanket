import { useLanguage } from '../../context/LanguageContext'
import { useAuth } from '../../context/AuthContext'

const OPTIONS = [
  { code: 'en', label: 'EN', lang: 'en', ariaKey: 'nav.switchToEnglish' },
  { code: 'hi', label: 'हिंदी', lang: 'hi', ariaKey: 'nav.switchToHindi' },
]

/**
 * EN / हिंदी segmented toggle inside a pressed inset track; the active
 * language sits on a compact raised pill.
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
      className={`neu-inset-sm inline-flex shrink-0 items-center gap-0.5 rounded-full p-1 ${className}`}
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
            className={`inline-flex h-11 min-w-[44px] items-center justify-center rounded-full px-2.5 text-xs font-bold transition duration-200 sm:px-3 ${
              active
                ? 'neu-raised-sm text-brand-800'
                : 'text-ink-600 hover:text-ink-950'
            }`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
