/** Helpers shared by place search inputs and map/report pin pickers. */

export function placeFullLabel(place, fallback = '') {
  if (!place) return fallback
  const label = String(place.label || '').trim()
  const name = String(place.name || '').trim()
  return (label || name || fallback).trim()
}

function clampLabel(value, max) {
  const text = String(value || '').trim()
  if (text.length <= max) return text
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`
}

/**
 * Concise human label for area text fields (max 120 chars to match the API):
 * "Kurji, Patna, Bihar" rather than a 240-char full postal display name.
 */
export function placeShortLabel(place, max = 120, fallback = '') {
  if (!place) return clampLabel(fallback, max)
  const parts = []
  const seen = new Set()
  for (const raw of [place.name, place.district, place.state]) {
    const text = String(raw || '').trim()
    if (!text) continue
    const key = text.toLocaleLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    parts.push(text)
  }
  const composed = parts.join(', ') || placeFullLabel(place, fallback)
  return clampLabel(composed, max)
}

export function placeSourceLabelKey(place) {
  if (place?.source === 'openstreetmap') return 'placeSearch.source.openstreetmap'
  if (place?.source === 'photon') return 'placeSearch.source.photon'
  if (place?.source === 'open_meteo') return 'placeSearch.source.openMeteo'
  return null
}
