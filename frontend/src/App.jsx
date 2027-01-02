import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import AdminRoute from './components/layout/AdminRoute'
import AppLayout from './components/layout/AppLayout'
import AuthLayout from './components/layout/AuthLayout'
import ProtectedRoute from './components/layout/ProtectedRoute'
import PublicLayout from './components/layout/PublicLayout'
import ScrollToTop from './components/layout/ScrollToTop'
import { MODULES } from './config/modules'
import AboutPage from './pages/AboutPage'
import AdminDashboardPage from './pages/AdminDashboardPage'
import AlertsPage from './pages/AlertsPage'
import AssistancePage from './pages/AssistancePage'
import DashboardPage from './pages/DashboardPage'
import EmergencyPage from './pages/EmergencyPage'
import FamilyCirclePage from './pages/FamilyCirclePage'
import FloodMapPage from './pages/FloodMapPage'
import FloodRiskMapPage from './pages/FloodRiskMapPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import GuidePage from './pages/GuidePage'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/LoginPage'
import LogoutPage from './pages/LogoutPage'
import ModulePlaceholderPage from './pages/ModulePlaceholderPage'
import NotFoundPage from './pages/NotFoundPage'
import ReportPage from './pages/ReportPage'
import SafeRoutePage from './pages/SafeRoutePage'
import ShelterLocatorPage from './pages/ShelterLocatorPage'
import SignupPage from './pages/SignupPage'
import TimelinePage from './pages/TimelinePage'
import VerifyCircleEmailPage from './pages/VerifyCircleEmailPage'
import VerifyEmailPage from './pages/VerifyEmailPage'

/**
 * Route map
 * ---------
 * Public:            /, /about, /login, /signup, /forgot-password, /verify-email,
 *                    /verify-circle-email (Feature 2 circle email verification)
 * Protected (user):  /dashboard, /map, /flood-risk, /shelters (live Phase 2 pages),
 *                    /report, /routes, /timeline (live Phase 3 pages),
 *                    /alerts, /family, /assistance, /guide (live Phase 4 pages),
 *                    /profile (honest placeholder, the only planned module)
 *                    Dashboard + /family also include Feature 2 live rainfall
 *                    alerts, Test Alert and Family Circle alert-email checks.
 *                    /emergency (Feature 3) hosts the Emergency SOS / I'm Safe
 *                    check-in, reference relief camps and helplines; it is
 *                    linked from the Dashboard and /family, not primary nav.
 * Admin only:        /admin
 *
 * All protected routes redirect to /login when signed out, and show the
 * email-verification prompt instead of the module until the account's email
 * address is verified. /admin additionally redirects non-admin users to
 * /dashboard.
 */
export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        {/* Public pages */}
        <Route element={<PublicLayout />}>
          <Route index element={<LandingPage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        {/* Auth pages (no login required) */}
        <Route element={<AuthLayout />}>
          <Route path="login" element={<LoginPage />} />
          <Route path="signup" element={<SignupPage />} />
          {/* Password reset: email -> 6-digit OTP + new password -> back to login */}
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          {/* Verification screen: 6-digit email OTP (legacy link tokens still supported) */}
          <Route path="verify-email" element={<VerifyEmailPage />} />
          {/* Landing page for the Feature 2 Family Circle alert-email link */}
          <Route path="verify-circle-email" element={<VerifyCircleEmailPage />} />
        </Route>

        {/* Sign-out helper: unguarded so logout never races the route guards */}
        <Route path="logout" element={<LogoutPage />} />

        {/* Protected pages (login required) */}
        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="map" element={<FloodMapPage />} />
            <Route path="flood-risk" element={<FloodRiskMapPage />} />
            <Route path="shelters" element={<ShelterLocatorPage />} />
            <Route path="report" element={<ReportPage />} />
            <Route path="routes" element={<SafeRoutePage />} />
            <Route path="safe-routes" element={<Navigate to="/routes" replace />} />
            <Route path="timeline" element={<TimelinePage />} />
            <Route path="alerts" element={<AlertsPage />} />
            <Route path="family" element={<FamilyCirclePage />} />
            <Route path="emergency" element={<EmergencyPage />} />
            <Route path="assistance" element={<AssistancePage />} />
            <Route path="guide" element={<GuidePage />} />

            {/* Modules that are still labelled placeholders (profile only) */}
            {MODULES.filter((module) => !module.live).map((module) => (
              <Route
                key={module.key}
                path={module.key}
                element={<ModulePlaceholderPage moduleKey={module.key} />}
              />
            ))}

            {/* Admin-only pages */}
            <Route element={<AdminRoute />}>
              <Route path="admin" element={<AdminDashboardPage />} />
            </Route>
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
