/** Date, distance and number formatting helpers shared across Phase 2 pages. */

function localeFor(language) {
  return language === 'hi' ? 'hi-IN' : 'en-IN'
}

export function toDate(value) {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatDateTime(value, language) {
  const date = toDate(value)
  if (!date) return '—'
  try {
    return new Intl.DateTimeFormat(localeFor(language), {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date)
  } catch {
    return date.toLocaleString()
  }
}

export function formatTime(value, language) {
  const date = toDate(value)
  if (!date) return '—'
  try {
    return new Intl.DateTimeFormat(localeFor(language), {
      hour: 'numeric',
      minute: '2-digit',
    }).format(date)
  } catch {
    return date.toLocaleTimeString()
  }
}

/**
 * Label for an hourly timestamp returned by Open-Meteo ("YYYY-MM-DDTHH:00"),
 * which is already in the location's local time. We format the clock hour only.
 */
export function formatHourLabel(timeString, language) {
  const match = /T(\d{2}):/.exec(String(timeString || ''))
  if (!match) return ''
  const hour = Number(match[1])
  const date = new Date(2000, 0, 1, hour, 0, 0)
  try {
    return new Intl.DateTimeFormat(localeFor(language), {
      hour: 'numeric',
      hour12: true,
    }).format(date)
  } catch {
    return `${hour}:00`
  }
}

/** Short day label ("Sat, 26 Dec") for an Open-Meteo local date-time string. */
export function formatDayLabel(timeString, language) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(timeString || ''))
  if (!match) return ''
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  try {
    return new Intl.DateTimeFormat(localeFor(language), {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(date)
  } catch {
    return `${match[3]}/${match[2]}`
  }
}

export function relativeTimeParts(value, now = Date.now()) {
  const date = toDate(value)
  if (!date) return null
  const diffMs = now - date.getTime()
  if (diffMs < 60_000) return { unit: 'justNow', value: 0 }
  const minutes = Math.floor(diffMs / 60_000)
  if (minutes < 60) return { unit: 'minute', value: Math.max(1, minutes) }
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return { unit: 'hour', value: hours }
  return { unit: 'day', value: Math.floor(hours / 24) }
}

/**
 * Translated relative time, e.g. "3 h ago" / "3 घंटे पहले".
 * Pass `now` (ms) to re-render cleanly from a ticking clock.
 */
export function formatRelative(value, t, now = Date.now()) {
  const parts = relativeTimeParts(value, now)
  if (!parts) return '—'
  if (parts.unit === 'justNow') return t('common.ago.justNow')
  return t(`common.ago.${parts.unit}`, { n: parts.value })
}

export function formatDistance(km) {
  if (km === null || km === undefined) return null
  const value = Number(km)
  if (!Number.isFinite(value)) return null
  if (value < 1) {
    const metres = Math.max(10, Math.round((value * 1000) / 10) * 10)
    return `${metres} m`
  }
  return `${value.toFixed(1)} km`
}

export function formatCoordinates(lat, lng) {
  const latValue = Number(lat)
  const lngValue = Number(lng)
  if (!Number.isFinite(latValue) || !Number.isFinite(lngValue)) return ''
  const latText = `${Math.abs(latValue).toFixed(3)}° ${latValue >= 0 ? 'N' : 'S'}`
  const lngText = `${Math.abs(lngValue).toFixed(3)}° ${lngValue >= 0 ? 'E' : 'W'}`
  return `${latText}, ${lngText}`
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 6371.0088 * 2 * Math.asin(Math.min(1, Math.sqrt(a)))
}

/** Fixed-decimal number or null when the value is missing. */
export function metric(value, digits = 1) {
  if (value === null || value === undefined) return null
  const number = Number(value)
  if (!Number.isFinite(number)) return null
  return number.toFixed(digits)
}
