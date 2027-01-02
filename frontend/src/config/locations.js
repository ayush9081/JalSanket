import { formatCoordinates } from '../utils/format'

export const DEFAULT_PRESET_ID = 'patna'

/**
 * Quick-pick locations. The first block covers the Patna prototype area where
 * the seeded (labelled sample) shelters and reports live; the others let you
 * check live Open-Meteo weather for other Indian cities.
 */
export const PRESET_LOCATIONS = [
  { id: 'patna', areaName: 'Patna, Bihar', lat: 25.5941, lng: 85.1376, local: true },
  { id: 'kankarbagh', areaName: 'Kankarbagh, Patna', lat: 25.5925, lng: 85.16, local: true },
  { id: 'rajendraNagar', areaName: 'Rajendra Nagar, Patna', lat: 25.6135, lng: 85.135, local: true },
  { id: 'patliputra', areaName: 'Patliputra, Patna', lat: 25.625, lng: 85.11, local: true },
  { id: 'danapur', areaName: 'Danapur, Patna', lat: 25.63, lng: 85.045, local: true },
  { id: 'kurji', areaName: 'Kurji, Patna', lat: 25.62, lng: 85.108, local: true },
  { id: 'digha', areaName: 'Digha, Patna', lat: 25.635, lng: 85.085, local: true },
  { id: 'kumhrar', areaName: 'Kumhrar, Patna', lat: 25.59, lng: 85.17, local: true },
  { id: 'gulzarbagh', areaName: 'Gulzarbagh, Patna', lat: 25.605, lng: 85.19, local: true },
  { id: 'boringRoad', areaName: 'Boring Road, Patna', lat: 25.6155, lng: 85.121, local: true },
  { id: 'mumbai', areaName: 'Mumbai, Maharashtra', lat: 19.076, lng: 72.8777 },
  { id: 'delhi', areaName: 'New Delhi, Delhi', lat: 28.6139, lng: 77.209 },
  { id: 'bhagalpur', areaName: 'Bhagalpur, Bihar', lat: 25.2425, lng: 86.9842 },
]

export function getPreset(id) {
  return PRESET_LOCATIONS.find((preset) => preset.id === id) || null
}

export function presetToLocation(preset) {
  return {
    kind: 'preset',
    id: preset.id,
    areaName: preset.areaName,
    lat: preset.lat,
    lng: preset.lng,
  }
}

export function defaultPresetLocation() {
  return presetToLocation(getPreset(DEFAULT_PRESET_ID))
}

/** Display name for the active location (presets are translated). */
export function locationDisplayLabel(location, t) {
  if (!location) return ''
  if (location.kind === 'preset') return t(`location.presets.${location.id}`)
  if (location.kind === 'gps') {
    const coords = formatCoordinates(location.lat, location.lng)
    const area = String(location.areaName || '').trim()
    const label = t('location.myLocation')
    return area && area !== coords ? `${label} — ${area}` : label
  }
  return location.label || location.areaName || formatCoordinates(location.lat, location.lng)
}

/** Human area string (English proper nouns) sent to the weather API. */
export function locationAreaName(location) {
  if (!location) return ''
  if (location.kind === 'gps') {
    const coords = formatCoordinates(location.lat, location.lng)
    const area = String(location.areaName || '').trim()
    return area && area !== coords ? area : coords
  }
  return location.areaName || location.label || formatCoordinates(location.lat, location.lng)
}
