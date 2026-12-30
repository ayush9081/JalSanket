import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import en from '../locales/en.json'
import hi from '../locales/hi.json'

export const LANGUAGE_STORAGE_KEY = 'jalsanket_language'
export const SUPPORTED_LANGUAGES = ['en', 'hi']

const dictionaries = { en, hi }
const LanguageContext = createContext(null)

function readStoredLanguage() {
  if (typeof window === 'undefined') return 'en'
  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY)
    return SUPPORTED_LANGUAGES.includes(stored) ? stored : 'en'
  } catch {
    return 'en'
  }
}

function resolveKey(dictionary, key) {
  return key.split('.').reduce((value, part) => {
    if (value && typeof value === 'object' && part in value) return value[part]
    return undefined
  }, dictionary)
}

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(readStoredLanguage)

  useEffect(() => {
    document.documentElement.lang = language
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language)
    } catch {
      // Storage can be unavailable in private modes; language still works in memory.
    }
  }, [language])

  const setLanguage = useCallback((nextLanguage) => {
    if (SUPPORTED_LANGUAGES.includes(nextLanguage)) {
      setLanguageState(nextLanguage)
    }
  }, [])

  const toggleLanguage = useCallback(() => {
    setLanguageState((current) => (current === 'en' ? 'hi' : 'en'))
  }, [])

  const t = useCallback(
    (key, vars) => {
      let value = resolveKey(dictionaries[language], key)
      if (typeof value !== 'string') {
        // Fall back to English if a Hindi key is ever missing.
        value = resolveKey(dictionaries.en, key)
      }
      if (typeof value !== 'string') return key
      if (!vars) return value
      return value.replace(/\{(\w+)\}/g, (match, name) =>
        vars[name] !== undefined && vars[name] !== null ? String(vars[name]) : match,
      )
    },
    [language],
  )

  const value = useMemo(
    () => ({ language, setLanguage, toggleLanguage, t }),
    [language, setLanguage, toggleLanguage, t],
  )

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const context = useContext(LanguageContext)
  if (!context) {
    throw new Error('useLanguage must be used inside a LanguageProvider')
  }
  return context
}
