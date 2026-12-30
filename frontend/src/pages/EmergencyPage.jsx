import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Flame,
  HeartPulse,
  Home,
  Info,
  LifeBuoy,
  Loader2,
  LocateFixed,
  Mail,
  MapPin,
  Phone,
  PhoneCall,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Tent,
  TriangleAlert,
  UserRound,
  Users,
  Waves,
  X,
} from 'lucide-react'
import api from '../api/client'
import { locationDisplayLabel } from '../config/locations'
import { useLanguage } from '../context/LanguageContext'
import { useLocation } from '../context/LocationContext'
import { formatDateTime, formatDistance, formatRelative } from '../utils/format'

const MAX_MESSAGE = 300
const MAX_RECENT = 5
const DELIVERY_STATUSES = ['sent', 'partial', 'failed', 'unconfigured']
const SAFETY_STATUSES = ['safe', 'need_help', 'evacuating', 'unknown']
const OPERATIONAL_STATUSES = ['not_verified', 'reported_open', 'reported_closed']

const QUICK_DIAL = [
  { key: 'emergency', dial: '112' },
  { key: 'ambulance', dial: '108' },
  { key: 'disaster', dial: '1070' },
  { key: 'police', dial: '100' },
  { key: 'fire', dial: '101' },
]

const SAFETY_TONES = {
  safe: {
    badge: 'border-emerald-600/35 bg-emerald-600/10 text-emerald-800',
    dot: 'bg-emerald-600',
    tile: 'border-emerald-600/25 bg-emerald-600/10 text-emerald-700',
  },
  need_help: {
    badge: 'border-rose-600/35 bg-rose-600/10 text-rose-800',
    dot: 'bg-rose-600',
    tile: 'border-rose-600/25 bg-rose-600/10 text-rose-700',
  },
  evacuating: {
    badge: 'border-amber-600/35 bg-amber-600/10 text-amber-800',
    dot: 'bg-amber-500',
    tile: 'border-amber-600/25 bg-amber-600/10 text-amber-700',
  },
  unknown: {
    badge: 'border-ink-950/15 bg-white/70 text-ink-700',
    dot: 'bg-ink-400',
    tile: 'border-ink-950/15 bg-white/70 text-ink-600',
  },
}

const DELIVERY_TONES = {
  sent: 'border-emerald-600/30 bg-emerald-600/10 text-emerald-800',
  partial: 'border-amber-600/35 bg-amber-600/10 text-amber-900',
  failed: 'border-rose-600/35 bg-rose-600/10 text-rose-800',
  unconfigured: 'border-ink-950/15 bg-white/80 text-ink-700',
}

function translated(t, key, fallback) {
  const value = t(key)
  return value && value !== key ? value : fallback
}

function formatCoords(lat, lng) {
  const latValue = Number(lat)
  const lngValue = Number(lng)
  if (!Number.isFinite(latValue) || !Number.isFinite(lngValue)) return ''
  return `${latValue.toFixed(5)}, ${lngValue.toFixed(5)}`
}

function mapSearchUrl(lat, lng) {
  return `https://www.google.com/maps/search/?api=1&query=${Number(lat)},${Number(lng)}`
}

function cleanDeliveryStatus(value) {
  return DELIVERY_STATUSES.includes(value) ? value : 'failed'
}

function deliveryFromEvent(event) {
  const status = cleanDeliveryStatus(event?.email_status)
  return {
    status,
    provider: event?.email_provider || null,
    configured: status !== 'unconfigured',
    recipients_total: Number(event?.recipients_total || 0),
    recipients_sent: Number(event?.recipients_sent || 0),
    recipients_failed: Number(event?.recipients_failed || 0),
    recipients: Array.isArray(event?.recipients) ? event.recipients : [],
    error: event?.email_error || null,
  }
}

function mergeResultIntoStatus(previous, eventType, data) {
  const event = data.event
  const rest = (previous?.recent_events || []).filter((item) => item.id !== event.id)
  const next = {
    ...previous,
    safety_status: data.safety_status,
    last_sos: eventType === 'sos' ? event : previous?.last_sos || null,
    last_safe: eventType === 'safe' ? event : previous?.last_safe || null,
    recent_events: [event, ...rest].slice(0, MAX_RECENT),
  }
  return next
}

function campIcon(kind) {
  return kind === 'relief_camp' ? Tent : Home
}

function helplineIcon(category) {
  switch (category) {
    case 'police':
      return ShieldAlert
    case 'ambulance':
      return HeartPulse
    case 'fire':
      return Flame
    case 'disaster':
      return Waves
    case 'state_control_room':
      return Radio
    case 'ndrf':
    case 'sdrf':
      return LifeBuoy
    case 'emergency':
    default:
      return Siren
  }
}

/* ------------------------------------------------------------------------- */
/* SOS confirmation dialog (focus trap, Escape to close, 44px targets)       */
/* ------------------------------------------------------------------------- */
function SosConfirmDialog({
  message,
  gps,
  recipients,
  statusLoaded,
  emailConfigured,
  cooldownRemaining,
  sending,
  error,
  onCancel,
  onConfirm,
  t,
}) {
  const dialogRef = useRef(null)
  const cancelRef = useRef(null)
  const gpsCaptured = gps.status === 'captured'
  const coords = gpsCaptured ? formatCoords(gps.lat, gps.lng) : ''

  useEffect(() => {
    const previousFocus = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    if (cancelRef.current) cancelRef.current.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      if (previousFocus && typeof previousFocus.focus === 'function') {
        previousFocus.focus()
      }
    }
  }, [])

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        if (!sending) onCancel()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const nodes = dialogRef.current.querySelectorAll(
        'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])',
      )
      if (nodes.length === 0) return
      const first = nodes[0]
      const last = nodes[nodes.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onCancel, sending])

  const trimmedMessage = message.trim()

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center overflow-y-auto bg-ink-950/60 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      data-role="sos-confirm-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !sending) {
          // Stop the browser's default mousedown focus shift so the dialog's
          // cleanup can restore focus to the SOS opener reliably.
          event.preventDefault()
          onCancel()
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sos-confirm-title"
        aria-describedby="sos-confirm-desc"
        data-role="sos-confirm-dialog"
        tabIndex={-1}
        className="relative my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-lg overflow-y-auto rounded-2xl border border-rose-600/30 bg-paper-light p-4 text-left shadow-2xl sm:p-6"
      >
        <button
          type="button"
          onClick={onCancel}
          disabled={sending}
          aria-label={t('emergency.sos.modal.closeAria')}
          data-action="close-sos"
          className="absolute right-2 top-2 inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-600 transition hover:bg-ink-950/[0.06] hover:text-ink-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 disabled:opacity-50"
        >
          <X size={18} aria-hidden="true" />
        </button>

        <div className="flex items-start gap-3 pr-10">
          <span className="icon-tile border-rose-600/25 bg-rose-600/10 text-rose-700">
            <Siren size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2
              id="sos-confirm-title"
              className="font-display text-xl font-bold leading-snug tracking-tight text-ink-950"
            >
              {t('emergency.sos.modal.title')}
            </h2>
            <p id="sos-confirm-desc" className="mt-1.5 text-sm leading-relaxed text-ink-700/90">
              {t('emergency.sos.modal.description')}
            </p>
          </div>
        </div>

        <a
          href="tel:112"
          data-call="112"
          data-role="modal-call-112"
          aria-label={t('emergency.helplines.callAria', {
            name: t('emergency.helplines.items.emergency_112.name'),
            number: '112',
          })}
          className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-rose-700 px-4 py-2.5 text-sm font-bold text-white shadow-[0_16px_30px_-18px_rgba(190,18,60,0.7)] transition hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
        >
          <Phone size={16} aria-hidden="true" />
          {t('emergency.sos.modal.callNow')}
        </a>

        <dl className="mt-4 space-y-2.5 rounded-2xl border border-ink-950/[0.08] bg-white/70 p-3.5 text-xs">
          <div>
            <dt className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-600">
              {t('emergency.sos.modal.summaryType')}
            </dt>
            <dd className="mt-0.5 text-sm font-semibold text-rose-800">
              {t('emergency.sos.delivery.eventSos')}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-600">
              {t('emergency.sos.modal.summaryMessage')}
            </dt>
            <dd className="mt-0.5 break-words text-sm text-ink-900">
              {trimmedMessage || t('emergency.sos.modal.messageNone')}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-600">
              {t('emergency.sos.modal.summaryLocation')}
            </dt>
            <dd className="mt-0.5 text-sm text-ink-900" data-role="modal-location">
              {gpsCaptured
                ? t('emergency.sos.modal.locationCaptured', { coords })
                : t('emergency.sos.modal.locationNone')}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-600">
              {t('emergency.sos.modal.summaryRecipients')}
            </dt>
            <dd className="mt-1 text-sm text-ink-900">
              {recipients.length > 0 ? (
                <ul className="space-y-1" data-role="modal-recipients">
                  {recipients.map((recipient, index) => (
                    <li
                      key={`${recipient.role}-${recipient.email_masked}-${index}`}
                      className="flex flex-wrap items-center gap-1.5"
                    >
                      <span className="rounded-full border border-ink-950/10 bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-ink-700">
                        {translated(
                          t,
                          `emergency.sos.roles.${recipient.role}`,
                          recipient.role,
                        )}
                      </span>
                      <span className="text-xs font-medium text-ink-900">{recipient.name}</span>
                      <span className="text-xs text-ink-600">{recipient.email_masked}</span>
                    </li>
                  ))}
                </ul>
              ) : statusLoaded ? (
                <span className="text-xs text-ink-700">
                  {t('emergency.sos.modal.noRecipients')}
                </span>
              ) : (
                <span className="text-xs text-ink-700">{t('emergency.sos.modal.emailNote')}</span>
              )}
              {statusLoaded ? (
                <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
                  {t('emergency.sos.modal.emailNote')}
                </p>
              ) : null}
            </dd>
          </div>
        </dl>

        {statusLoaded && emailConfigured === false ? (
          <p
            data-role="modal-email-unconfigured"
            className="mt-3 rounded-xl border border-amber-600/30 bg-amber-600/[0.08] p-3 text-xs leading-relaxed text-amber-900"
          >
            {t('emergency.sos.modal.emailUnconfigured')}
          </p>
        ) : null}

        {cooldownRemaining > 0 ? (
          <p
            role="status"
            data-role="modal-cooldown"
            className="mt-3 rounded-xl border border-rose-600/25 bg-rose-600/[0.07] p-3 text-xs font-medium leading-relaxed text-rose-900"
          >
            {t('emergency.sos.modal.cooldown', { seconds: cooldownRemaining })}
          </p>
        ) : null}

        {error ? (
          <p
            role="alert"
            data-role="modal-error"
            className="mt-3 rounded-xl border border-rose-600/30 bg-rose-600/[0.08] p-3 text-xs leading-relaxed text-rose-900"
          >
            {error}
          </p>
        ) : null}

        <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={sending}
            data-action="cancel-sos"
            className="btn btn-secondary min-h-[48px] px-5 text-sm"
          >
            {t('emergency.sos.modal.cancel')}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={sending || cooldownRemaining > 0}
            data-action="confirm-sos"
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-rose-700 px-5 py-2.5 text-sm font-bold tracking-[-0.005em] text-white shadow-[0_16px_32px_-16px_rgba(190,18,60,0.7)] transition duration-200 hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-60"
          >
            {sending ? (
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <Siren size={16} aria-hidden="true" />
            )}
            {sending ? t('emergency.sos.modal.confirming') : t('emergency.sos.modal.confirm')}
          </button>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------------- */
/* Delivery feedback card (used for the latest check-in and recent history)  */
/* ------------------------------------------------------------------------- */
function DeliveryDetails({ event, delivery, t, language }) {
  const isSos = event.event_type === 'sos'
  const statusKey = cleanDeliveryStatus(delivery?.status || event.email_status)
  const sent = Number(delivery?.recipients_sent ?? event.recipients_sent ?? 0)
  const total = Number(delivery?.recipients_total ?? event.recipients_total ?? 0)
  const failed = Number(delivery?.recipients_failed ?? event.recipients_failed ?? 0)
  const recipients = Array.isArray(delivery?.recipients)
    ? delivery.recipients
    : Array.isArray(event.recipients)
      ? event.recipients
      : []
  const selfOnly =
    recipients.length === 1 && recipients[0]?.role === 'self' && total === 1
  const hasCoords = event.lat !== null && event.lat !== undefined && event.lng !== null && event.lng !== undefined
  const coords = hasCoords ? formatCoords(event.lat, event.lng) : ''

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={`icon-tile h-10 w-10 rounded-xl ${
              isSos
                ? 'border-rose-600/25 bg-rose-600/10 text-rose-700'
                : 'border-emerald-600/25 bg-emerald-600/10 text-emerald-700'
            }`}
          >
            {isSos ? (
              <Siren size={18} aria-hidden="true" />
            ) : (
              <ShieldCheck size={18} aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0">
            <p
              data-role="event-type"
              className={`font-display text-base font-bold leading-snug ${
                isSos ? 'text-rose-800' : 'text-emerald-800'
              }`}
            >
              {isSos
                ? t('emergency.sos.delivery.eventSos')
                : t('emergency.sos.delivery.eventSafe')}
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-ink-600">
              <Clock3 size={12} aria-hidden="true" />
              {t('emergency.sos.delivery.savedAt', {
                time: formatDateTime(event.created_at, language),
                relative: formatRelative(event.created_at, t),
              })}
            </p>
          </div>
        </div>
        <span
          data-role="delivery-badge"
          className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${DELIVERY_TONES[statusKey]}`}
        >
          {t(`emergency.sos.delivery.statuses.${statusKey}`, {
            sent,
            total,
            failed,
          })}
        </span>
      </div>

      <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-ink-700">
        <MapPin size={13} className="mt-0.5 shrink-0 text-ink-600" aria-hidden="true" />
        <span>
          {hasCoords
            ? t('emergency.sos.delivery.locationCaptured', { coords })
            : t('emergency.sos.delivery.locationUnavailable')}
        </span>
      </p>

      <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-ink-700">
        <Mail size={13} className="mt-0.5 shrink-0 text-ink-600" aria-hidden="true" />
        <span className="min-w-0 break-words">
          <span className="font-semibold text-ink-800">
            {t('emergency.sos.delivery.messageLabel')}:
          </span>{' '}
          {event.message || t('emergency.sos.delivery.noMessage')}
        </span>
      </p>

      <div className="mt-3 rounded-xl border border-ink-950/[0.08] bg-white/70 p-3">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-700">
          <CheckCircle2 size={13} className="shrink-0 text-brand-700" aria-hidden="true" />
          {t('emergency.sos.delivery.saved')}
        </p>
        <p
          data-role="delivery-summary"
          className="mt-1.5 text-xs font-medium leading-relaxed text-ink-900"
        >
          {t(`emergency.sos.delivery.statuses.${statusKey}`, { sent, total, failed })}
        </p>
        <p className="mt-1 text-[11px] leading-relaxed text-ink-600">
          {t(`emergency.sos.delivery.hints.${statusKey}`)}
        </p>

        <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.16em] text-ink-600">
          {t('emergency.sos.delivery.recipients')}
        </p>
        {recipients.length > 0 ? (
          <ul className="mt-1.5 space-y-1.5" data-role="delivery-recipients">
            {recipients.map((recipient, index) => (
              <li
                key={`${recipient.role}-${recipient.email_masked}-${index}`}
                className="flex flex-wrap items-center gap-1.5 text-xs"
              >
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    recipient.role === 'circle'
                      ? 'border-brand-600/25 bg-brand-600/10 text-brand-800'
                      : 'border-ink-950/10 bg-white/80 text-ink-700'
                  }`}
                >
                  {recipient.role === 'circle' ? (
                    <Users size={11} aria-hidden="true" />
                  ) : (
                    <UserRound size={11} aria-hidden="true" />
                  )}
                  {translated(t, `emergency.sos.roles.${recipient.role}`, recipient.role)}
                </span>
                <span className="font-medium text-ink-900">{recipient.name}</span>
                <span className="text-ink-600">{recipient.email_masked}</span>
                {recipient.failed ? (
                  <span className="text-[10px] font-semibold text-rose-700">
                    {t('emergency.sos.delivery.failedTag')}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1.5 text-xs text-ink-600">{t('emergency.sos.delivery.noRecipients')}</p>
        )}

        {selfOnly ? (
          <p className="mt-2.5 text-[11px] leading-relaxed text-ink-600" data-role="self-only-note">
            {t('emergency.sos.delivery.selfOnly')}{' '}
            <Link to="/family" className="link-accent inline-flex min-h-[44px] items-center gap-1">
              {t('emergency.sos.delivery.familyLink')}
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </p>
        ) : null}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------------- */
/* Page                                                                      */
/* ------------------------------------------------------------------------- */
export default function EmergencyPage() {
  const { t, language } = useLanguage()
  const { activeLocation, gpsState, requestGps } = useLocation()

  const lat = Number(activeLocation?.lat)
  const lng = Number(activeLocation?.lng)
  const hasRef = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
  const locationLabel = locationDisplayLabel(activeLocation, t)

  const breadcrumbLabel = t('emergency.breadcrumbLabel')

  // ------------------------------------------------------------------ SOS state
  const [sosStatus, setSosStatus] = useState(null)
  const [sosLoading, setSosLoading] = useState(true)
  const [sosError, setSosError] = useState(false)
  const [message, setMessage] = useState('')
  const [gps, setGps] = useState({ status: 'idle' })
  const [sendingSos, setSendingSos] = useState(false)
  const [sendingSafe, setSendingSafe] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [modalError, setModalError] = useState('')
  const [actionAlert, setActionAlert] = useState(null)
  const [feedback, setFeedback] = useState(null)
  const [deadlines, setDeadlines] = useState({ sos: null, safe: null })
  const [now, setNow] = useState(() => Date.now())
  const statusSeq = useRef(0)

  const loadStatus = useCallback(async () => {
    const seq = ++statusSeq.current
    setSosLoading(true)
    setSosError(false)
    try {
      const { data } = await api.get('/sos/status')
      if (seq !== statusSeq.current) return
      setSosStatus(data)
      const stamp = Date.now()
      setNow(stamp)
      setDeadlines({
        sos:
          Number(data?.sos_cooldown_remaining_seconds) > 0
            ? stamp + Number(data.sos_cooldown_remaining_seconds) * 1000
            : null,
        safe:
          Number(data?.safe_cooldown_remaining_seconds) > 0
            ? stamp + Number(data.safe_cooldown_remaining_seconds) * 1000
            : null,
      })
    } catch {
      if (seq !== statusSeq.current) return
      setSosError(true)
    } finally {
      if (seq === statusSeq.current) setSosLoading(false)
    }
  }, [])

  useEffect(() => {
    loadStatus()
    return () => {
      statusSeq.current += 1
    }
  }, [loadStatus])

  const sosRemaining = deadlines.sos
    ? Math.max(0, Math.ceil((deadlines.sos - now) / 1000))
    : 0
  const safeRemaining = deadlines.safe
    ? Math.max(0, Math.ceil((deadlines.safe - now) / 1000))
    : 0

  useEffect(() => {
    if (sosRemaining <= 0 && safeRemaining <= 0 && !deadlines.sos && !deadlines.safe) {
      return undefined
    }
    const timer = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(timer)
  }, [deadlines.sos, deadlines.safe, sosRemaining, safeRemaining])

  const setCooldown = useCallback((kind, seconds) => {
    const value = Math.max(0, Number(seconds) || 0)
    const stamp = Date.now()
    setNow(stamp)
    setDeadlines((previous) => ({
      ...previous,
      [kind]: value > 0 ? stamp + value * 1000 : null,
    }))
  }, [])

  const captureGps = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGps({ status: 'unavailable' })
      return
    }
    setGps({ status: 'requesting' })
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextLat = Number(position.coords.latitude.toFixed(5))
        const nextLng = Number(position.coords.longitude.toFixed(5))
        if (
          !Number.isFinite(nextLat) ||
          !Number.isFinite(nextLng) ||
          Math.abs(nextLat) > 90 ||
          Math.abs(nextLng) > 180
        ) {
          setGps({ status: 'unavailable' })
          return
        }
        const accuracy = Number.isFinite(position.coords.accuracy)
          ? Math.round(position.coords.accuracy)
          : null
        setGps({ status: 'captured', lat: nextLat, lng: nextLng, accuracy })
      },
      (error) => {
        let status = 'unavailable'
        if (error && error.code === 1) status = 'denied'
        else if (error && error.code === 3) status = 'timeout'
        setGps({ status })
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    )
  }, [])

  const buildPayload = useCallback(() => {
    const trimmed = message.trim()
    const payload = {}
    if (trimmed) payload.message = trimmed.slice(0, MAX_MESSAGE)
    if (gps.status === 'captured') {
      payload.lat = gps.lat
      payload.lng = gps.lng
    }
    return payload
  }, [gps, message])

  const applyResult = useCallback((eventType, data) => {
    setFeedback({ event: data.event, email: data.email })
    setSosStatus((previous) => {
      if (!previous) return previous
      return mergeResultIntoStatus(previous, eventType, data)
    })
    setCooldown(eventType, data.cooldown_remaining_seconds)
    setMessage('')
    setGps({ status: 'idle' })
    setActionAlert(null)
    setModalError('')
  }, [setCooldown])

  const openModal = useCallback(() => {
    setModalError('')
    setModalOpen(true)
  }, [])

  const closeModal = useCallback(() => {
    if (sendingSos) return
    setModalOpen(false)
    setModalError('')
  }, [sendingSos])

  const confirmSos = useCallback(async () => {
    if (sendingSos || sosRemaining > 0) return
    setSendingSos(true)
    setModalError('')
    try {
      const { data } = await api.post('/sos/trigger', buildPayload())
      applyResult('sos', data)
      setModalOpen(false)
      if (!sosStatus) loadStatus()
    } catch (error) {
      const status = error?.response?.status
      const detail = error?.response?.data?.detail
      if (status === 429 && detail && typeof detail === 'object') {
        const seconds = Math.max(1, Number(detail.retry_after_seconds) || 1)
        setCooldown('sos', seconds)
        setModalOpen(false)
        setActionAlert({
          message: t('emergency.sos.errors.sosCooldown', { seconds }),
          call: true,
        })
      } else {
        setModalError(t('emergency.sos.modal.errorGeneric'))
        setActionAlert({
          message: t('emergency.sos.errors.generic'),
          call: true,
        })
      }
    } finally {
      setSendingSos(false)
    }
  }, [applyResult, buildPayload, loadStatus, setCooldown, sosRemaining, sosStatus, sendingSos, t])

  const sendSafe = useCallback(async () => {
    if (sendingSafe || sendingSos || safeRemaining > 0) return
    setSendingSafe(true)
    setActionAlert(null)
    try {
      const { data } = await api.post('/sos/safe', buildPayload())
      applyResult('safe', data)
      if (!sosStatus) loadStatus()
    } catch (error) {
      const status = error?.response?.status
      const detail = error?.response?.data?.detail
      if (status === 429 && detail && typeof detail === 'object') {
        const seconds = Math.max(1, Number(detail.retry_after_seconds) || 1)
        setCooldown('safe', seconds)
        setActionAlert({
          message: t('emergency.sos.errors.safeCooldown', { seconds }),
          call: false,
        })
      } else {
        setActionAlert({ message: t('emergency.sos.errors.generic'), call: true })
      }
    } finally {
      setSendingSafe(false)
    }
  }, [applyResult, buildPayload, loadStatus, safeRemaining, sendingSafe, sendingSos, setCooldown, sosStatus, t])

  const safetyStatus = SAFETY_STATUSES.includes(sosStatus?.safety_status?.status)
    ? sosStatus.safety_status.status
    : 'unknown'
  const statusTone = SAFETY_TONES[safetyStatus] || SAFETY_TONES.unknown
  const statusText =
    safetyStatus === 'unknown'
      ? t('emergency.sos.statusUnknown')
      : t(`circlePage.status.${safetyStatus}`)
  const recipients = Array.isArray(sosStatus?.recipients) ? sosStatus.recipients : []

  const latest = useMemo(() => {
    if (feedback?.event) {
      return { event: feedback.event, delivery: feedback.email || deliveryFromEvent(feedback.event) }
    }
    const latestEvent = sosStatus?.recent_events?.[0]
    if (latestEvent) {
      return { event: latestEvent, delivery: deliveryFromEvent(latestEvent) }
    }
    return null
  }, [feedback, sosStatus])

  const latestStatusKey = latest ? cleanDeliveryStatus(latest.delivery?.status) : 'none'

  // ------------------------------------------------------- directory state
  const [directory, setDirectory] = useState(null)
  const [dirLoading, setDirLoading] = useState(true)
  const [dirError, setDirError] = useState(false)
  const [district, setDistrict] = useState('')
  const dirSeq = useRef(0)

  const loadDirectory = useCallback(async () => {
    const seq = ++dirSeq.current
    setDirLoading(true)
    setDirError(false)
    try {
      const params = {}
      if (district) params.district = district
      if (hasRef) {
        params.lat = lat
        params.lng = lng
      }
      const { data } = await api.get('/safety-directory', { params })
      if (seq !== dirSeq.current) return
      setDirectory(data)
    } catch {
      if (seq !== dirSeq.current) return
      setDirectory(null)
      setDirError(true)
    } finally {
      if (seq === dirSeq.current) setDirLoading(false)
    }
  }, [district, hasRef, lat, lng])

  useEffect(() => {
    loadDirectory()
    return () => {
      dirSeq.current += 1
    }
  }, [loadDirectory])

  const districts = Array.isArray(directory?.districts) ? directory.districts : []
  const camps = Array.isArray(directory?.camps) ? directory.camps : []
  const helplines = Array.isArray(directory?.helplines) ? directory.helplines : []
  const gpsRequesting = gpsState?.status === 'requesting'
  const gpsProblem =
    gpsState?.status === 'denied' ||
    gpsState?.status === 'timeout' ||
    gpsState?.status === 'unavailable'

  const gpsStatusText = (() => {
    if (gps.status === 'requesting') return t('emergency.sos.gps.requesting')
    if (gps.status === 'captured') {
      const coords = formatCoords(gps.lat, gps.lng)
      return gps.accuracy !== null && gps.accuracy !== undefined
        ? t('emergency.sos.gps.captured', { coords, accuracy: gps.accuracy })
        : t('emergency.sos.gps.capturedNoAccuracy', { coords })
    }
    if (gps.status === 'denied') return t('emergency.sos.gps.denied')
    if (gps.status === 'timeout') return t('emergency.sos.gps.timeout')
    if (gps.status === 'unavailable') return t('emergency.sos.gps.unavailable')
    return t('emergency.sos.gps.ready')
  })()

  const sosCooldownActive = sosRemaining > 0
  const safeCooldownActive = safeRemaining > 0

  return (
    <div className="section-shell py-6 sm:py-8 lg:py-9">
      {/* Breadcrumb */}
      <nav
        aria-label={breadcrumbLabel}
        className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-ink-600"
      >
        <Link
          to="/dashboard"
          className="inline-flex min-h-[44px] items-center rounded px-1 font-medium text-ink-600 transition hover:text-brand-700"
        >
          {t('common.dashboard')}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-semibold text-ink-700">{t('emergency.title')}</span>
      </nav>

      {/* Page header */}
      <div className="flex flex-col gap-3">
        <div className="max-w-3xl">
          <span className="eyebrow">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-600" aria-hidden="true" />
            {t('emergency.eyebrow')}
          </span>
          <h1 className="mt-3 font-display text-2xl font-bold leading-tight tracking-tight text-ink-950 sm:text-3xl lg:text-4xl">
            {t('emergency.title')}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-700/90 sm:text-base">
            {t('emergency.subtitle')}
          </p>
        </div>
      </div>

      {/* ------------------------------------------------------- Quick dial */}
      <section
        id="quick-dial"
        aria-labelledby="quick-dial-title"
        data-role="quick-dial"
        className="mt-6 rounded-2xl border border-rose-600/25 bg-rose-600/[0.05] p-3.5 sm:p-5"
      >
        <div className="flex items-start gap-3">
          <span className="icon-tile border-rose-600/25 bg-rose-600/10 text-rose-700">
            <PhoneCall size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2
              id="quick-dial-title"
              className="font-display text-lg font-bold tracking-tight text-ink-950 sm:text-xl"
            >
              {t('emergency.quickDial.title')}
            </h2>
            <p className="mt-0.5 max-w-3xl text-xs leading-relaxed text-ink-700/90 sm:text-sm">
              {t('emergency.quickDial.subtitle')}
            </p>
          </div>
        </div>

        <ul className="mt-3.5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {QUICK_DIAL.map((item) => {
            const shortName = t(`emergency.quickDial.items.${item.key}`)
            return (
              <li key={item.key} className="min-w-0">
                <a
                  href={`tel:${item.dial}`}
                  data-call={item.dial}
                  data-quick-dial={item.key}
                  aria-label={t('emergency.quickDial.callAria', { name: shortName, number: item.dial })}
                  className="glass-card card-interactive flex min-h-[64px] w-full items-center gap-3 border-rose-600/20 bg-white/80 p-3 text-left hover:border-rose-600/40"
                >
                  <span className="icon-tile h-10 w-10 rounded-xl border-rose-600/25 bg-rose-600/10 text-rose-700">
                    <Phone size={18} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[11px] font-semibold text-ink-700">
                      {shortName}
                    </span>
                    <span className="font-display text-2xl font-extrabold leading-tight tracking-tight text-rose-800">
                      {item.dial}
                    </span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-600/25 bg-white/80 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-rose-800">
                    {t('emergency.quickDial.callLabel')}
                  </span>
                </a>
              </li>
            )
          })}
        </ul>
        <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-600">
          <Info size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{t('emergency.quickDial.note')}</span>
        </p>
      </section>

      {/* ------------------------------------------------------- SOS section */}
      <section id="sos" aria-labelledby="sos-title" className="mt-10 scroll-mt-24">
        <div className="flex items-start gap-3">
          <span className="icon-tile border-rose-600/25 bg-rose-600/10 text-rose-700">
            <Siren size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <span className="eyebrow">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-600" aria-hidden="true" />
              {t('emergency.sos.eyebrow')}
            </span>
            <h2
              id="sos-title"
              className="mt-2 font-display text-xl font-bold tracking-tight text-ink-950 sm:text-2xl"
            >
              {t('emergency.sos.title')}
            </h2>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-ink-600">
              {t('emergency.sos.subtitle')}
            </p>
          </div>
        </div>

        <div
          role="note"
          className="mt-4 flex items-start gap-3 rounded-2xl border border-rose-600/25 bg-rose-600/[0.05] p-3.5 text-xs leading-relaxed text-rose-950/90 sm:p-4"
        >
          <TriangleAlert size={17} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-display text-[13px] font-bold text-rose-900">
              {t('emergency.sos.noteTitle')}
            </p>
            <p className="mt-0.5 text-rose-900/80">{t('emergency.sos.note')}</p>
          </div>
        </div>

        {sosLoading && !sosStatus ? (
          <div
            className="glass-panel mt-4 flex items-center gap-2 p-5 text-sm text-ink-600"
            aria-busy="true"
            aria-live="polite"
          >
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            {t('emergency.sos.loading')}
          </div>
        ) : (
          <>
            {sosError && !sosStatus ? (
              <div
                role="alert"
                data-role="sos-load-error"
                className="mt-4 flex flex-col gap-3 rounded-2xl border border-amber-600/30 bg-amber-600/[0.08] p-4 text-xs leading-relaxed text-amber-950 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-2.5">
                  <TriangleAlert size={16} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
                  <div>
                    <p className="font-display text-sm font-bold">{t('emergency.sos.loadErrorTitle')}</p>
                    <p className="mt-0.5 text-amber-900/85">{t('emergency.sos.loadErrorText')}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={loadStatus}
                  className="btn btn-secondary min-h-[44px] shrink-0 px-4 py-2 text-xs"
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  {t('emergency.sos.retry')}
                </button>
              </div>
            ) : null}

            <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] lg:items-start">
              {/* Send card */}
              <div className="glass-panel min-w-0 p-4 sm:p-6">
                {/* Own safety status */}
                <div className="rounded-2xl border border-ink-950/[0.08] bg-white/70 p-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-600">
                        {t('emergency.sos.statusLabel')}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span
                          data-role="sos-safety-status"
                          data-status={safetyStatus}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${statusTone.badge}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${statusTone.dot}`} aria-hidden="true" />
                          {statusText}
                        </span>
                        {sosStatus?.safety_status?.updated_at ? (
                          <span
                            data-role="sos-status-updated"
                            className="text-[11px] text-ink-600"
                          >
                            {t('emergency.sos.statusUpdated', {
                              time: formatDateTime(sosStatus.safety_status.updated_at, language),
                              relative: formatRelative(sosStatus.safety_status.updated_at, t),
                            })}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <Link
                      to="/family"
                      className="link-accent inline-flex min-h-[44px] shrink-0 items-center gap-1 text-xs"
                    >
                      {t('emergency.sos.statusLink')}
                      <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
                    {t('emergency.sos.statusNote')}
                  </p>
                </div>

                {sosStatus && sosStatus.email_configured === false ? (
                  <p
                    data-role="email-unconfigured"
                    className="mt-3 flex items-start gap-2 rounded-xl border border-amber-600/30 bg-amber-600/[0.08] p-3 text-xs leading-relaxed text-amber-950"
                  >
                    <TriangleAlert size={14} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
                    {t('emergency.sos.emailUnconfigured')}
                  </p>
                ) : null}

                {/* GPS capture */}
                <div className="mt-4 rounded-2xl border border-ink-950/[0.08] bg-white/60 p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-900">
                    <LocateFixed size={14} className="shrink-0 text-brand-700" aria-hidden="true" />
                    {t('emergency.sos.gps.title')}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={captureGps}
                      disabled={gps.status === 'requesting'}
                      data-action="capture-gps"
                      className="btn btn-secondary min-h-[48px] px-4 py-2 text-xs"
                    >
                      {gps.status === 'requesting' ? (
                        <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <LocateFixed size={14} aria-hidden="true" />
                      )}
                      {gps.status === 'requesting'
                        ? t('emergency.sos.gps.requesting')
                        : gps.status === 'captured'
                          ? t('emergency.sos.gps.refresh')
                          : t('emergency.sos.gps.capture')}
                    </button>
                    {gps.status === 'captured' ? (
                      <button
                        type="button"
                        onClick={() => setGps({ status: 'idle' })}
                        data-action="clear-gps"
                        className="btn btn-ghost min-h-[44px] px-3 py-2 text-xs"
                      >
                        {t('emergency.sos.gps.clear')}
                      </button>
                    ) : null}
                  </div>
                  <p
                    data-role="sos-gps-status"
                    data-gps-status={gps.status}
                    aria-live="polite"
                    className={`mt-2 flex items-start gap-1.5 text-xs leading-relaxed ${
                      gps.status === 'captured'
                        ? 'font-medium text-emerald-800'
                        : gps.status === 'denied' || gps.status === 'timeout' || gps.status === 'unavailable'
                          ? 'text-amber-900'
                          : 'text-ink-600'
                    }`}
                  >
                    {gps.status === 'captured' ? (
                      <CheckCircle2 size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <MapPin size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{gpsStatusText}</span>
                  </p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
                    {gps.status === 'captured'
                      ? t('emergency.sos.gps.capturedHint')
                      : t('emergency.sos.gps.privacy')}
                  </p>
                </div>

                {/* Message */}
                <div className="mt-4">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="sos-message" className="text-xs font-semibold text-ink-900">
                      {t('emergency.sos.message.label')}
                    </label>
                    <span className="text-[10px] text-ink-600" aria-hidden="true">
                      {t('emergency.sos.message.counter', { count: message.length, max: MAX_MESSAGE })}
                    </span>
                  </div>
                  <textarea
                    id="sos-message"
                    rows={3}
                    value={message}
                    maxLength={MAX_MESSAGE}
                    onChange={(event) => setMessage(event.target.value)}
                    placeholder={t('emergency.sos.message.placeholder')}
                    className="input-field mt-1.5 resize-y text-sm"
                  />
                  <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-600">
                    <Info size={13} className="mt-0.5 shrink-0 text-brand-700" aria-hidden="true" />
                    <span>{t('emergency.sos.message.hint')}</span>
                  </p>
                </div>

                {/* Actions */}
                <div className="mt-4 space-y-2.5">
                  <button
                    type="button"
                    onClick={openModal}
                    disabled={sendingSos || sendingSafe}
                    data-action="open-sos-modal"
                    className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-full bg-rose-700 px-6 py-3 text-base font-bold tracking-[-0.005em] text-white shadow-[0_18px_36px_-18px_rgba(190,18,60,0.75)] transition duration-200 hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Siren size={19} aria-hidden="true" />
                    {sendingSos ? t('emergency.sos.sosButtonSending') : t('emergency.sos.sosButton')}
                  </button>

                  <button
                    type="button"
                    onClick={sendSafe}
                    disabled={sendingSafe || sendingSos || safeCooldownActive}
                    data-action="send-safe"
                    className="btn btn-primary min-h-[52px] w-full px-5 py-2.5 text-base"
                  >
                    {sendingSafe ? (
                      <Loader2 size={17} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <ShieldCheck size={18} aria-hidden="true" />
                    )}
                    {sendingSafe
                      ? t('emergency.sos.safeButtonSending')
                      : safeCooldownActive
                        ? t('emergency.sos.safeButtonCooldown', { seconds: safeRemaining })
                        : t('emergency.sos.safeButton')}
                  </button>
                  <p className="text-center text-[11px] leading-relaxed text-ink-600">
                    {t('emergency.sos.safeHint')}
                  </p>
                </div>

                {sosCooldownActive ? (
                  <div
                    data-role="sos-cooldown"
                    className="mt-3 rounded-xl border border-rose-600/25 bg-rose-600/[0.06] p-3 text-xs leading-relaxed text-rose-900"
                  >
                    <p className="flex items-start gap-1.5">
                      <TriangleAlert size={14} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
                      <span>{t('emergency.sos.sosCooldown', { seconds: sosRemaining })}</span>
                    </p>
                    <a
                      href="tel:112"
                      data-call="112"
                      data-role="sos-cooldown-call"
                      className="btn btn-secondary mt-2.5 min-h-[44px] w-full px-4 py-2 text-xs text-rose-800 sm:w-auto"
                    >
                      <Phone size={14} aria-hidden="true" />
                      {t('emergency.sos.callNow')}
                    </a>
                    <p className="mt-1.5 text-[11px] text-ink-600">
                      {t('emergency.sos.callNowHint')}
                    </p>
                  </div>
                ) : null}

                {safeCooldownActive && !sendingSafe ? (
                  <p
                    data-role="safe-cooldown"
                    className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-600"
                  >
                    <Info size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                    <span>{t('emergency.sos.safeCooldown', { seconds: safeRemaining })}</span>
                  </p>
                ) : null}
              </div>

              {/* Feedback + history column */}
              <aside className="min-w-0 space-y-4">
                <section
                  aria-labelledby="sos-result-title"
                  className="glass-panel min-w-0 p-4 sm:p-5"
                >
                  <h3
                    id="sos-result-title"
                    className="flex items-center gap-2 font-display text-base font-bold text-ink-950 sm:text-lg"
                  >
                    <CheckCircle2 size={18} className="shrink-0 text-brand-700" aria-hidden="true" />
                    {t('emergency.sos.delivery.title')}
                  </h3>

                  {actionAlert ? (
                    <div
                      role="alert"
                      data-role="sos-action-alert"
                      className="mt-3 rounded-xl border border-rose-600/25 bg-rose-600/[0.06] p-3 text-xs leading-relaxed text-rose-900"
                    >
                      <p className="flex items-start gap-1.5">
                        <TriangleAlert size={14} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
                        <span>{actionAlert.message}</span>
                      </p>
                      {actionAlert.call ? (
                        <a
                          href="tel:112"
                          data-call="112"
                          className="btn btn-secondary mt-2 min-h-[44px] w-full px-4 py-2 text-xs text-rose-800 sm:w-auto"
                        >
                          <Phone size={14} aria-hidden="true" />
                          {t('emergency.sos.callNow')}
                        </a>
                      ) : null}
                    </div>
                  ) : null}

                  <div
                    data-role="sos-result"
                    data-delivery-status={latestStatusKey}
                    data-event-type={latest ? latest.event.event_type : 'none'}
                    aria-live="polite"
                    className="mt-3"
                  >
                    {latest ? (
                      <DeliveryDetails
                        event={latest.event}
                        delivery={latest.delivery}
                        t={t}
                        language={language}
                      />
                    ) : (
                      <p className="flex items-start gap-2 rounded-xl border border-ink-950/[0.08] bg-white/60 p-3 text-xs leading-relaxed text-ink-600">
                        <Mail size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                        <span>{t('emergency.sos.delivery.empty')}</span>
                      </p>
                    )}
                  </div>
                </section>

                <section
                  aria-labelledby="sos-history-title"
                  className="glass-panel min-w-0 p-4 sm:p-5"
                >
                  <h3
                    id="sos-history-title"
                    className="flex items-center gap-2 font-display text-base font-bold text-ink-950 sm:text-lg"
                  >
                    <Clock3 size={18} className="shrink-0 text-brand-700" aria-hidden="true" />
                    {t('emergency.sos.history.title')}
                  </h3>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-ink-600">
                    {t('emergency.sos.history.subtitle')}
                  </p>

                  {Array.isArray(sosStatus?.recent_events) && sosStatus.recent_events.length > 0 ? (
                    <ol className="mt-3 space-y-2.5" data-role="sos-history-list">
                      {sosStatus.recent_events.map((event) => {
                        const isSos = event.event_type === 'sos'
                        const delivery = deliveryFromEvent(event)
                        const statusKey = cleanDeliveryStatus(delivery.status)
                        const hasCoords =
                          event.lat !== null &&
                          event.lat !== undefined &&
                          event.lng !== null &&
                          event.lng !== undefined
                        return (
                          <li
                            key={event.id}
                            data-history-id={event.id}
                            data-event-type={event.event_type}
                            className={`rounded-xl border p-3 ${
                              isSos
                                ? 'border-rose-600/20 bg-rose-600/[0.04]'
                                : 'border-emerald-600/20 bg-emerald-600/[0.04]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <p
                                className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                                  isSos ? 'text-rose-800' : 'text-emerald-800'
                                }`}
                              >
                                {isSos ? (
                                  <Siren size={13} aria-hidden="true" />
                                ) : (
                                  <ShieldCheck size={13} aria-hidden="true" />
                                )}
                                {isSos
                                  ? t('emergency.sos.delivery.eventSos')
                                  : t('emergency.sos.delivery.eventSafe')}
                              </p>
                              <span className="text-[10px] text-ink-600">
                                {formatDateTime(event.created_at, language)}
                              </span>
                            </div>
                            <p className="mt-1.5 break-words text-xs text-ink-800">
                              {event.message || t('emergency.sos.delivery.noMessage')}
                            </p>
                            <p className="mt-1 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-600">
                              <MapPin size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
                              <span>
                                {hasCoords
                                  ? t('emergency.sos.delivery.locationCaptured', {
                                      coords: formatCoords(event.lat, event.lng),
                                    })
                                  : t('emergency.sos.delivery.locationUnavailable')}
                              </span>
                            </p>
                            <p
                              data-role="history-delivery"
                              data-delivery-status={statusKey}
                              className={`mt-1.5 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${DELIVERY_TONES[statusKey]}`}
                            >
                              <Mail size={11} aria-hidden="true" />
                              {t(`emergency.sos.delivery.statuses.${statusKey}`, {
                                sent: delivery.recipients_sent,
                                total: delivery.recipients_total,
                                failed: delivery.recipients_failed,
                              })}
                            </p>
                          </li>
                        )
                      })}
                    </ol>
                  ) : (
                    <p
                      data-role="sos-history-empty"
                      className="mt-3 rounded-xl border border-ink-950/[0.08] bg-white/60 p-3 text-xs leading-relaxed text-ink-600"
                    >
                      {t('emergency.sos.history.empty')}
                    </p>
                  )}
                </section>
              </aside>
            </div>
          </>
        )}
      </section>

      {/* ------------------------------------------- Relief camps / shelters */}
      <section id="relief-camps" aria-labelledby="camps-title" className="mt-12 scroll-mt-24">
        <div className="flex items-start gap-3">
          <span className="icon-tile border-brand-600/25 bg-brand-600/10 text-brand-700">
            <Tent size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <span className="eyebrow">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-700" aria-hidden="true" />
              {t('emergency.camps.eyebrow')}
            </span>
            <h2
              id="camps-title"
              className="mt-2 font-display text-xl font-bold tracking-tight text-ink-950 sm:text-2xl"
            >
              {t('emergency.camps.title')}
            </h2>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-ink-600">
              {t('emergency.camps.subtitle')}
            </p>
          </div>
        </div>

        <div
          role="note"
          className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-600/30 bg-amber-600/[0.07] p-3.5 text-xs leading-relaxed text-amber-950/90 sm:p-4"
        >
          <TriangleAlert size={17} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-display text-[13px] font-bold text-amber-900">
              {t('emergency.camps.noteTitle')}
            </p>
            <p className="mt-0.5 text-amber-900/85">{t('emergency.camps.note')}</p>
          </div>
        </div>

        {dirLoading && !directory ? (
          <div
            className="glass-panel mt-4 flex items-center gap-2 p-5 text-sm text-ink-600"
            aria-busy="true"
            aria-live="polite"
          >
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            {t('emergency.camps.loading')}
          </div>
        ) : dirError ? (
          <div
            role="alert"
            data-role="camps-error"
            className="glass-panel mt-4 flex flex-col gap-3 p-5 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5">
              <TriangleAlert size={18} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
              <div>
                <p className="font-display text-base font-bold">{t('emergency.camps.errorTitle')}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-rose-800/85">
                  {t('emergency.camps.errorText')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={loadDirectory}
              className="btn btn-secondary min-h-[44px] shrink-0 px-4 py-2 text-xs"
            >
              <RefreshCw size={14} aria-hidden="true" />
              {t('emergency.camps.retry')}
            </button>
          </div>
        ) : directory ? (
          <>
            {/* Filters */}
            <div className="glass-panel mt-4 flex flex-col gap-3 p-4 sm:flex-row sm:items-end sm:justify-between sm:p-5">
              <div className="w-full sm:max-w-xs">
                <label htmlFor="district-filter" className="text-xs font-semibold text-ink-900">
                  {t('emergency.camps.districtLabel')}
                </label>
                <select
                  id="district-filter"
                  value={district}
                  onChange={(event) => setDistrict(event.target.value)}
                  className="input-field mt-1.5 min-h-[48px] text-sm"
                >
                  <option value="">
                    {t('emergency.camps.allDistricts', { count: directory.total_count })}
                  </option>
                  {districts.map((item) => (
                    <option key={item.slug} value={item.name}>
                      {t('emergency.camps.districtOption', {
                        name: item.name,
                        count: item.camp_count,
                      })}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-2 sm:items-end">
                <button
                  type="button"
                  onClick={() => requestGps()}
                  disabled={gpsRequesting}
                  data-action="directory-gps"
                  className="btn btn-secondary min-h-[44px] w-full px-4 py-2 text-xs sm:w-auto"
                >
                  {gpsRequesting ? (
                    <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <LocateFixed size={14} aria-hidden="true" />
                  )}
                  {gpsRequesting
                    ? t('emergency.camps.gpsRequesting')
                    : t('emergency.camps.useGps')}
                </button>
                <p
                  data-role="camps-sort-note"
                  className="flex items-center gap-1.5 text-[11px] text-ink-600 sm:justify-end"
                >
                  <MapPin size={12} className="shrink-0" aria-hidden="true" />
                  <span>
                    {t('emergency.camps.usingLocation', { location: locationLabel })}
                    {hasRef ? ` · ${t('emergency.camps.sortNearest', { location: locationLabel })}` : ''}
                  </span>
                </p>
                {gpsProblem ? (
                  <p className="max-w-sm text-[11px] leading-relaxed text-amber-900 sm:text-right">
                    {t(`location.gps.${gpsState.status}`)}
                  </p>
                ) : null}
              </div>
            </div>

            {/* Count */}
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
              <p
                data-role="camps-count"
                className="text-xs font-medium text-ink-700"
              >
                {t('emergency.camps.count', {
                  shown: directory.count,
                  total: directory.total_count,
                })}
              </p>
              {district ? (
                <button
                  type="button"
                  onClick={() => setDistrict('')}
                  className="link-accent inline-flex min-h-[44px] items-center gap-1 text-xs"
                >
                  {t('emergency.camps.clearDistrict')}
                </button>
              ) : null}
            </div>

            {camps.length > 0 ? (
              <ul className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {camps.map((camp) => {
                  const CampIcon = campIcon(camp.kind)
                  const kindLabel = translated(
                    t,
                    `emergency.camps.kinds.${camp.kind}`,
                    t('emergency.camps.kinds.relief_camp'),
                  )
                  const opStatus = OPERATIONAL_STATUSES.includes(camp.operational_status)
                    ? camp.operational_status
                    : 'not_verified'
                  const capacityText =
                    camp.capacity_status === 'published' && camp.capacity !== null && camp.capacity !== undefined
                      ? t('emergency.camps.capacity.published', { capacity: camp.capacity })
                      : t('emergency.camps.capacity.notPublished')
                  const distanceText =
                    camp.distance_km !== null && camp.distance_km !== undefined
                      ? formatDistance(camp.distance_km)
                      : null
                  return (
                    <li key={camp.id} className="min-w-0">
                      <article
                        data-camp-id={camp.id}
                        className="glass-card flex h-full min-w-0 flex-col p-4 transition hover:border-brand-700/35 hover:bg-white/95"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="icon-tile h-10 w-10 rounded-xl border-brand-600/25 bg-brand-600/10 text-brand-700">
                            <CampIcon size={18} aria-hidden="true" />
                          </span>
                          <span className="rounded-full border border-brand-600/25 bg-brand-600/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-brand-800">
                            {kindLabel}
                          </span>
                        </div>
                        <h3 className="mt-3 font-display text-base font-bold leading-snug text-ink-950">
                          {camp.name}
                        </h3>
                        <p className="mt-1 text-xs font-semibold text-brand-800">{camp.district}</p>
                        <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-ink-600">
                          <MapPin size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                          <span>{camp.address}</span>
                        </p>
                        {distanceText ? (
                          <p
                            data-role="camp-distance"
                            className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-ink-900"
                          >
                            <LocateFixed size={13} className="shrink-0 text-brand-700" aria-hidden="true" />
                            <span>
                              {t('emergency.camps.distance', {
                                distance: distanceText,
                                location: locationLabel,
                              })}
                            </span>
                          </p>
                        ) : null}

                        <dl className="mt-3 space-y-1.5 rounded-xl border border-ink-950/[0.08] bg-white/70 p-2.5 text-[11px]">
                          <div className="flex items-start justify-between gap-2">
                            <dt className="font-semibold text-ink-600">
                              {t('emergency.camps.fields.capacity')}
                            </dt>
                            <dd
                              data-role="camp-capacity"
                              className="text-right font-medium text-ink-900"
                            >
                              {capacityText}
                            </dd>
                          </div>
                          <div className="flex items-start justify-between gap-2">
                            <dt className="font-semibold text-ink-600">
                              {t('emergency.camps.fields.status')}
                            </dt>
                            <dd
                              data-role="camp-operational"
                              data-status={opStatus}
                              className="text-right font-medium text-amber-900"
                            >
                              {t(`emergency.camps.operational.${opStatus}`)}
                            </dd>
                          </div>
                        </dl>

                        <div className="mt-auto pt-3">
                          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-ink-600">
                            {t('emergency.camps.badge')}
                          </p>
                          <a
                            href={mapSearchUrl(camp.lat, camp.lng)}
                            target="_blank"
                            rel="noreferrer noopener"
                            aria-label={t('emergency.camps.openMapAria', { name: camp.name })}
                            className="btn btn-secondary min-h-[44px] w-full px-3 py-2 text-xs"
                          >
                            <ExternalLink size={14} aria-hidden="true" />
                            {t('emergency.camps.openMap')}
                          </a>
                        </div>
                      </article>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <div
                data-role="camps-empty"
                className="glass-panel mt-2 flex flex-col items-start gap-3 p-5 text-sm text-ink-700"
              >
                <p className="flex items-center gap-2 font-display text-base font-bold text-ink-950">
                  <Info size={18} className="shrink-0 text-brand-700" aria-hidden="true" />
                  {t('emergency.camps.emptyTitle')}
                </p>
                <p className="text-xs leading-relaxed text-ink-600">
                  {t('emergency.camps.emptyText')}
                </p>
                <button
                  type="button"
                  onClick={() => setDistrict('')}
                  className="btn btn-secondary min-h-[44px] px-4 py-2 text-xs"
                >
                  {t('emergency.camps.clearDistrict')}
                </button>
              </div>
            )}
          </>
        ) : null}
      </section>

      {/* ------------------------------------------------------- Helplines */}
      <section id="helplines" aria-labelledby="helplines-title" className="mt-12 scroll-mt-24">
        <div className="flex items-start gap-3">
          <span className="icon-tile border-rose-600/25 bg-rose-600/10 text-rose-700">
            <PhoneCall size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <span className="eyebrow">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-600" aria-hidden="true" />
              {t('emergency.helplines.eyebrow')}
            </span>
            <h2
              id="helplines-title"
              className="mt-2 font-display text-xl font-bold tracking-tight text-ink-950 sm:text-2xl"
            >
              {t('emergency.helplines.title')}
            </h2>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-ink-600">
              {t('emergency.helplines.subtitle')}
            </p>
          </div>
        </div>

        <div
          role="note"
          className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-600/30 bg-amber-600/[0.07] p-3.5 text-xs leading-relaxed text-amber-950/90 sm:p-4"
        >
          <TriangleAlert size={17} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-display text-[13px] font-bold text-amber-900">
              {t('emergency.helplines.noteTitle')}
            </p>
            <p className="mt-0.5 text-amber-900/85">{t('emergency.helplines.note')}</p>
          </div>
        </div>

        {dirLoading && !directory && !dirError ? (
          <div
            className="glass-panel mt-4 flex items-center gap-2 p-5 text-sm text-ink-600"
            aria-busy="true"
          >
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            {t('emergency.camps.loading')}
          </div>
        ) : helplines.length > 0 ? (
          <>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {helplines.map((item) => {
                const Icon = helplineIcon(item.category)
                const name = translated(
                  t,
                  `emergency.helplines.items.${item.id}.name`,
                  item.name,
                )
                const description = translated(
                  t,
                  `emergency.helplines.items.${item.id}.description`,
                  item.description,
                )
                const verified = Boolean(item.verified_public_number) && Boolean(item.dial)
                return (
                  <li key={item.id} className="min-w-0">
                    <article
                      data-helpline-id={item.id}
                      data-callable={item.dial ? 'true' : 'false'}
                      className={`glass-card flex h-full min-w-0 flex-col p-4 ${
                        verified ? 'border-rose-600/20' : 'border-amber-600/25'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`icon-tile h-10 w-10 rounded-xl ${
                            verified
                              ? 'border-rose-600/25 bg-rose-600/10 text-rose-700'
                              : 'border-amber-600/25 bg-amber-600/10 text-amber-800'
                          }`}
                        >
                          <Icon size={18} aria-hidden="true" />
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                            verified
                              ? 'border-rose-600/25 bg-rose-600/10 text-rose-800'
                              : 'border-amber-600/30 bg-amber-600/10 text-amber-900'
                          }`}
                        >
                          {verified
                            ? t('emergency.helplines.verifiedBadge')
                            : t('emergency.helplines.unverifiedBadge')}
                        </span>
                      </div>

                      <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.16em] text-ink-600">
                        {translated(
                          t,
                          `emergency.helplines.categories.${item.category}`,
                          item.category,
                        )}
                      </p>
                      <p
                        data-role="helpline-number"
                        className={`mt-0.5 font-display font-extrabold tracking-tight ${
                          item.number ? 'text-2xl text-ink-950' : 'text-base text-amber-900'
                        }`}
                      >
                        {item.number || t('emergency.helplines.unverifiedBadge')}
                      </p>
                      <h3 className="mt-1 font-display text-sm font-bold leading-snug text-ink-950">
                        {name}
                      </h3>
                      <p className="mt-1.5 flex-1 text-xs leading-relaxed text-ink-600">
                        {description}
                      </p>

                      <p className="mt-3 text-[11px] text-ink-600" data-role="helpline-source">
                        {t('emergency.helplines.sourceLabel', { source: item.source })}
                      </p>
                      <a
                        href={item.source_url}
                        target="_blank"
                        rel="noreferrer noopener"
                        aria-label={t('emergency.helplines.sourceAria', { name })}
                        className="link-accent mt-1 inline-flex min-h-[44px] items-center gap-1 self-start text-[11px]"
                      >
                        {t('emergency.helplines.sourceLink')}
                        <ExternalLink size={12} aria-hidden="true" />
                      </a>

                      {item.dial ? (
                        <a
                          href={`tel:${item.dial}`}
                          data-call={item.dial}
                          aria-label={t('emergency.helplines.callAria', {
                            name,
                            number: item.number,
                          })}
                          className="btn btn-secondary mt-2 min-h-[48px] w-full border-rose-600/25 bg-white/85 px-4 py-2 text-xs text-rose-800 hover:border-rose-600/45 hover:bg-white hover:text-rose-900"
                        >
                          <Phone size={14} aria-hidden="true" />
                          {t('emergency.helplines.callButton', { number: item.number })}
                        </a>
                      ) : (
                        <p className="mt-2 rounded-xl border border-amber-600/25 bg-amber-600/[0.07] p-2.5 text-[11px] leading-relaxed text-amber-900">
                          {t('emergency.helplines.unverifiedText')}
                        </p>
                      )}
                    </article>
                  </li>
                )
              })}
            </ul>
            <p className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-ink-600">
              <Info size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{t('emergency.helplines.sdrfNote')}</span>
            </p>
          </>
        ) : null}
      </section>

      {modalOpen ? (
        <SosConfirmDialog
          message={message}
          gps={gps}
          recipients={recipients}
          statusLoaded={Boolean(sosStatus) && !sosError}
          emailConfigured={sosStatus ? Boolean(sosStatus.email_configured) : null}
          cooldownRemaining={sosRemaining}
          sending={sendingSos}
          error={modalError}
          onCancel={closeModal}
          onConfirm={confirmSos}
          t={t}
        />
      ) : null}
    </div>
  )
}
