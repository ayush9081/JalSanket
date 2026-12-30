/**
 * Turn an axios error from the JalSanket API into a readable message.
 * Handles FastAPI string details and validation-error arrays.
 */
export function extractApiError(error, fallback) {
  const detail = error?.response?.data?.detail
  if (typeof detail === 'string' && detail.trim()) {
    return { message: detail.trim(), field: null }
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0]
    let message = typeof first?.msg === 'string' ? first.msg : ''
    message = message.replace(/^Value error,\s*/i, '').trim()
    const location = Array.isArray(first?.loc) ? first.loc[first.loc.length - 1] : null
    return {
      message: message || fallback,
      field: typeof location === 'string' ? location : null,
    }
  }
  return { message: fallback, field: null }
}
