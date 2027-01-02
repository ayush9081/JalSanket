import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  HeartHandshake,
  Info,
  Loader2,
  Mail,
  MailCheck,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Siren,
  Trash2,
  TriangleAlert,
  UserPlus,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import api from '../api/client'
import PlaceAutocomplete from '../components/location/PlaceAutocomplete'
import { useLanguage } from '../context/LanguageContext'
import { extractApiError } from '../utils/apiError'
import { formatDateTime, formatRelative } from '../utils/format'
import { placeShortLabel } from '../utils/places'

const STATUSES = ['safe', 'need_help', 'evacuating', 'unknown']

const STATUS_TONES = {
  safe: {
    badge: 'border-emerald-600/35 bg-emerald-600/10 text-emerald-800',
    dot: 'bg-emerald-600',
    tile: 'border-emerald-600/25 bg-emerald-600/10 text-emerald-700',
    ring: 'border-emerald-600/45 bg-emerald-600/10',
  },
  need_help: {
    badge: 'border-rose-600/40 bg-rose-600/10 text-rose-800',
    dot: 'bg-rose-600',
    tile: 'border-rose-600/25 bg-rose-600/10 text-rose-700',
    ring: 'border-rose-600/45 bg-rose-600/10',
  },
  evacuating: {
    badge: 'border-amber-600/40 bg-amber-600/10 text-amber-800',
    dot: 'bg-amber-600',
    tile: 'border-amber-600/25 bg-amber-600/10 text-amber-700',
    ring: 'border-amber-600/45 bg-amber-600/10',
  },
  unknown: {
    badge: 'border-ink-500/30 bg-ink-400/10 text-ink-900',
    dot: 'bg-ink-400',
    tile: 'border-ink-500/25 bg-ink-400/10 text-ink-700',
    ring: 'border-ink-500/40 bg-ink-400/10',
  },
}

function fallbackTone(status) {
  return STATUS_TONES[status] || STATUS_TONES.unknown
}

/** Mirrors the backend helper: strip common separators, keep a leading +. */
function compactPhone(value) {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  return raw.replace(/[\s\-().]/g, '')
}

function isValidPhone(value) {
  return /^\+?[0-9]{7,15}$/.test(value)
}

/** Mirrors the backend's Pydantic EmailStr check closely enough for inline hints. */
function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)
}

const EMAIL_BADGE_TONES = {
  verified: 'border-emerald-600/30 bg-emerald-600/10 text-emerald-800',
  pending: 'border-amber-600/35 bg-amber-500/15 text-amber-900',
  unverified: 'border-ink-950/15 bg-[rgba(251,250,247,0.92)] text-ink-700',
}

function validateMemberForm(values) {
  const errors = {}
  const name = values.name.trim()
  const relation = values.relation.trim()
  const area = values.area.trim()
  const note = values.contactNote.trim()
  if (!name) errors.name = 'required'
  else if (name.length < 2) errors.name = 'short'
  else if (name.length > 80) errors.name = 'long'
  if (!relation) errors.relation = 'required'
  else if (relation.length < 2) errors.relation = 'short'
  else if (relation.length > 40) errors.relation = 'long'
  const phone = compactPhone(values.phone)
  if (phone && !isValidPhone(phone)) errors.phone = 'invalid'
  const email = String(values.email ?? '').trim()
  if (email && (email.length > 254 || !isValidEmail(email))) errors.email = 'invalid'
  if (area.length > 120) errors.area = 'long'
  if (note.length > 120) errors.contactNote = 'long'
  return errors
}

const EMPTY_MEMBER_FORM = {
  name: '',
  relation: '',
  phone: '',
  email: '',
  area: '',
  contactNote: '',
}

function MemberCard({
  member,
  t,
  language,
  onUpdated,
  onRemoved,
}) {
  const tone = fallbackTone(member.status)
  const [status, setStatus] = useState(member.status)
  const [note, setNote] = useState(member.status_note || '')
  const [savingStatus, setSavingStatus] = useState(false)
  const [statusError, setStatusError] = useState('')
  const [statusSaved, setStatusSaved] = useState(false)

  const [editing, setEditing] = useState(false)
  const [editValues, setEditValues] = useState({
    name: member.name,
    relation: member.relation,
    phone: member.phone || '',
    email: member.email || '',
    area: member.area_name || '',
    contactNote: member.contact_note || '',
  })
  const [editErrors, setEditErrors] = useState({})
  const [savingEdit, setSavingEdit] = useState(false)
  const [editError, setEditError] = useState('')

  const [confirmRemove, setConfirmRemove] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [removeError, setRemoveError] = useState('')

  // Feature 2: verification-email sending state for this member's alert email.
  const [sendingEmail, setSendingEmail] = useState(false)
  const [emailFeedback, setEmailFeedback] = useState(null)
  const [emailCooldownUntil, setEmailCooldownUntil] = useState(0)
  const [emailClock, setEmailClock] = useState(() => Date.now())

  // Tick the resend-cooldown countdown while one is active.
  useEffect(() => {
    if (emailCooldownUntil <= 0) return undefined
    const timer = window.setInterval(() => {
      const now = Date.now()
      if (now >= emailCooldownUntil) setEmailCooldownUntil(0)
      setEmailClock(now)
    }, 250)
    return () => window.clearInterval(timer)
  }, [emailCooldownUntil])

  // A changed or removed address starts from a clean slate.
  useEffect(() => {
    setEmailFeedback(null)
    setEmailCooldownUntil(0)
  }, [member.id, member.email])

  // Snapshot of the last save made from this card, so the sync effect below
  // keeps the "Status saved" confirmation visible for our own update while
  // still clearing it when a manual refresh brings different data.
  const savedSnapshotRef = useRef('')

  // Keep local controls in sync when the parent refreshes the list.
  useEffect(() => {
    setStatus(member.status)
    setNote(member.status_note || '')
    setStatusSaved(
      (current) =>
        current && savedSnapshotRef.current === `${member.status}|${member.status_note || ''}|${member.status_updated_at || ''}`,
    )
    setStatusError('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [member.status, member.status_note, member.status_updated_at])

  const statusDirty = status !== member.status || note.trim() !== (member.status_note || '')

  const saveStatus = async (event) => {
    event.preventDefault()
    if (!statusDirty) return
    setSavingStatus(true)
    setStatusError('')
    setStatusSaved(false)
    try {
      const { data } = await api.patch(`/circle/members/${member.id}`, {
        status,
        status_note: note.trim() || null,
      })
      savedSnapshotRef.current = `${data.status}|${data.status_note || ''}|${data.status_updated_at || ''}`
      onUpdated(data)
      setNote(data.status_note || '')
      setStatusSaved(true)
    } catch (err) {
      setStatusError(extractApiError(err, t('circlePage.errors.generic')).message)
    } finally {
      setSavingStatus(false)
    }
  }

  const openEdit = () => {
    setEditValues({
      name: member.name,
      relation: member.relation,
      phone: member.phone || '',
      email: member.email || '',
      area: member.area_name || '',
      contactNote: member.contact_note || '',
    })
    setEditErrors({})
    setEditError('')
    setEditing(true)
    setConfirmRemove(false)
  }

  const submitEdit = async (event) => {
    event.preventDefault()
    const errors = validateMemberForm(editValues)
    setEditErrors(errors)
    if (Object.keys(errors).length > 0) return
    setSavingEdit(true)
    setEditError('')
    try {
      const { data } = await api.patch(`/circle/members/${member.id}`, {
        name: editValues.name.trim(),
        relation: editValues.relation.trim(),
        phone: compactPhone(editValues.phone) || null,
        email: editValues.email.trim() || null,
        area_name: editValues.area.trim() || null,
        contact_note: editValues.contactNote.trim() || null,
      })
      onUpdated(data)
      setEditing(false)
    } catch (err) {
      setEditError(extractApiError(err, t('circlePage.errors.generic')).message)
    } finally {
      setSavingEdit(false)
    }
  }

  const removeMember = async () => {
    setRemoving(true)
    setRemoveError('')
    try {
      await api.delete(`/circle/members/${member.id}`)
      onRemoved(member.id)
    } catch (err) {
      setRemoveError(extractApiError(err, t('circlePage.errors.generic')).message)
      setRemoving(false)
    }
  }

  const editField = (key) => (event) => {
    setEditValues((prev) => ({ ...prev, [key]: event.target.value }))
    setEditErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const setEditArea = (value) => {
    setEditValues((prev) => ({ ...prev, area: value }))
    setEditErrors((prev) => {
      if (!prev.area) return prev
      const next = { ...prev }
      delete next.area
      return next
    })
  }

  const emailCooldownRemaining =
    emailCooldownUntil > emailClock
      ? Math.max(1, Math.ceil((emailCooldownUntil - emailClock) / 1000))
      : 0

  const emailStatus = !member.email
    ? null
    : member.email_verified
      ? 'verified'
      : member.email_verification_pending
        ? 'pending'
        : 'unverified'

  const sendVerificationEmail = async () => {
    if (sendingEmail || emailCooldownRemaining > 0) return
    setSendingEmail(true)
    setEmailFeedback(null)
    try {
      const { data } = await api.post(`/circle/members/${member.id}/email/send`)
      onUpdated({
        ...member,
        email_verification_pending: Boolean(data?.email_sent) || member.email_verification_pending,
      })
      setEmailFeedback({
        type: 'success',
        code: 'sent',
        email: data?.email_masked || member.email_masked || '',
      })
    } catch (err) {
      const status = err?.response?.status
      const detail = err?.response?.data?.detail
      const code = detail && typeof detail === 'object' ? detail.code : null
      if (status === 429) {
        const retry = Math.max(1, Number(detail?.retry_after_seconds) || 60)
        const now = Date.now()
        setEmailClock(now)
        setEmailCooldownUntil(now + retry * 1000)
        setEmailFeedback({ type: 'error', code: 'resend_cooldown', retryAfter: retry })
      } else if (status === 503 || code === 'email_delivery_not_configured') {
        setEmailFeedback({ type: 'error', code: 'email_delivery_not_configured' })
      } else if (status === 502 || code === 'email_delivery_failed') {
        setEmailFeedback({ type: 'error', code: 'email_delivery_failed' })
      } else if (code === 'already_verified') {
        // Another tab or the verification link already confirmed this address.
        setEmailFeedback(null)
        onUpdated({ ...member, email_verified: true, email_verification_pending: false })
      } else if (code === 'email_missing') {
        setEmailFeedback({ type: 'error', code: 'email_missing' })
      } else if (!err?.response) {
        setEmailFeedback({ type: 'error', code: 'network' })
      } else {
        setEmailFeedback({ type: 'error', code: 'generic' })
      }
    } finally {
      setSendingEmail(false)
    }
  }

  let emailFeedbackText = ''
  if (emailFeedback) {
    if (emailFeedback.type === 'success') {
      emailFeedbackText = t('circlePage.member.emailSent', {
        email: emailFeedback.email || member.email_masked || '',
      })
    } else if (emailFeedback.code === 'resend_cooldown') {
      emailFeedbackText = t('circlePage.member.emailCooldownError', {
        seconds: emailFeedback.retryAfter || emailCooldownRemaining || 60,
      })
    } else if (emailFeedback.code === 'email_delivery_not_configured') {
      emailFeedbackText = t('circlePage.member.emailNotConfigured')
    } else if (emailFeedback.code === 'already_verified') {
      emailFeedbackText = t('circlePage.member.emailAlreadyVerified')
    } else if (emailFeedback.code === 'email_missing') {
      emailFeedbackText = t('circlePage.member.emailMissing')
    } else if (emailFeedback.code === 'network') {
      emailFeedbackText = t('circlePage.member.emailNetworkError')
    } else {
      emailFeedbackText = t('circlePage.member.emailSendError')
    }
  }

  return (
    <article
      data-member-id={member.id}
      data-member-status={member.status}
      aria-label={t('circlePage.member.aria', { name: member.name })}
      className="glass-card min-w-0 p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-ink-950/15 bg-white/85 font-display text-sm font-bold text-ink-950">
          {member.name.trim().slice(0, 1).toUpperCase() || '?'}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="min-w-0 break-words font-display text-base font-bold text-ink-950">
              {member.name}
            </h3>
            <span className="rounded-full border border-ink-950/15 bg-[rgba(251,250,247,0.92)] px-2 py-0.5 text-[10px] font-semibold text-ink-800">
              {member.relation}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-600">
            {member.phone_masked ? (
              <span className="inline-flex items-center gap-1">
                <Phone size={11} aria-hidden="true" />
                <span className="font-mono tracking-tight text-ink-700">{member.phone_masked}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-ink-600">
                <Phone size={11} aria-hidden="true" />
                {t('circlePage.member.noPhone')}
              </span>
            )}
            {member.email_masked && emailStatus ? (
              <span className="inline-flex min-w-0 items-center gap-1" data-role="member-email">
                <Mail size={11} className="shrink-0" aria-hidden="true" />
                <span className="truncate font-mono tracking-tight text-ink-700">
                  {member.email_masked}
                </span>
                <span
                  data-role="member-email-badge"
                  data-email-status={emailStatus}
                  className={`ml-0.5 inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${EMAIL_BADGE_TONES[emailStatus]}`}
                >
                  {t(`circlePage.member.emailBadge.${emailStatus}`)}
                </span>
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1 text-ink-600"
                data-role="member-email-empty"
              >
                <Mail size={11} aria-hidden="true" />
                {t('circlePage.member.noEmail')}
              </span>
            )}
            {member.area_name ? (
              <span className="inline-flex min-w-0 items-center gap-1">
                <MapPin size={11} className="shrink-0" aria-hidden="true" />
                <span className="break-words">{member.area_name}</span>
              </span>
            ) : null}
          </div>
          {member.contact_note ? (
            <p className="mt-1.5 break-words text-xs leading-relaxed text-ink-700">
              {member.contact_note}
            </p>
          ) : null}
        </div>
        <span
          data-role="member-status-badge"
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${tone.badge}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
          {t(`circlePage.status.${member.status}`)}
        </span>
      </div>

      {/* Status summary */}
      <div className="mt-3 rounded-xl border border-ink-950/[0.08] bg-white/75 px-3 py-2.5">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-600">
          <Clock3 size={12} className="shrink-0" aria-hidden="true" />
          {member.status_updated_at ? (
            <>
              <span>
                {t('circlePage.member.lastUpdated')}: {formatDateTime(member.status_updated_at, language)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatRelative(member.status_updated_at, t)}</span>
            </>
          ) : (
            <span>{t('circlePage.member.neverCheckedIn')}</span>
          )}
        </p>
        {member.status_note ? (
          <p className="mt-1.5 break-words text-xs leading-relaxed text-ink-900">
            <span className="font-semibold text-ink-700">{t('circlePage.member.noteLabel')}:</span>{' '}
            {member.status_note}
          </p>
        ) : null}
      </div>

      {/* Quick status update */}
      {!editing ? (
        <form onSubmit={saveStatus} className="mt-3" noValidate>
          <p
            id={`member-status-label-${member.id}`}
            className="text-[11px] font-semibold text-ink-600"
          >
            {t('circlePage.member.updateStatus')}
          </p>
          <div
            role="group"
            aria-labelledby={`member-status-label-${member.id}`}
            className="mt-1.5 grid grid-cols-2 gap-1.5 min-[420px]:grid-cols-4"
          >
            {STATUSES.map((key) => {
              const itemTone = fallbackTone(key)
              const active = status === key
              return (
                <button
                  key={key}
                  type="button"
                  data-member-status-option={key}
                  aria-pressed={active}
                  onClick={() => {
                    setStatus(key)
                    setStatusSaved(false)
                  }}
                  className={`neu-pill inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-[11px] font-semibold ${
                    active
                      ? itemTone.badge
                      : 'text-ink-700 hover:text-ink-950'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${itemTone.dot}`} aria-hidden="true" />
                  {t(`circlePage.status.${key}`)}
                </button>
              )
            })}
          </div>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <label htmlFor={`member-note-${member.id}`} className="sr-only">
              {t('circlePage.member.noteLabel')}
            </label>
            <input
              id={`member-note-${member.id}`}
              type="text"
              value={note}
              maxLength={240}
              onChange={(event) => {
                setNote(event.target.value)
                setStatusSaved(false)
              }}
              placeholder={t('circlePage.member.notePlaceholder')}
              className="input-field min-h-[44px] flex-1 py-2 text-sm"
              autoComplete="off"
            />
            <button
              type="submit"
              disabled={savingStatus || !statusDirty}
              className="btn btn-secondary min-h-[44px] shrink-0 px-4 py-2 text-xs"
            >
              {savingStatus ? (
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <Save size={14} aria-hidden="true" />
              )}
              {savingStatus ? t('circlePage.member.savingStatus') : t('circlePage.member.saveStatus')}
            </button>
          </div>
          {statusSaved ? (
            <p role="status" className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
              <CheckCircle2 size={13} aria-hidden="true" />
              {t('circlePage.member.statusSaved')}
            </p>
          ) : null}
          {statusError ? (
            <p role="alert" className="field-error">
              <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              {statusError}
            </p>
          ) : null}
        </form>
      ) : null}

      {/* Alert-email verification (Feature 2): shown until the address is verified */}
      {member.email && !member.email_verified ? (
        <div
          className="mt-3 rounded-xl border border-ink-950/[0.08] bg-white/75 px-3 py-2.5"
          data-role="member-email-actions"
        >
          <div className="flex flex-col gap-2 min-[420px]:flex-row min-[420px]:items-center min-[420px]:justify-between">
            <p className="flex min-w-0 items-start gap-1.5 text-[11px] leading-relaxed text-ink-600">
              <MailCheck size={13} className="mt-0.5 shrink-0 text-brand-700" aria-hidden="true" />
              <span>{t('circlePage.form.emailHint')}</span>
            </p>
            <button
              type="button"
              onClick={sendVerificationEmail}
              disabled={sendingEmail || emailCooldownRemaining > 0}
              data-action="send-member-email"
              className="btn btn-secondary min-h-[44px] shrink-0 px-3 py-2 text-xs"
            >
              {sendingEmail ? (
                <Loader2 size={13} className="animate-spin" aria-hidden="true" />
              ) : (
                <Send size={13} aria-hidden="true" />
              )}
              {sendingEmail
                ? t('circlePage.member.sendingEmail')
                : emailCooldownRemaining > 0
                  ? t('circlePage.member.emailCooldown', { seconds: emailCooldownRemaining })
                  : member.email_verification_pending
                    ? t('circlePage.member.resendEmail')
                    : t('circlePage.member.sendEmail')}
            </button>
          </div>
          {emailFeedback ? (
            emailFeedback.type === 'success' ? (
              <p
                role="status"
                data-role="member-email-feedback"
                data-email-feedback="sent"
                className="mt-1.5 inline-flex items-start gap-1.5 text-[11px] leading-relaxed text-emerald-700"
              >
                <CheckCircle2 size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                {emailFeedbackText}
              </p>
            ) : (
              <p
                role="alert"
                data-role="member-email-feedback"
                data-email-feedback={emailFeedback.code}
                className="field-error"
              >
                <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                {emailFeedbackText}
              </p>
            )
          ) : null}
        </div>
      ) : null}

      {/* Inline edit details */}
      {editing ? (
        <form
          onSubmit={submitEdit}
          className="mt-3 rounded-2xl border border-ink-950/10 bg-white/75 p-3.5 sm:p-4"
          noValidate
        >
          <p className="font-display text-sm font-bold text-ink-950">
            {t('circlePage.member.editTitle')}
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label htmlFor={`edit-name-${member.id}`} className="field-label text-xs">
                {t('circlePage.form.name')} *
              </label>
              <input
                id={`edit-name-${member.id}`}
                type="text"
                value={editValues.name}
                onChange={editField('name')}
                maxLength={80}
                autoComplete="off"
                className={`input-field py-2 text-sm ${editErrors.name ? 'input-field-error' : ''}`}
              />
              {editErrors.name ? (
                <p className="field-error">{t(`circlePage.errors.name.${editErrors.name}`)}</p>
              ) : null}
            </div>
            <div className="min-w-0">
              <label htmlFor={`edit-relation-${member.id}`} className="field-label text-xs">
                {t('circlePage.form.relation')} *
              </label>
              <input
                id={`edit-relation-${member.id}`}
                type="text"
                value={editValues.relation}
                onChange={editField('relation')}
                maxLength={40}
                autoComplete="off"
                className={`input-field py-2 text-sm ${editErrors.relation ? 'input-field-error' : ''}`}
              />
              {editErrors.relation ? (
                <p className="field-error">{t(`circlePage.errors.relation.${editErrors.relation}`)}</p>
              ) : null}
            </div>
            <div className="min-w-0">
              <label htmlFor={`edit-phone-${member.id}`} className="field-label text-xs">
                {t('circlePage.form.phone')}
              </label>
              <input
                id={`edit-phone-${member.id}`}
                type="tel"
                inputMode="tel"
                value={editValues.phone}
                onChange={editField('phone')}
                maxLength={24}
                autoComplete="off"
                className={`input-field py-2 text-sm ${editErrors.phone ? 'input-field-error' : ''}`}
              />
              {editErrors.phone ? (
                <p className="field-error">{t('circlePage.errors.phone.invalid')}</p>
              ) : null}
            </div>
            <div className="min-w-0">
              <label htmlFor={`edit-email-${member.id}`} className="field-label text-xs">
                {t('circlePage.form.email')}
              </label>
              <input
                id={`edit-email-${member.id}`}
                type="email"
                inputMode="email"
                value={editValues.email}
                onChange={editField('email')}
                maxLength={254}
                autoComplete="off"
                placeholder={t('circlePage.form.emailPlaceholder')}
                aria-invalid={Boolean(editErrors.email)}
                className={`input-field py-2 text-sm ${editErrors.email ? 'input-field-error' : ''}`}
              />
              {editErrors.email ? (
                <p className="field-error">{t('circlePage.errors.email.invalid')}</p>
              ) : (
                <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
                  {t('circlePage.form.emailHint')}
                </p>
              )}
            </div>
            <div className="min-w-0">
              <label htmlFor={`edit-area-${member.id}`} className="field-label text-xs">
                {t('circlePage.form.area')}
              </label>
              <PlaceAutocomplete
                id={`edit-area-${member.id}`}
                value={editValues.area}
                onChange={setEditArea}
                onSelect={(place) => setEditArea(placeShortLabel(place, 120))}
                maxLength={120}
                placeholder={t('circlePage.form.areaPlaceholder')}
                ariaInvalid={Boolean(editErrors.area)}
                ariaDescribedBy={editErrors.area ? `edit-area-error-${member.id}` : undefined}
                inputClassName={editErrors.area ? 'input-field-error' : ''}
              />
              {editErrors.area ? (
                <p id={`edit-area-error-${member.id}`} className="field-error">
                  {t('circlePage.errors.area.long')}
                </p>
              ) : null}
            </div>
            <div className="min-w-0 sm:col-span-2">
              <label htmlFor={`edit-contact-note-${member.id}`} className="field-label text-xs">
                {t('circlePage.form.contactNote')}
              </label>
              <input
                id={`edit-contact-note-${member.id}`}
                type="text"
                value={editValues.contactNote}
                onChange={editField('contactNote')}
                maxLength={120}
                autoComplete="off"
                className={`input-field py-2 text-sm ${editErrors.contactNote ? 'input-field-error' : ''}`}
              />
              {editErrors.contactNote ? (
                <p className="field-error">{t('circlePage.errors.contactNote.long')}</p>
              ) : null}
            </div>
          </div>
          {editError ? (
            <p role="alert" className="field-error">
              <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              {editError}
            </p>
          ) : null}
          <div className="mt-3 flex flex-col gap-2 min-[420px]:flex-row">
            <button
              type="submit"
              disabled={savingEdit}
              className="btn btn-primary min-h-[44px] px-4 py-2 text-xs"
            >
              {savingEdit ? (
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <Save size={14} aria-hidden="true" />
              )}
              {savingEdit ? t('circlePage.member.savingDetails') : t('circlePage.member.saveDetails')}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              disabled={savingEdit}
              className="btn btn-ghost min-h-[44px] border border-ink-950/10 px-4 py-2 text-xs"
            >
              <X size={14} aria-hidden="true" />
              {t('circlePage.member.cancel')}
            </button>
          </div>
        </form>
      ) : null}

      {/* Remove + edit controls */}
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-ink-950/[0.07] pt-3">
        {!editing ? (
          <button
            type="button"
            onClick={openEdit}
            data-action="edit-member"
            className="btn btn-ghost min-h-[44px] border border-ink-950/10 px-3 py-2 text-xs"
          >
            <Pencil size={13} aria-hidden="true" />
            {t('circlePage.member.edit')}
          </button>
        ) : null}
        {!confirmRemove ? (
          <button
            type="button"
            onClick={() => {
              setConfirmRemove(true)
              setRemoveError('')
              setEditing(false)
            }}
            data-action="ask-remove-member"
            className="btn btn-danger-soft min-h-[44px] px-3 py-2 text-xs"
          >
            <Trash2 size={13} aria-hidden="true" />
            {t('circlePage.member.remove')}
          </button>
        ) : (
          <div className="flex w-full flex-wrap items-center gap-2 rounded-xl border border-rose-600/30 bg-rose-600/[0.07] p-2.5">
            <p className="min-w-0 flex-1 basis-full text-xs leading-relaxed text-rose-800 sm:basis-auto">
              {t('circlePage.member.removeConfirm', { name: member.name })}
            </p>
            <button
              type="button"
              onClick={removeMember}
              disabled={removing}
              data-action="confirm-remove-member"
              className="btn btn-danger-soft min-h-[44px] px-3 py-2 text-xs"
            >
              {removing ? (
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 size={14} aria-hidden="true" />
              )}
              {removing ? t('circlePage.member.removing') : t('circlePage.member.removeConfirmYes')}
            </button>
            <button
              type="button"
              onClick={() => setConfirmRemove(false)}
              disabled={removing}
              className="btn btn-ghost min-h-[44px] border border-ink-950/10 px-3 py-2 text-xs"
            >
              {t('circlePage.member.cancel')}
            </button>
          </div>
        )}
        {removeError ? (
          <p role="alert" className="field-error basis-full">
            <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            {removeError}
          </p>
        ) : null}
      </div>
    </article>
  )
}

export default function FamilyCirclePage() {
  const { t, language } = useLanguage()

  const [circle, setCircle] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)
  const requestIdRef = useRef(0)

  const [selfStatus, setSelfStatus] = useState('unknown')
  const [selfNote, setSelfNote] = useState('')
  const [savingSelf, setSavingSelf] = useState(false)
  const [selfError, setSelfError] = useState('')
  const [selfSaved, setSelfSaved] = useState(false)

  const [addOpen, setAddOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_MEMBER_FORM)
  const [formErrors, setFormErrors] = useState({})
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState('')

  const applyCircle = useCallback((data) => {
    setCircle(data)
    setSelfStatus(data?.self_status?.status || 'unknown')
    setSelfNote(data?.self_status?.note || '')
  }, [])

  useEffect(() => {
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    let cancelled = false
    if (circle) setRefreshing(true)
    else setLoading(true)
    setError(false)
    api
      .get('/circle')
      .then((response) => {
        if (cancelled || requestIdRef.current !== requestId) return
        applyCircle(response.data)
        setSelfSaved(false)
      })
      .catch(() => {
        if (cancelled || requestIdRef.current !== requestId) return
        setError(true)
      })
      .finally(() => {
        if (cancelled || requestIdRef.current !== requestId) return
        setLoading(false)
        setRefreshing(false)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadToken])

  const refresh = useCallback(() => setReloadToken((value) => value + 1), [])

  const members = circle?.members || []
  const memberCount = circle?.member_count ?? members.length
  const maxMembers = circle?.max_members ?? 30
  const atLimit = memberCount >= maxMembers
  const savedSelf = circle?.self_status

  const selfDirty =
    selfStatus !== (savedSelf?.status || 'unknown') ||
    selfNote.trim() !== (savedSelf?.note || '')

  const saveSelf = async (event) => {
    event.preventDefault()
    if (!selfDirty) return
    setSavingSelf(true)
    setSelfError('')
    setSelfSaved(false)
    try {
      const { data } = await api.put('/circle/me/status', {
        status: selfStatus,
        note: selfNote.trim() || null,
      })
      setCircle((prev) => (prev ? { ...prev, self_status: data } : prev))
      setSelfNote(data.note || '')
      setSelfSaved(true)
    } catch (err) {
      setSelfError(extractApiError(err, t('circlePage.errors.generic')).message)
    } finally {
      setSavingSelf(false)
    }
  }

  const handleMemberUpdated = useCallback((updated) => {
    setCircle((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        members: prev.members.map((item) => (item.id === updated.id ? updated : item)),
      }
    })
  }, [])

  const handleMemberRemoved = useCallback((memberId) => {
    setCircle((prev) => {
      if (!prev) return prev
      const members = prev.members.filter((item) => item.id !== memberId)
      return { ...prev, members, member_count: members.length }
    })
  }, [])

  const field = (key) => (event) => {
    setForm((prev) => ({ ...prev, [key]: event.target.value }))
    setFormErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const setArea = (value) => {
    setForm((prev) => ({ ...prev, area: value }))
    setFormErrors((prev) => {
      if (!prev.area) return prev
      const next = { ...prev }
      delete next.area
      return next
    })
  }

  const submitMember = async (event) => {
    event.preventDefault()
    const errors = validateMemberForm(form)
    setFormErrors(errors)
    if (Object.keys(errors).length > 0) return
    setAdding(true)
    setAddError('')
    try {
      const { data } = await api.post('/circle/members', {
        name: form.name.trim(),
        relation: form.relation.trim(),
        phone: compactPhone(form.phone) || null,
        email: form.email.trim() || null,
        area_name: form.area.trim() || null,
        contact_note: form.contactNote.trim() || null,
      })
      setCircle((prev) => {
        if (!prev) return prev
        const members = [...prev.members, data]
        return { ...prev, members, member_count: members.length }
      })
      setForm(EMPTY_MEMBER_FORM)
      setFormErrors({})
      setAddOpen(false)
    } catch (err) {
      setAddError(extractApiError(err, t('circlePage.errors.generic')).message)
    } finally {
      setAdding(false)
    }
  }

  const toggleAdd = () => {
    setAddOpen((open) => !open)
    setFormErrors({})
    setAddError('')
  }

  const showInitialLoading = loading && !circle

  return (
    <div className="section-shell py-4 sm:py-8 lg:py-9">
      <nav
        aria-label={t('map.breadcrumbLabel')}
        className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-ink-600"
      >
        <Link
          to="/dashboard"
          className="inline-flex min-h-[44px] items-center rounded px-2 font-medium text-ink-600 transition hover:text-brand-700"
        >
          {t('common.dashboard')}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-semibold text-ink-700">{t('circlePage.title')}</span>
      </nav>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <span className="eyebrow">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            {t('circlePage.eyebrow')}
          </span>
          <h1 className="mt-3 font-display text-2xl font-bold leading-tight tracking-tight text-ink-950 sm:text-3xl lg:text-4xl">
            {t('circlePage.title')}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-700/90 sm:text-base">
            {t('circlePage.subtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          disabled={refreshing || showInitialLoading}
          className="btn btn-secondary min-h-[44px] w-full shrink-0 px-4 py-2 text-xs sm:w-auto"
        >
          <RefreshCw
            size={14}
            className={refreshing ? 'animate-spin' : undefined}
            aria-hidden="true"
          />
          {refreshing ? t('circlePage.refreshing') : t('circlePage.refresh')}
        </button>
      </div>

      {/* Honest note */}
      <div
        role="note"
        className="mt-4 flex items-start gap-3 rounded-2xl border border-emerald-600/20 bg-emerald-600/[0.05] p-3.5 text-xs leading-relaxed text-emerald-900/90 sm:p-4"
      >
        <ShieldCheck size={17} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-display text-[13px] font-bold text-emerald-900">
            {t('circlePage.noteTitle')}
          </p>
          <p className="mt-0.5 text-emerald-800/75">{t('circlePage.note')}</p>
        </div>
      </div>

      {/* Feature 3 cross-link - kept outside the honest note above */}
      <div
        data-role="emergency-entry-family"
        className="mt-3 flex flex-col gap-2.5 rounded-2xl border border-rose-600/20 bg-rose-600/[0.04] p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-4"
      >
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="icon-tile h-9 w-9 shrink-0 rounded-xl border-rose-600/25 bg-rose-600/10 text-rose-700">
            <Siren size={16} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-[13px] font-bold text-ink-950">
              {t('emergency.entry.familyTitle')}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-700/90">
              {t('emergency.entry.familyText')}
            </p>
          </div>
        </div>
        <Link
          to="/emergency"
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-rose-700 px-4 py-2 text-xs font-bold text-white shadow-[0_14px_28px_-18px_rgba(190,18,60,0.75)] transition hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
        >
          {t('emergency.entry.familyButton')}
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>

      {showInitialLoading ? (
        <div className="mt-5 space-y-4" aria-busy="true" aria-live="polite">
          <p className="flex items-center gap-2 text-xs text-ink-600">
            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            {t('circlePage.loading')}
          </p>
          <div className="glass-card h-56 animate-pulse" />
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="glass-card h-64 animate-pulse" />
            <div className="glass-card h-64 animate-pulse" />
          </div>
        </div>
      ) : error && !circle ? (
        <div
          role="alert"
          className="mt-5 rounded-2xl border border-rose-600/30 bg-rose-600/10 p-5 text-sm text-rose-900"
        >
          <p className="flex items-center gap-2 font-display text-base font-bold">
            <TriangleAlert size={18} className="shrink-0 text-rose-700" aria-hidden="true" />
            {t('circlePage.errorTitle')}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-rose-800/85">{t('circlePage.errorText')}</p>
          <button
            type="button"
            onClick={refresh}
            className="btn btn-secondary mt-3 min-h-[44px] px-4 py-2 text-xs"
          >
            <RefreshCw size={14} aria-hidden="true" />
            {t('circlePage.retry')}
          </button>
        </div>
      ) : (
        <>
          {/* Own check-in */}
          <section className="glass-panel mt-5 min-w-0 p-4 sm:p-6" aria-labelledby="my-checkin-title">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <span className="icon-tile border-brand-600/25 bg-brand-600/10 text-brand-700">
                  <UserRound size={20} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="my-checkin-title"
                    className="font-display text-lg font-bold text-ink-950 sm:text-xl"
                  >
                    {t('circlePage.self.title')}
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-600">
                    {t('circlePage.self.subtitle')}
                  </p>
                </div>
              </div>
              <span
                data-role="self-status-badge"
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${fallbackTone(savedSelf?.status || 'unknown').badge}`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${fallbackTone(savedSelf?.status || 'unknown').dot}`}
                  aria-hidden="true"
                />
                {t(`circlePage.status.${savedSelf?.status || 'unknown'}`)}
              </span>
            </div>

            {savedSelf?.updated_at ? (
              <p className="mt-3 text-[11px] text-ink-600" data-role="self-status-updated">
                <Clock3 size={12} className="mr-1 inline shrink-0" aria-hidden="true" />
                {t('circlePage.self.updatedAt', {
                  time: formatDateTime(savedSelf.updated_at, language),
                })}{' '}
                · {formatRelative(savedSelf.updated_at, t)}
              </p>
            ) : (
              <p className="mt-3 text-[11px] text-ink-600" data-role="self-status-updated">
                {t('circlePage.self.neverCheckedIn')}
              </p>
            )}

            <form onSubmit={saveSelf} className="mt-4" noValidate>
              <p id="self-status-label" className="text-[11px] font-semibold text-ink-600">
                {t('circlePage.self.statusLabel')}
              </p>
              <div
                role="group"
                aria-labelledby="self-status-label"
                className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4"
              >
                {STATUSES.map((key) => {
                  const tone = fallbackTone(key)
                  const active = selfStatus === key
                  return (
                    <button
                      key={key}
                      type="button"
                      data-self-status={key}
                      aria-pressed={active}
                      onClick={() => {
                        setSelfStatus(key)
                        setSelfSaved(false)
                      }}
                      className={`neu-pill inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                        active
                          ? tone.badge
                          : 'text-ink-700 hover:text-ink-950'
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
                      {t(`circlePage.status.${key}`)}
                    </button>
                  )
                })}
              </div>

              <div className="mt-3">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="self-status-note" className="text-xs font-semibold text-ink-900">
                    {t('circlePage.self.noteLabel')}
                  </label>
                  <span className="text-[10px] text-ink-600" aria-hidden="true">
                    {selfNote.length}/240
                  </span>
                </div>
                <textarea
                  id="self-status-note"
                  rows={2}
                  value={selfNote}
                  maxLength={240}
                  onChange={(event) => {
                    setSelfNote(event.target.value)
                    setSelfSaved(false)
                  }}
                  placeholder={t('circlePage.self.notePlaceholder')}
                  className="input-field mt-1.5 resize-y text-sm"
                />
              </div>

              {selfError ? (
                <p role="alert" className="field-error">
                  <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                  {selfError}
                </p>
              ) : null}

              <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-600">
                  <Info size={13} className="mt-0.5 shrink-0 text-brand-700" aria-hidden="true" />
                  {t('circlePage.self.hint')}
                </p>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {selfSaved ? (
                    <span
                      role="status"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700"
                    >
                      <CheckCircle2 size={14} aria-hidden="true" />
                      {t('circlePage.self.saved')}
                    </span>
                  ) : null}
                  <button
                    type="submit"
                    disabled={savingSelf || !selfDirty}
                    className="btn btn-primary min-h-[44px] px-5 py-2 text-xs"
                  >
                    {savingSelf ? (
                      <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Save size={14} aria-hidden="true" />
                    )}
                    {savingSelf ? t('circlePage.self.saving') : t('circlePage.self.save')}
                  </button>
                </div>
              </div>
            </form>
          </section>

          {/* Members */}
          <section className="mt-8" aria-labelledby="circle-members-title">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <h2
                  id="circle-members-title"
                  className="flex flex-wrap items-center gap-2 font-display text-xl font-bold tracking-tight text-ink-950 sm:text-2xl"
                >
                  <Users size={20} className="shrink-0 text-emerald-700" aria-hidden="true" />
                  {t('circlePage.members.title')}
                  <span
                    data-role="member-count"
                    className="rounded-full border border-ink-950/15 bg-[rgba(251,250,247,0.92)] px-2.5 py-0.5 text-[11px] font-semibold text-ink-800"
                  >
                    {t('circlePage.members.count', { count: memberCount, max: maxMembers })}
                  </span>
                </h2>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-600">
                  {t('circlePage.members.subtitle')}
                </p>
              </div>
              <button
                type="button"
                onClick={toggleAdd}
                disabled={atLimit && !addOpen}
                aria-expanded={addOpen}
                aria-controls="add-member-panel"
                data-action="toggle-add-member"
                className="btn btn-primary min-h-[44px] w-full shrink-0 px-4 py-2 text-xs sm:w-auto"
              >
                {addOpen ? <X size={15} aria-hidden="true" /> : <UserPlus size={15} aria-hidden="true" />}
                {addOpen ? t('circlePage.add.close') : t('circlePage.add.open')}
              </button>
            </div>

            {atLimit ? (
              <p className="mt-3 rounded-xl border border-amber-600/25 bg-amber-600/[0.06] px-3 py-2.5 text-xs leading-relaxed text-amber-800/90">
                {t('circlePage.members.limitReached', { max: maxMembers })}
              </p>
            ) : null}

            {addOpen ? (
              <form
                id="add-member-panel"
                onSubmit={submitMember}
                className="glass-card mt-4 p-4 sm:p-5"
                noValidate
              >
                <div className="flex items-start gap-3">
                  <span className="icon-tile h-10 w-10 border-emerald-600/25 bg-emerald-600/10 text-emerald-700">
                    <Plus size={18} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold text-ink-950">
                      {t('circlePage.add.title')}
                    </h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-ink-600">
                      {t('circlePage.add.subtitle')}
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label htmlFor="member-name" className="field-label text-xs">
                      {t('circlePage.form.name')} *
                    </label>
                    <input
                      id="member-name"
                      type="text"
                      value={form.name}
                      onChange={field('name')}
                      maxLength={80}
                      autoComplete="off"
                      placeholder={t('circlePage.form.namePlaceholder')}
                      aria-invalid={Boolean(formErrors.name)}
                      className={`input-field py-2 text-sm ${formErrors.name ? 'input-field-error' : ''}`}
                    />
                    {formErrors.name ? (
                      <p className="field-error">{t(`circlePage.errors.name.${formErrors.name}`)}</p>
                    ) : null}
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="member-relation" className="field-label text-xs">
                      {t('circlePage.form.relation')} *
                    </label>
                    <input
                      id="member-relation"
                      type="text"
                      value={form.relation}
                      onChange={field('relation')}
                      maxLength={40}
                      autoComplete="off"
                      placeholder={t('circlePage.form.relationPlaceholder')}
                      aria-invalid={Boolean(formErrors.relation)}
                      className={`input-field py-2 text-sm ${formErrors.relation ? 'input-field-error' : ''}`}
                    />
                    {formErrors.relation ? (
                      <p className="field-error">
                        {t(`circlePage.errors.relation.${formErrors.relation}`)}
                      </p>
                    ) : null}
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="member-phone" className="field-label text-xs">
                      {t('circlePage.form.phone')}
                    </label>
                    <input
                      id="member-phone"
                      type="tel"
                      inputMode="tel"
                      value={form.phone}
                      onChange={field('phone')}
                      maxLength={24}
                      autoComplete="off"
                      placeholder={t('circlePage.form.phonePlaceholder')}
                      aria-invalid={Boolean(formErrors.phone)}
                      className={`input-field py-2 text-sm ${formErrors.phone ? 'input-field-error' : ''}`}
                    />
                    {formErrors.phone ? (
                      <p className="field-error">{t('circlePage.errors.phone.invalid')}</p>
                    ) : (
                      <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
                        {t('circlePage.form.phoneHint')}
                      </p>
                    )}
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="member-email" className="field-label text-xs">
                      {t('circlePage.form.email')}
                    </label>
                    <input
                      id="member-email"
                      type="email"
                      inputMode="email"
                      value={form.email}
                      onChange={field('email')}
                      maxLength={254}
                      autoComplete="off"
                      placeholder={t('circlePage.form.emailPlaceholder')}
                      aria-invalid={Boolean(formErrors.email)}
                      className={`input-field py-2 text-sm ${formErrors.email ? 'input-field-error' : ''}`}
                    />
                    {formErrors.email ? (
                      <p className="field-error">{t('circlePage.errors.email.invalid')}</p>
                    ) : (
                      <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
                        {t('circlePage.form.emailHint')}
                      </p>
                    )}
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="member-area" className="field-label text-xs">
                      {t('circlePage.form.area')}
                    </label>
                    <PlaceAutocomplete
                      id="member-area"
                      value={form.area}
                      onChange={setArea}
                      onSelect={(place) => setArea(placeShortLabel(place, 120))}
                      maxLength={120}
                      placeholder={t('circlePage.form.areaPlaceholder')}
                      ariaInvalid={Boolean(formErrors.area)}
                      ariaDescribedBy={formErrors.area ? 'member-area-error' : undefined}
                      inputClassName={formErrors.area ? 'input-field-error' : ''}
                    />
                    {formErrors.area ? (
                      <p id="member-area-error" className="field-error">
                        {t('circlePage.errors.area.long')}
                      </p>
                    ) : null}
                  </div>
                  <div className="min-w-0 sm:col-span-2">
                    <label htmlFor="member-contact-note" className="field-label text-xs">
                      {t('circlePage.form.contactNote')}
                    </label>
                    <input
                      id="member-contact-note"
                      type="text"
                      value={form.contactNote}
                      onChange={field('contactNote')}
                      maxLength={120}
                      autoComplete="off"
                      placeholder={t('circlePage.form.contactNotePlaceholder')}
                      className={`input-field py-2 text-sm ${formErrors.contactNote ? 'input-field-error' : ''}`}
                    />
                    {formErrors.contactNote ? (
                      <p className="field-error">{t('circlePage.errors.contactNote.long')}</p>
                    ) : null}
                  </div>
                </div>

                {addError ? (
                  <p role="alert" className="field-error">
                    <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                    {addError}
                  </p>
                ) : null}

                <div className="mt-4 flex flex-col gap-2 min-[420px]:flex-row">
                  <button
                    type="submit"
                    disabled={adding}
                    className="btn btn-primary min-h-[44px] px-5 py-2 text-xs"
                  >
                    {adding ? (
                      <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <UserPlus size={14} aria-hidden="true" />
                    )}
                    {adding ? t('circlePage.add.saving') : t('circlePage.add.submit')}
                  </button>
                  <button
                    type="button"
                    onClick={toggleAdd}
                    disabled={adding}
                    className="btn btn-ghost min-h-[44px] border border-ink-950/10 px-4 py-2 text-xs"
                  >
                    {t('circlePage.add.cancel')}
                  </button>
                </div>
              </form>
            ) : null}

            {members.length === 0 ? (
              <div className="glass-card mt-4 p-6 text-center sm:p-10">
                <span className="icon-tile mx-auto border-emerald-600/25 bg-emerald-600/10 text-emerald-700">
                  <HeartHandshake size={20} aria-hidden="true" />
                </span>
                <p className="mt-3 font-display text-lg font-bold text-ink-950">
                  {t('circlePage.empty.title')}
                </p>
                <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-ink-600">
                  {t('circlePage.empty.text')}
                </p>
                {!addOpen ? (
                  <button
                    type="button"
                    onClick={toggleAdd}
                    className="btn btn-primary mt-4 min-h-[44px] px-4 py-2 text-xs"
                  >
                    <UserPlus size={14} aria-hidden="true" />
                    {t('circlePage.add.open')}
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="mt-4 grid gap-4 lg:grid-cols-2" data-role="members-grid">
                {members.map((member) => (
                  <MemberCard
                    key={member.id}
                    member={member}
                    t={t}
                    language={language}
                    onUpdated={handleMemberUpdated}
                    onRemoved={handleMemberRemoved}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <div className="mt-8 flex flex-col gap-2 min-[420px]:flex-row">
        <Link to="/alerts" className="btn btn-secondary w-full px-4 text-sm min-[420px]:w-auto">
          {t('nav.alerts')}
        </Link>
        <Link
          to="/guide"
          className="btn btn-ghost w-full border border-ink-950/10 px-4 text-sm min-[420px]:w-auto"
        >
          {t('nav.guide')}
        </Link>
        <Link
          to="/dashboard"
          className="btn btn-ghost w-full border border-ink-950/10 px-4 text-sm min-[420px]:w-auto"
        >
          {t('common.backToDashboard')}
        </Link>
      </div>
    </div>
  )
}
