import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import api, { TOKEN_STORAGE_KEY, UNAUTHORIZED_EVENT } from '../api/client'
import { useLanguage } from './LanguageContext'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const { language, setLanguage } = useLanguage()
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  // On first load, validate any stored token and restore the session.
  useEffect(() => {
    let active = true

    const handleUnauthorized = () => {
      if (active) setUser(null)
    }
    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized)

    const bootstrap = async () => {
      const token = localStorage.getItem(TOKEN_STORAGE_KEY)
      if (!token) {
        if (active) setLoading(false)
        return
      }
      try {
        const { data } = await api.get('/auth/me')
        if (active) {
          setUser(data)
          setLanguage(data.preferred_language)
        }
      } catch {
        localStorage.removeItem(TOKEN_STORAGE_KEY)
        if (active) setUser(null)
      } finally {
        if (active) setLoading(false)
      }
    }

    bootstrap()
    return () => {
      active = false
      window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized)
    }
  }, [setLanguage])

  const applySession = useCallback(
    (data) => {
      localStorage.setItem(TOKEN_STORAGE_KEY, data.access_token)
      setUser(data.user)
      // The account's saved language becomes the active language after auth.
      setLanguage(data.user.preferred_language)
    },
    [setLanguage],
  )

  const login = useCallback(
    async ({ email, password }) => {
      const { data } = await api.post('/auth/login', {
        email: email.trim().toLowerCase(),
        password,
      })
      applySession(data)
      return data.user
    },
    [applySession],
  )

  const register = useCallback(
    async ({ name, email, phone, password }) => {
      const payload = {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone?.trim() ? phone.trim() : null,
        password,
        preferred_language: language,
      }
      const { data } = await api.post('/auth/register', payload)
      applySession(data)
      // Return the full response so the signup screen can read
      // `verification_required`, `email_delivery_configured`, etc.
      return data
    },
    [applySession, language],
  )

  /** Ask the backend to email a fresh verification link (60s cooldown). */
  const resendVerification = useCallback(async () => {
    const { data } = await api.post('/auth/resend-verification')
    return data
  }, [])

  /**
   * Read the authoritative verification state (delivery config + remaining
   * cooldown). Also unlocks the session if the email was verified elsewhere.
   */
  const fetchVerificationStatus = useCallback(async () => {
    const { data } = await api.get('/auth/verification-status')
    if (data.email_verified) {
      setUser((previous) =>
        previous && !previous.email_verified ? { ...previous, email_verified: true } : previous,
      )
    }
    return data
  }, [])

  /** Consume the emailed token; on success the returned session is applied. */
  const verifyEmail = useCallback(
    async (token) => {
      const { data } = await api.post('/auth/verify-email', { token })
      applySession(data)
      return data
    },
    [applySession],
  )

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY)
    setUser(null)
  }, [])

  const updatePreferredLanguage = useCallback(
    async (preferredLanguage) => {
      if (!user) return null
      try {
        const { data } = await api.patch('/auth/me/language', {
          preferred_language: preferredLanguage,
        })
        setUser(data)
        return data
      } catch (error) {
        // The local choice still applies for this browser session.
        console.warn('Could not sync language preference with the server.', error)
        return null
      }
    },
    [user],
  )

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      register,
      logout,
      resendVerification,
      fetchVerificationStatus,
      verifyEmail,
      updatePreferredLanguage,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === 'admin',
      isVerified: Boolean(user?.email_verified),
      verificationRequired: Boolean(user && !user.email_verified),
    }),
    [
      user,
      loading,
      login,
      register,
      logout,
      resendVerification,
      fetchVerificationStatus,
      verifyEmail,
      updatePreferredLanguage,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider')
  }
  return context
}
