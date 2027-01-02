import axios from 'axios'

export const TOKEN_STORAGE_KEY = 'jalsanket_token'
export const UNAUTHORIZED_EVENT = 'jalsanket:unauthorized'

const configuredBaseUrl = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/+$/, '')

export const API_ORIGIN = configuredBaseUrl

/** Absolute URL for a backend-served path such as an uploaded photo (/uploads/...). */
export function resolveMediaUrl(path) {
  if (!path) return ''
  if (/^https?:\/\//i.test(path)) return path
  return `${configuredBaseUrl}${path.startsWith('/') ? '' : '/'}${path}`
}

/**
 * Retry delay (whole seconds) advertised by a 429/503 response, from either
 * the structured `detail.retry_after_seconds` field or the Retry-After header.
 * Returns 0 when the response did not specify one.
 */
export function getRetryAfterSeconds(error) {
  const response = error?.response
  if (!response) return 0
  const detail = response.data?.detail
  const fromBody = Number(
    detail && typeof detail === 'object' ? detail.retry_after_seconds : undefined,
  )
  const fromHeader = Number(response.headers?.['retry-after'])
  const seconds = Number.isFinite(fromBody) && fromBody > 0
    ? fromBody
    : Number.isFinite(fromHeader) && fromHeader > 0
      ? fromHeader
      : 0
  return Math.min(3600, Math.max(0, Math.ceil(seconds)))
}

/** Structured machine-readable error code (`detail.code`) when present. */
export function getApiErrorCode(error) {
  const detail = error?.response?.data?.detail
  return detail && typeof detail === 'object' ? detail.code : undefined
}

const api = axios.create({
  baseURL: `${configuredBaseUrl}/api`,
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
})

// Attach the Bearer JWT from localStorage to every outgoing request.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY)
  if (token) {
    config.headers = config.headers ?? {}
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// If a protected endpoint rejects our token, clear it and let AuthContext react.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status
    const url = error.config?.url || ''
    const isCredentialAttempt = url.includes('/auth/login') || url.includes('/auth/register')

    // Normalise rate-limit metadata once so every form can show a clear
    // "try again in N seconds" message instead of a generic failure.
    if (error && typeof error === 'object') {
      error.retryAfterSeconds = getRetryAfterSeconds(error)
      error.apiCode = getApiErrorCode(error)
    }

    if (status === 401 && !isCredentialAttempt) {
      localStorage.removeItem(TOKEN_STORAGE_KEY)
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT))
    }
    return Promise.reject(error)
  },
)

export default api
