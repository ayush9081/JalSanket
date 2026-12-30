import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import LoadingScreen from '../components/ui/LoadingScreen'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'

/**
 * Dedicated, unguarded sign-out route.
 *
 * Clearing the session while still standing on a protected URL would make
 * ProtectedRoute redirect to /login. Routing through /logout first unmounts
 * every guard, so signing out always lands cleanly on the public home page.
 */
export default function LogoutPage() {
  const { logout } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const handled = useRef(false)

  useEffect(() => {
    // Guards against React StrictMode running effects twice in development.
    if (handled.current) return
    handled.current = true
    logout()
    navigate('/', { replace: true })
  }, [logout, navigate])

  return <LoadingScreen label={t('common.signingOut')} />
}
