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

    if (status === 401 && !isCredentialAttempt) {
      localStorage.removeItem(TOKEN_STORAGE_KEY)
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT))
    }
    return Promise.reject(error)
  },
)

export default api
