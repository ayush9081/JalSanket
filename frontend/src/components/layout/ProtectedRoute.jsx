import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import EmailVerificationGate from '../auth/EmailVerificationGate'
import LoadingScreen from '../ui/LoadingScreen'

/**
 * Route guard for all authenticated areas.
 * - While the session is restoring: show a loading screen.
 * - Not logged in: redirect to /login and remember the intended destination.
 * - Logged in but email not verified: show the verification prompt (with
 *   resend + 60-second cooldown) instead of the protected module.
 * - Verified: render the nested routes.
 */
export default function ProtectedRoute() {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <LoadingScreen />
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  if (!user.email_verified) return <EmailVerificationGate />
  return <Outlet />
}
