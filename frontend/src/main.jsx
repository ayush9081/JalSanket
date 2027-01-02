import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import 'leaflet/dist/leaflet.css'
import App from './App.jsx'
import ErrorBoundary from './components/layout/ErrorBoundary.jsx'
import { LanguageProvider } from './context/LanguageContext.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { LocationProvider } from './context/LocationContext.jsx'

// Request cancellations (rapid navigation / filter changes) and other stray
// promise rejections must never surface as an unhandled-error overlay or a
// blank screen. Components still handle their own errors; this is a last line
// of defence that keeps the UI alive and logs for developers.
if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason
    const name = reason?.name || ''
    const code = reason?.code || ''
    const message = typeof reason === 'string' ? reason : reason?.message || ''
    const isCancellation =
      name === 'CanceledError' ||
      name === 'AbortError' ||
      code === 'ERR_CANCELED' ||
      /canceled|cancelled|aborted/i.test(message)
    if (isCancellation) {
      event.preventDefault()
      return
    }
    // Non-cancellation rejections are logged rather than crashing the app.
    console.error('Unhandled promise rejection:', reason)
    event.preventDefault()
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <LanguageProvider>
        <AuthProvider>
          <LocationProvider>
            <App />
          </LocationProvider>
        </AuthProvider>
      </LanguageProvider>
    </ErrorBoundary>
  </StrictMode>,
)
