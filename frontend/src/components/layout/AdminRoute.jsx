import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import LoadingScreen from '../ui/LoadingScreen'

/**
 * Route guard for admin-only pages (/admin).
 * - Not logged in: redirect to /login (remembering /admin).
 * - Logged in but not an admin: redirect to /dashboard.
 * - Admin: render the nested routes.
 */
export default function AdminRoute() {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <LoadingScreen />
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  if (user.role !== 'admin') return <Navigate to="/dashboard" replace />
  return <Outlet />
}
