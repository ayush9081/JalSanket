/** Helpers for post-login redirects. Only same-origin absolute paths are allowed. */

export function getSafeRedirect(state, fallback = '/dashboard') {
  const from = state?.from
  let candidate = ''

  if (typeof from === 'string') {
    candidate = from
  } else if (from && typeof from === 'object' && typeof from.pathname === 'string') {
    candidate = `${from.pathname}${typeof from.search === 'string' ? from.search : ''}${
      typeof from.hash === 'string' ? from.hash : ''
    }`
  }

  if (!candidate || !candidate.startsWith('/') || candidate.startsWith('//')) {
    return fallback
  }

  const pathOnly = candidate.split(/[?#]/)[0]
  if (['/login', '/signup', '/'].includes(pathOnly)) {
    return fallback
  }
  return candidate
}

export function getHomePath(user) {
  return user?.role === 'admin' ? '/admin' : '/dashboard'
}

export function getPostAuthPath(state, user) {
  return getSafeRedirect(state, getHomePath(user))
}
