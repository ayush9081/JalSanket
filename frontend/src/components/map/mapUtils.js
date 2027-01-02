import {
  DISTRICT_RISK_TONES,
  RISK_TONES,
  SEVERITY_COLORS,
  SHELTER_MARKER_COLORS,
  hexToRgba,
} from '../../config/mapStyles'
import { formatCoordinates, formatDateTime, formatDistance, formatRelative } from '../../utils/format'

/** Escape text before putting it inside Leaflet popup HTML. */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;'
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '"':
        return '&quot;'
      default:
        return '&#39;'
    }
  })
}

const GLYPHS = {
  user: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" /><circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none" /></svg>',
  shelter:
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5" /><path d="M5.5 9.5V21h13V9.5" /><path d="M10 21v-6h4v6" /></svg>',
  report:
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" aria-hidden="true"><path d="M12 4.5v9" /><circle cx="12" cy="18.5" r="1.3" fill="currentColor" stroke="none" /></svg>',
  start:
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.4" fill="currentColor" stroke="none" /></svg>',
  end:
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 21V4h11l-2.2 4.3L17 12.6H6" /><path d="M6 21h6" /></svg>',
  hazard:
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4.2 3 19.6h18L12 4.2Z" /><path d="M12 10.2v3.8" /><circle cx="12" cy="16.6" r="1" fill="currentColor" stroke="none" /></svg>',
  automated:
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 15.5a4 4 0 0 1 .6-7.95A5.5 5.5 0 0 1 18 8.4a3.5 3.5 0 0 1-.5 6.96H7Z" /><path d="M12 12v3.2" /><circle cx="12" cy="17.8" r="0.9" fill="currentColor" stroke="none" /></svg>',
  pin:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11Z" /><circle cx="12" cy="10" r="2.4" fill="currentColor" stroke="none" /></svg>',
  district:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="7.2" /><circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" /></svg>',
}

/** Dark ink or white, whichever reads better on the given hex colour. */
function readableInk(hex) {
  const clean = String(hex || '').replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  if (!/^[0-9a-f]{6}$/i.test(full)) return '#141816'
  const channels = [0, 2, 4].map((offset) => {
    const value = Number.parseInt(full.slice(offset, offset + 2), 16) / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
  return luminance > 0.42 ? '#141816' : '#ffffff'
}

/** HTML for a coloured circular pin used through Leaflet's L.divIcon. */
export function markerIconHtml({ kind, color, ring, size = 30, pulse = false }) {
  const safeColor = /^#[0-9a-f]{3,8}$/i.test(String(color)) ? color : '#0F766E'
  const safeRing = ring && /^rgba?\([\d.,\s]+\)$/.test(ring) ? ring : hexToRgba(safeColor, 0.28)
  return `<div class="js-pin js-pin--${escapeHtml(kind)}${pulse ? ' js-pin--pulse' : ''}" style="width:${size}px;height:${size}px;background:${safeColor};color:${readableInk(safeColor)};box-shadow:0 0 0 5px ${safeRing},0 8px 18px -6px rgba(24,40,32,0.85)"><span class="js-pin__glyph">${GLYPHS[kind] || ''}</span></div>`
}

// Mix a hex colour toward black so small badge text stays WCAG-friendly on the
// light paper popups while the tint and border keep the hue.
function darkenHex(hex, amount = 0.3) {
  const clean = String(hex || '').replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  if (!/^[0-9a-f]{6}$/i.test(full)) return '#141816'
  const num = Number.parseInt(full, 16)
  const channels = [(num >> 16) & 255, (num >> 8) & 255, num & 255].map((v) =>
    Math.round(v * (1 - amount)),
  )
  return `#${channels.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

function badge(text, color) {
  return `<span class="js-popup__badge" style="border-color:${hexToRgba(color, 0.4)};background:${hexToRgba(color, 0.14)};color:${darkenHex(color, 0.3)}">${escapeHtml(text)}</span>`
}

function toneBadge(text, tone) {
  return `<span class="js-popup__badge js-popup__badge--${tone}">${escapeHtml(text)}</span>`
}

function gridRow(label, value) {
  return `<div class="js-popup__cell"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`
}

// ---------------------------------------------------------------------------
// Popup builders
// ---------------------------------------------------------------------------
export function buildUserPopupHtml({ t, locationLabel, risk, weather }) {
  const levelKey = risk?.level_key || 'low'
  const tone = RISK_TONES[levelKey] || RISK_TONES.low
  const rainfall = weather?.rainfall || {}
  const current = weather?.current || {}
  const isLive = weather?.data_source === 'live_open_meteo'
  const conditionKey = current.condition_key || 'unknown'
  const rows = [
    gridRow(t('weather.last24'), t('weather.mm', { value: Number(rainfall.last_24h_mm || 0).toFixed(1) })),
    gridRow(t('weather.next24'), t('weather.mm', { value: Number(rainfall.next_24h_mm || 0).toFixed(1) })),
  ]
  if (current.temperature_c !== null && current.temperature_c !== undefined) {
    rows.push(gridRow(t('weather.temperature'), `${Number(current.temperature_c).toFixed(0)}°C`))
    rows.push(gridRow(t('weather.conditionLabel'), t(`weather.condition.${conditionKey}`)))
  }
  return `<div class="js-popup">
    <div class="js-popup__eyebrow"><span class="js-popup__dot" style="background:${tone.hex}"></span>${escapeHtml(t('map.popup.youEyebrow'))}</div>
    <p class="js-popup__title">${escapeHtml(locationLabel)}</p>
    <div class="js-popup__badges">
      ${badge(t('weather.riskLevel', { level: t(`risk.level.${levelKey}`) }), tone.hex)}
      ${toneBadge(t('risk.badgePrototype'), 'prototype')}
    </div>
    <dl class="js-popup__grid">${rows.join('')}</dl>
    <p class="js-popup__note">${escapeHtml(isLive ? t('weather.source.liveNote') : t('weather.source.fallbackNote'))}</p>
    <p class="js-popup__note">${escapeHtml(t('map.popup.youNote'))}</p>
  </div>`
}

/**
 * Popup for a Bihar district flood-risk zone/marker. Shows the district name,
 * four-level risk band, current rainfall/weather and last-updated time, and
 * never presents fallback estimates as live observations.
 */
export function buildDistrictPopupHtml({ district, language, t }) {
  const riskKey = district?.risk?.level_key || 'low'
  const tone = DISTRICT_RISK_TONES[riskKey] || DISTRICT_RISK_TONES.low
  const name = language === 'hi' ? district?.name_hi || district?.name : district?.name
  const rainfall = district?.rainfall || {}
  const current = district?.current || {}
  const isLive = district?.is_live === true
  const conditionKey = current.condition_key || 'unknown'
  const updated = district?.fetched_at ? formatDateTime(district.fetched_at, language) : '—'
  const rows = [
    gridRow(
      t('floodRisk.popup.rainLast24'),
      t('weather.mm', { value: Number(rainfall.last_24h_mm || 0).toFixed(1) }),
    ),
    gridRow(
      t('floodRisk.popup.rainNext24'),
      t('weather.mm', { value: Number(rainfall.next_24h_mm || 0).toFixed(1) }),
    ),
    gridRow(
      t('floodRisk.popup.peakHourly'),
      t('weather.mm', { value: Number(rainfall.peak_hourly_next_24h_mm || 0).toFixed(1) }),
    ),
    gridRow(t('floodRisk.popup.condition'), t(`weather.condition.${conditionKey}`)),
    gridRow(t('floodRisk.popup.temperature'), current.temperature_c !== null && current.temperature_c !== undefined ? `${Math.round(Number(current.temperature_c))}°C` : '—'),
    gridRow(t('floodRisk.popup.updated'), updated),
  ]
  const badges = [
    badge(t(`floodRisk.levels.${riskKey}`), tone.hex),
    toneBadge(t('floodRisk.prototypeBadge'), 'prototype'),
  ]
  if (!isLive) badges.push(toneBadge(t('floodRisk.popup.fallbackChip'), 'sample'))
  return `<div class="js-popup" data-district-popup="${escapeHtml(district?.id || '')}">
    <div class="js-popup__eyebrow"><span class="js-popup__dot" style="background:${tone.hex}"></span>${escapeHtml(t('floodRisk.popup.eyebrow'))}</div>
    <p class="js-popup__title">${escapeHtml(name || '')}</p>
    <div class="js-popup__badges">${badges.join('')}</div>
    <dl class="js-popup__grid">${rows.join('')}</dl>
    <p class="js-popup__note">${escapeHtml(isLive ? t('floodRisk.popup.liveNote') : t('floodRisk.popup.fallbackNote'))}</p>
    <p class="js-popup__note">${escapeHtml(t('floodRisk.popup.disclaimer'))}</p>
  </div>`
}

/** Popup for the browser-GPS "Locate Me" pin on the district risk map. */
export function buildGpsPopupHtml({ lat, lng, accuracy, t }) {
  const rows = [gridRow(t('floodRisk.gps.popupCoordsLabel'), formatCoordinates(lat, lng))]
  if (accuracy !== null && accuracy !== undefined && Number.isFinite(Number(accuracy))) {
    rows.push(gridRow(t('floodRisk.gps.accuracyLabel'), `≈ ${Math.round(Number(accuracy))} m`))
  }
  return `<div class="js-popup" data-gps-popup="true">
    <div class="js-popup__eyebrow"><span class="js-popup__dot" style="background:${SHELTER_MARKER_COLORS.user}"></span>${escapeHtml(t('floodRisk.gps.popupEyebrow'))}</div>
    <p class="js-popup__title">${escapeHtml(t('floodRisk.gps.popupTitle'))}</p>
    <dl class="js-popup__grid">${rows.join('')}</dl>
    <p class="js-popup__note">${escapeHtml(t('floodRisk.gps.popupNote'))}</p>
  </div>`
}

export function buildShelterPopupHtml(shelter, t) {
  const open = Boolean(shelter.is_operational)
  const color = open ? '#1F8A63' : '#64748B'
  const isSample = shelter.data_label === 'sample_prototype'
  const rows = []
  if (shelter.available_spots !== null && shelter.available_spots !== undefined) {
    rows.push(
      gridRow(
        t('map.popup.available'),
        shelter.available_spots === 0
          ? t('shelters.capacity.full')
          : `${shelter.available_spots}${shelter.capacity ? ` / ${shelter.capacity}` : ''}`,
      ),
    )
  } else if (shelter.capacity !== null && shelter.capacity !== undefined) {
    rows.push(gridRow(t('map.popup.capacity'), String(shelter.capacity)))
  }
  if (shelter.capacity === null && shelter.available_spots === null) {
    rows.push(gridRow(t('map.popup.capacity'), t('map.popup.noCapacity')))
  }
  if (shelter.contact_phone) {
    rows.push(gridRow(t('map.popup.contact'), shelter.contact_phone))
  }
  if (shelter.updated_at) {
    rows.push(gridRow(t('map.popup.updated'), formatRelative(shelter.updated_at, t)))
  }
  const distance = formatDistance(shelter.distance_km)
  const badges = [
    toneBadge(isSample ? t('shelters.badge.sample') : t('shelters.badge.verified'), isSample ? 'sample' : 'verified'),
    badge(open ? t('map.popup.shelterOpen') : t('map.popup.shelterClosed'), color),
  ]
  return `<div class="js-popup">
    <div class="js-popup__eyebrow"><span class="js-popup__dot" style="background:${color}"></span>${escapeHtml(t('map.popup.shelterEyebrow'))}${distance ? ` · ${escapeHtml(distance)}` : ''}</div>
    <p class="js-popup__title">${escapeHtml(shelter.name)}</p>
    <div class="js-popup__badges">${badges.join('')}</div>
    <p class="js-popup__text">${escapeHtml(shelter.address)}</p>
    ${rows.length ? `<dl class="js-popup__grid">${rows.join('')}</dl>` : ''}
    ${isSample ? `<p class="js-popup__note">${escapeHtml(t('map.popup.sampleShelterNote'))}</p>` : ''}
    <a class="js-popup__link" data-nav="/shelters?focus=${encodeURIComponent(shelter.id)}" href="/shelters?focus=${encodeURIComponent(shelter.id)}">${escapeHtml(t('map.popup.openShelterList'))}</a>
  </div>`
}

/** Popup for a route start / destination marker (Phase 3). */
export function buildRoutePointPopupHtml({ t, eyebrow, title, color }) {
  return `<div class="js-popup">
    <div class="js-popup__eyebrow"><span class="js-popup__dot" style="background:${escapeHtml(color)}"></span>${escapeHtml(eyebrow)}</div>
    <p class="js-popup__title">${escapeHtml(title)}</p>
    <p class="js-popup__note">${escapeHtml(t('routesPage.markerPopupNote'))}</p>
  </div>`
}

/** Popup for a reported hazard pin flagged along a route (Phase 3). */
export function buildRouteHazardPopupHtml(hazard, t, language) {
  const severity = hazard.severity || 'moderate'
  const color =
    severity === 'high' ? '#D9465A' : severity === 'moderate' ? '#D9622B' : '#C9852B'
  const badges = [
    badge(t(`reports.severity.${severity}`), color),
    toneBadge(
      t(`reports.status.${hazard.status || 'unverified'}`),
      hazard.status === 'verified' ? 'verified' : 'sample',
    ),
  ]
  return `<div class="js-popup">
    <div class="js-popup__eyebrow"><span class="js-popup__dot" style="background:${color}"></span>${escapeHtml(t('routesPage.hazard.eyebrow'))}</div>
    <p class="js-popup__title">${escapeHtml(hazard.title)}</p>
    <div class="js-popup__badges">${badges.join('')}</div>
    <dl class="js-popup__grid">
      ${gridRow(t('map.popup.reportCategory'), t(`reports.category.${hazard.category || 'other'}`))}
      ${gridRow(t('map.popup.reportArea'), hazard.area_name || '—')}
      ${gridRow(t('routesPage.hazard.distanceToRoute'), formatDistance(hazard.distance_km) || '—')}
    </dl>
    <p class="js-popup__note">${escapeHtml(t('routesPage.hazard.statusNote'))}</p>
    <a class="js-popup__link" data-nav="/map?focus=report&id=${encodeURIComponent(hazard.id)}" href="/map?focus=report&id=${encodeURIComponent(hazard.id)}">${escapeHtml(t('routesPage.hazard.openOnMap'))}</a>
  </div>`
}

export function buildReportPopupHtml(report, t, language) {
  const severity = report.severity || 'moderate'
  const color = SEVERITY_COLORS[severity] || SEVERITY_COLORS.moderate
  const badges = [
    badge(t(`reports.severity.${severity}`), color),
    toneBadge(t(`reports.status.${report.status || 'unverified'}`), report.status === 'verified' ? 'verified' : 'sample'),
  ]
  return `<div class="js-popup">
    <div class="js-popup__eyebrow"><span class="js-popup__dot" style="background:${color}"></span>${escapeHtml(t('map.popup.reportEyebrow'))}</div>
    <p class="js-popup__title">${escapeHtml(report.title)}</p>
    <div class="js-popup__badges">${badges.join('')}</div>
    <p class="js-popup__text">${escapeHtml(report.description || '')}</p>
    <dl class="js-popup__grid">
      ${gridRow(t('map.popup.reportCategory'), t(`reports.category.${report.category || 'other'}`))}
      ${gridRow(t('map.popup.reportArea'), report.area_name || '—')}
      ${gridRow(t('map.popup.reportReported'), formatDateTime(report.created_at, language))}
    </dl>
  </div>`
}

export function buildAutomatedRiskPopupHtml(signal, t, language) {
  if (!signal) return ''
  const severity = signal.severity || 'moderate'
  const color = SEVERITY_COLORS[severity] || SEVERITY_COLORS.moderate
  const kindKey = signal.kind || 'heavy_rain'
  const kindLabel = t(`reports.automatedKind.${kindKey}`)
  const rows = [
    gridRow(t('map.popup.automatedType'), kindLabel),
    gridRow(t('map.popup.reportArea'), signal.area_name || '—'),
    gridRow(t('map.popup.automatedSource'), signal.source_name || '—'),
    gridRow(t('map.popup.automatedIssued'), formatDateTime(signal.issued_at, language)),
  ]
  return `<div class="js-popup" data-automated-risk="true">
    <div class="js-popup__eyebrow"><span class="js-popup__dot" style="background:${color}"></span>${escapeHtml(t('map.popup.automatedEyebrow'))}</div>
    <p class="js-popup__title">${escapeHtml(signal.title || kindLabel)}</p>
    <div class="js-popup__badges">
      ${badge(t(`reports.severity.${severity}`), color)}
      ${toneBadge(t('reports.automatedBadge'), 'prototype')}
    </div>
    <p class="js-popup__text">${escapeHtml(signal.description || '')}</p>
    <dl class="js-popup__grid">${rows.join('')}</dl>
    <p class="js-popup__note">${escapeHtml(t('map.popup.automatedNote'))}</p>
  </div>`
}
