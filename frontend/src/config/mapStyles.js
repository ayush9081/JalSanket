/** Shared colour tokens for risk, report severity/status and map markers. */

export const RISK_TONES = {
  low: {
    hex: '#1F8A63',
    badge: 'border-emerald-600/30 bg-emerald-600/10 text-emerald-800',
    ring: 'border-emerald-600/30 bg-emerald-600/[0.08]',
    bar: 'from-emerald-600 to-teal-500',
    tile: 'border-emerald-600/30 bg-emerald-600/10 text-emerald-700',
  },
  moderate: {
    hex: '#C9852B',
    badge: 'border-amber-600/30 bg-amber-600/10 text-amber-800',
    ring: 'border-amber-600/30 bg-amber-600/[0.08]',
    bar: 'from-amber-600 to-orange-600',
    tile: 'border-amber-600/30 bg-amber-600/10 text-amber-700',
  },
  elevated: {
    hex: '#D9465A',
    badge: 'border-rose-600/30 bg-rose-600/10 text-rose-800',
    ring: 'border-rose-600/30 bg-rose-600/[0.08]',
    bar: 'from-rose-600 to-orange-600',
    tile: 'border-rose-600/30 bg-rose-600/10 text-rose-700',
  },
}

// Four-level district flood-risk bands (Feature 1). Green = Low,
// Yellow = Moderate, Orange = High, Red = Critical.
export const DISTRICT_RISK_TONES = {
  low: {
    hex: '#1F8A63',
    badge: 'border-emerald-600/35 bg-emerald-600/10 text-emerald-800',
    soft: 'border-emerald-600/25 bg-emerald-600/[0.07]',
    text: 'text-emerald-800',
    solid: 'bg-emerald-600',
  },
  moderate: {
    hex: '#D9A21B',
    badge: 'border-yellow-600/40 bg-yellow-400/15 text-yellow-900',
    soft: 'border-yellow-600/30 bg-yellow-400/[0.10]',
    text: 'text-yellow-900',
    solid: 'bg-yellow-500',
  },
  high: {
    hex: '#E07A3F',
    badge: 'border-orange-600/40 bg-orange-500/15 text-orange-900',
    soft: 'border-orange-600/30 bg-orange-500/[0.09]',
    text: 'text-orange-900',
    solid: 'bg-orange-500',
  },
  critical: {
    hex: '#C81E3A',
    badge: 'border-rose-700/40 bg-rose-600/12 text-rose-900',
    soft: 'border-rose-700/30 bg-rose-600/[0.08]',
    text: 'text-rose-900',
    solid: 'bg-rose-600',
  },
}

export const SEVERITY_COLORS = {
  low: '#D99A2B',
  moderate: '#E07A3F',
  high: '#D9465A',
}

export const SEVERITY_TONES = {
  low: 'border-yellow-500/30 bg-yellow-500/10 text-yellow-800',
  moderate: 'border-orange-600/30 bg-orange-600/10 text-orange-800',
  high: 'border-rose-600/30 bg-rose-600/10 text-rose-800',
}

export const SEVERITY_DOT = {
  low: '#D99A2B',
  moderate: '#E07A3F',
  high: '#D9465A',
}

export const REPORT_STATUS_TONES = {
  verified: 'border-emerald-600/30 bg-emerald-600/10 text-emerald-800',
  unverified: 'border-amber-600/30 bg-amber-600/10 text-amber-800',
  rejected: 'border-rose-600/25 bg-rose-600/10 text-rose-800',
}

export const SHELTER_MARKER_COLORS = {
  open: '#1F8A63',
  closed: '#64748B',
  user: '#0F766E',
}

// Safe-route planning palette (Phase 3) in the light editorial theme.
export const ROUTE_COLORS = {
  start: '#0F766E',
  destination: '#3B6F95',
  selected: '#0F766E',
  selectedFlagged: '#D9622B',
  other: '#64748B',
  hazard: '#C9852B',
  hazardModerate: '#D9622B',
  hazardHigh: '#D9465A',
}

// Flagged hazard pins use amber for low/moderate and coral for high severity.
export const ROUTE_HAZARD_COLORS = {
  low: '#C9852B',
  moderate: '#D9622B',
  high: '#D9465A',
}

export function hexToRgba(hex, alpha = 1) {
  const clean = String(hex || '').replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  const num = Number.parseInt(full, 16)
  if (Number.isNaN(num)) return `rgba(148, 163, 184, ${alpha})`
  const r = (num >> 16) & 255
  const g = (num >> 8) & 255
  const b = num & 255
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}
