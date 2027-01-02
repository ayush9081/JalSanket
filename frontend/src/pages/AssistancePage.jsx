import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CheckCircle2,
  ClipboardList,
  Clock3,
  GlassWater,
  HeartPulse,
  Info,
  LifeBuoy,
  Loader2,
  MapPin,
  PhoneCall,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Siren,
  TriangleAlert,
  Users,
  Utensils,
  X,
  XCircle,
} from 'lucide-react'
import api from '../api/client'
import PlaceAutocomplete from '../components/location/PlaceAutocomplete'
import { useLanguage } from '../context/LanguageContext'
import { extractApiError } from '../utils/apiError'
import { formatDateTime } from '../utils/format'
import { placeShortLabel } from '../utils/places'

const NEED_TYPES = ['rescue', 'evacuation', 'medical', 'food', 'water', 'other']
const SEVERITIES = ['low', 'moderate', 'high']
const STATUS_FILTERS = ['all', 'open', 'resolved', 'cancelled']
const MAX_DETAILS = 2000
const MAX_LOCATION_NOTE = 300

const NEED_STYLES = {
  rescue: {
    icon: LifeBuoy,
    chip: 'border-rose-600/35 bg-rose-600/10 text-rose-800',
    tile: 'border-rose-600/25 bg-rose-600/10 text-rose-700',
  },
  evacuation: {
    icon: Users,
    chip: 'border-orange-600/35 bg-orange-600/10 text-orange-800',
    tile: 'border-orange-600/25 bg-orange-600/10 text-orange-700',
  },
  medical: {
    icon: HeartPulse,
    chip: 'border-fuchsia-600/35 bg-fuchsia-600/10 text-fuchsia-800',
    tile: 'border-fuchsia-600/25 bg-fuchsia-600/10 text-fuchsia-700',
  },
  food: {
    icon: Utensils,
    chip: 'border-amber-600/35 bg-amber-600/10 text-amber-800',
    tile: 'border-amber-600/25 bg-amber-600/10 text-amber-700',
  },
  water: {
    icon: GlassWater,
    chip: 'border-sky-600/35 bg-sky-600/10 text-sky-800',
    tile: 'border-sky-600/25 bg-sky-600/10 text-sky-700',
  },
  other: {
    icon: ClipboardList,
    chip: 'border-ink-500/30 bg-ink-400/10 text-ink-900',
    tile: 'border-ink-500/25 bg-ink-400/10 text-ink-700',
  },
}

const SEVERITY_TONES = {
  low: {
    badge: 'border-emerald-600/35 bg-emerald-600/10 text-emerald-800',
    dot: 'bg-emerald-600',
    ring: 'border-emerald-600/45 bg-emerald-600/10',
  },
  moderate: {
    badge: 'border-amber-600/35 bg-amber-600/10 text-amber-800',
    dot: 'bg-amber-600',
    ring: 'border-amber-600/45 bg-amber-600/10',
  },
  high: {
    badge: 'border-rose-600/40 bg-rose-600/10 text-rose-800',
    dot: 'bg-rose-600',
    ring: 'border-rose-600/45 bg-rose-600/10',
  },
}

const STATUS_TONES = {
  open: {
    badge: 'border-amber-600/40 bg-amber-600/10 text-amber-800',
    dot: 'bg-amber-600',
    border: 'border-l-amber-600/70',
  },
  resolved: {
    badge: 'border-emerald-600/40 bg-emerald-600/10 text-emerald-800',
    dot: 'bg-emerald-600',
    border: 'border-l-emerald-600/70',
  },
  cancelled: {
    badge: 'border-ink-500/30 bg-ink-400/10 text-ink-900',
    dot: 'bg-ink-400',
    border: 'border-l-ink-500/50',
  },
}

function fallbackStyle(key) {
  return NEED_STYLES[key] || NEED_STYLES.other
}

const EMPTY_FORM = {
  needType: '',
  severity: 'moderate',
  peopleCount: '1',
  area: '',
  locationNote: '',
  details: '',
}

function validateForm(values) {
  const errors = {}
  if (!NEED_TYPES.includes(values.needType)) errors.needType = 'required'
  if (!SEVERITIES.includes(values.severity)) errors.severity = 'required'
  const people = Number(values.peopleCount)
  if (!Number.isInteger(people)) {
    errors.peopleCount = 'whole'
  } else if (people < 1) {
    errors.peopleCount = 'min'
  } else if (people > 500) {
    errors.peopleCount = 'max'
  }
  const area = values.area.trim()
  if (!area) errors.area = 'required'
  else if (area.length < 2) errors.area = 'short'
  else if (area.length > 120) errors.area = 'long'
  if (values.locationNote.trim().length > MAX_LOCATION_NOTE) errors.locationNote = 'long'
  const details = values.details.trim()
  if (!details) errors.details = 'required'
  else if (details.length < 5) errors.details = 'short'
  else if (details.length > MAX_DETAILS) errors.details = 'long'
  return errors
}

function RequestCard({ item, t, language, onStatusChange }) {
  const need = fallbackStyle(item.need_type)
  const NeedIcon = need.icon
  const severityTone = SEVERITY_TONES[item.severity] || SEVERITY_TONES.moderate
  const statusTone = STATUS_TONES[item.status] || STATUS_TONES.open
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [savedNote, setSavedNote] = useState('')

  const changeStatus = async (nextStatus) => {
    setBusy(nextStatus)
    setError('')
    setSavedNote('')
    try {
      const { data } = await api.patch(`/help-requests/${item.id}`, { status: nextStatus })
      onStatusChange(data)
      setSavedNote(t(`helpPage.status.updated.${nextStatus}`))
    } catch (err) {
      setError(extractApiError(err, t('helpPage.errors.generic')).message)
    } finally {
      setBusy('')
    }
  }

  return (
    <article
      data-request-id={item.id}
      data-request-status={item.status}
      data-request-need={item.need_type}
      className={`glass-card min-w-0 border-l-4 p-4 sm:p-5 ${statusTone.border}`}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${need.chip}`}
        >
          <NeedIcon size={11} aria-hidden="true" />
          {t(`helpPage.needTypes.${item.need_type}`)}
        </span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${severityTone.badge}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${severityTone.dot}`} aria-hidden="true" />
          {t(`helpPage.severities.${item.severity}`)}
        </span>
        <span
          data-role="request-status-badge"
          className={`ml-auto inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${statusTone.badge}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${statusTone.dot}`} aria-hidden="true" />
          {t(`helpPage.status.${item.status}`)}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5">
        <p className="text-sm font-semibold text-ink-950">
          <span className="text-[11px] font-medium text-ink-600">#{item.id}</span>{' '}
          {t('helpPage.card.forPeople', { count: item.people_count })}
        </p>
        <span className="inline-flex items-start gap-1 text-xs font-medium text-ink-900">
          <MapPin size={13} className="mt-0.5 shrink-0 text-brand-700" aria-hidden="true" />
          <span className="break-words">{item.area_name}</span>
        </span>
      </div>

      <p
        data-role="request-status-note"
        className="mt-2 rounded-xl border border-ink-950/[0.08] bg-white/75 px-3 py-2 text-[11px] leading-relaxed text-ink-600"
      >
        {t(`helpPage.statusMeaning.${item.status}`)}
      </p>

      {item.location_note ? (
        <p className="mt-2.5 break-words text-xs leading-relaxed text-ink-700">
          <span className="font-semibold text-ink-900">{t('helpPage.card.locationNote')}:</span>{' '}
          {item.location_note}
        </p>
      ) : null}
      {item.details ? (
        <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink-900">
          {item.details}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-0.5 border-t border-ink-950/[0.07] pt-2.5 text-[11px] text-ink-600">
        <Clock3 size={12} className="shrink-0" aria-hidden="true" />
        <span>
          {t('helpPage.card.created')}: {formatDateTime(item.created_at, language)}
        </span>
        <span aria-hidden="true" className="text-ink-600">
          ·
        </span>
        <span>
          {t('helpPage.card.updated')}: {formatDateTime(item.updated_at, language)}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {item.status === 'open' ? (
          <>
            <button
              type="button"
              onClick={() => changeStatus('resolved')}
              disabled={Boolean(busy)}
              data-action="mark-resolved"
              className="btn btn-secondary min-h-[44px] px-3.5 py-2 text-xs"
            >
              {busy === 'resolved' ? (
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 size={14} className="text-emerald-700" aria-hidden="true" />
              )}
              {busy === 'resolved' ? t('helpPage.actions.saving') : t('helpPage.actions.resolve')}
            </button>
            <button
              type="button"
              onClick={() => changeStatus('cancelled')}
              disabled={Boolean(busy)}
              data-action="cancel-request"
              className="btn btn-danger-soft min-h-[44px] px-3.5 py-2 text-xs"
            >
              {busy === 'cancelled' ? (
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <XCircle size={14} aria-hidden="true" />
              )}
              {busy === 'cancelled' ? t('helpPage.actions.saving') : t('helpPage.actions.cancel')}
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => changeStatus('open')}
            disabled={Boolean(busy)}
            data-action="reopen-request"
            className="btn btn-secondary min-h-[44px] px-3.5 py-2 text-xs"
          >
            {busy === 'open' ? (
              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            ) : (
              <RotateCcw size={14} aria-hidden="true" />
            )}
            {busy === 'open' ? t('helpPage.actions.saving') : t('helpPage.actions.reopen')}
          </button>
        )}
      </div>

      {savedNote && item.status !== 'open' ? (
        <p role="status" className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-ink-600">
          <Info size={12} aria-hidden="true" />
          {savedNote}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="field-error">
          <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : null}
    </article>
  )
}

export default function AssistancePage() {
  const { t, language } = useLanguage()

  const [form, setForm] = useState(EMPTY_FORM)
  const [formErrors, setFormErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [created, setCreated] = useState(null)

  const [statusFilter, setStatusFilter] = useState('all')
  const [requests, setRequests] = useState([])
  const [listLoading, setListLoading] = useState(true)
  const [listRefreshing, setListRefreshing] = useState(false)
  const [listError, setListError] = useState(false)
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)

  const requestIdRef = useRef(0)
  const hasLoadedRef = useRef(false)

  useEffect(() => {
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    let cancelled = false

    if (hasLoadedRef.current) setListRefreshing(true)
    else setListLoading(true)
    setListError(false)

    api
      .get('/help-requests', { params: { status: statusFilter, limit: 50 } })
      .then((response) => {
        if (cancelled || requestIdRef.current !== requestId) return
        setRequests(Array.isArray(response.data) ? response.data : [])
        hasLoadedRef.current = true
        setHasLoadedOnce(true)
      })
      .catch(() => {
        if (cancelled || requestIdRef.current !== requestId) return
        setListError(true)
      })
      .finally(() => {
        if (cancelled || requestIdRef.current !== requestId) return
        setListLoading(false)
        setListRefreshing(false)
      })

    return () => {
      cancelled = true
    }
  }, [statusFilter, reloadToken])

  const refreshList = useCallback(() => setReloadToken((value) => value + 1), [])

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

  const setChoice = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }))
    setFormErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const submit = async (event) => {
    event.preventDefault()
    const errors = validateForm(form)
    setFormErrors(errors)
    if (Object.keys(errors).length > 0) {
      setCreated(null)
      return
    }
    setSubmitting(true)
    setSubmitError('')
    setCreated(null)
    try {
      const { data } = await api.post('/help-requests', {
        need_type: form.needType,
        severity: form.severity,
        people_count: Number(form.peopleCount),
        area_name: form.area.trim(),
        location_note: form.locationNote.trim() || null,
        details: form.details.trim(),
      })
      setCreated(data)
      setForm(EMPTY_FORM)
      setFormErrors({})
      if (statusFilter === 'all' || statusFilter === 'open') {
        setRequests((prev) => [data, ...prev.filter((item) => item.id !== data.id)].slice(0, 50))
      } else {
        setStatusFilter('all')
        refreshList()
      }
    } catch (err) {
      setSubmitError(extractApiError(err, t('helpPage.errors.generic')).message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleStatusChange = useCallback(
    (updated) => {
      if (statusFilter !== 'all' && updated.status !== statusFilter) {
        setRequests((prev) => prev.filter((item) => item.id !== updated.id))
        refreshList()
        return
      }
      setRequests((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
    },
    [statusFilter, refreshList],
  )

  const showInitialLoading = listLoading && !hasLoadedOnce
  const detailsLength = form.details.trim().length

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
        <span className="font-semibold text-ink-700">{t('helpPage.title')}</span>
      </nav>

      <div className="max-w-3xl">
        <span className="eyebrow">
          <span className="h-1.5 w-1.5 rounded-full bg-violet-500" aria-hidden="true" />
          {t('helpPage.eyebrow')}
        </span>
        <h1 className="mt-3 font-display text-2xl font-bold leading-tight tracking-tight text-ink-950 sm:text-3xl lg:text-4xl">
          {t('helpPage.title')}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-700/90 sm:text-base">
          {t('helpPage.subtitle')}
        </p>
      </div>

      {/* Honest note */}
      <div
        role="note"
        className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-600/30 bg-amber-600/[0.07] p-3.5 text-xs leading-relaxed text-amber-900/90 sm:p-4"
      >
        <Siren size={18} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-display text-[13px] font-bold text-amber-900">
            {t('helpPage.noteTitle')}
          </p>
          <p className="mt-0.5 text-amber-800/85">{t('helpPage.note')}</p>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-amber-800/90">
            <a
              href="tel:112"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg font-bold text-amber-900 underline decoration-amber-700/60 underline-offset-4 hover:text-ink-950"
            >
              <PhoneCall size={13} aria-hidden="true" />
              {t('helpPage.noteCall112')}
            </a>
            <a
              href="tel:108"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg font-bold text-amber-900 underline decoration-amber-700/60 underline-offset-4 hover:text-ink-950"
            >
              <PhoneCall size={13} aria-hidden="true" />
              {t('helpPage.noteCall108')}
            </a>
            <Link
              to="/guide#helplines"
              className="inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-brand-700 underline decoration-brand-700/50 underline-offset-4 hover:text-brand-800"
            >
              {t('helpPage.noteHelplines')}
            </Link>
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-start">
        {/* Create form */}
        <section className="glass-panel min-w-0 p-4 sm:p-6" aria-labelledby="new-request-title">
          <div className="flex items-start gap-3">
            <span className="icon-tile border-violet-600/25 bg-violet-600/10 text-violet-700">
              <ClipboardList size={20} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 id="new-request-title" className="font-display text-lg font-bold text-ink-950 sm:text-xl">
                {t('helpPage.form.title')}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-600">
                {t('helpPage.form.subtitle')}
              </p>
            </div>
          </div>

          {created ? (
            <div
              role="status"
              data-role="created-panel"
              className="mt-4 rounded-2xl border border-emerald-600/30 bg-emerald-600/[0.08] p-4"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-emerald-900">
                    {t('helpPage.form.createdTitle', { id: created.id })}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-emerald-800/85">
                    {t('helpPage.form.createdText')}
                  </p>
                  <button
                    type="button"
                    onClick={() => setCreated(null)}
                    className="btn btn-ghost mt-1 min-h-[44px] px-2 text-xs text-emerald-800 hover:bg-ink-950/[0.04]"
                  >
                    <X size={13} aria-hidden="true" />
                    {t('helpPage.form.createdDismiss')}
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          <form onSubmit={submit} className="mt-5 space-y-5" noValidate>
            {/* Need type */}
            <fieldset>
              <legend className="field-label text-xs">
                {t('helpPage.form.needType')} *
              </legend>
              <div className="grid grid-cols-2 gap-2 min-[420px]:grid-cols-3">
                {NEED_TYPES.map((key) => {
                  const style = fallbackStyle(key)
                  const Icon = style.icon
                  const active = form.needType === key
                  return (
                    <button
                      key={key}
                      type="button"
                      data-need-type={key}
                      aria-pressed={active}
                      onClick={() => setChoice('needType', key)}
                      className={`neu-pill inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border px-2.5 py-2 text-left text-[11px] font-semibold leading-tight ${
                        active
                          ? style.chip
                          : 'text-ink-700 hover:text-ink-950'
                      }`}
                    >
                      <Icon size={15} className="shrink-0" aria-hidden="true" />
                      <span className="min-w-0">{t(`helpPage.needTypes.${key}`)}</span>
                    </button>
                  )
                })}
              </div>
              {formErrors.needType ? (
                <p className="field-error">{t('helpPage.errors.needType.required')}</p>
              ) : null}
            </fieldset>

            {/* Severity */}
            <fieldset>
              <legend className="field-label text-xs">
                {t('helpPage.form.severity')} *
              </legend>
              <div className="grid grid-cols-3 gap-2">
                {SEVERITIES.map((key) => {
                  const tone = SEVERITY_TONES[key]
                  const active = form.severity === key
                  return (
                    <button
                      key={key}
                      type="button"
                      data-severity={key}
                      aria-pressed={active}
                      onClick={() => setChoice('severity', key)}
                      className={`neu-pill inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-semibold ${
                        active
                          ? tone.badge
                          : 'text-ink-700 hover:text-ink-950'
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
                      {t(`helpPage.severities.${key}`)}
                    </button>
                  )
                })}
              </div>
              {formErrors.severity ? (
                <p className="field-error">{t('helpPage.errors.severity.required')}</p>
              ) : null}
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-[140px_minmax(0,1fr)]">
              <div className="min-w-0">
                <label htmlFor="help-people" className="field-label text-xs">
                  {t('helpPage.form.peopleCount')} *
                </label>
                <input
                  id="help-people"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={500}
                  step={1}
                  value={form.peopleCount}
                  onChange={field('peopleCount')}
                  aria-invalid={Boolean(formErrors.peopleCount)}
                  className={`input-field py-2 text-sm ${formErrors.peopleCount ? 'input-field-error' : ''}`}
                />
                {formErrors.peopleCount ? (
                  <p className="field-error">
                    {t(`helpPage.errors.peopleCount.${formErrors.peopleCount}`)}
                  </p>
                ) : null}
              </div>
              <div className="min-w-0">
                <label htmlFor="help-area" className="field-label text-xs">
                  {t('helpPage.form.area')} *
                </label>
                <PlaceAutocomplete
                  id="help-area"
                  value={form.area}
                  onChange={setArea}
                  onSelect={(place) => setArea(placeShortLabel(place, 120))}
                  maxLength={120}
                  placeholder={t('helpPage.form.areaPlaceholder')}
                  ariaInvalid={Boolean(formErrors.area)}
                  ariaDescribedBy={formErrors.area ? 'help-area-error' : undefined}
                  inputClassName={formErrors.area ? 'input-field-error' : ''}
                />
                {formErrors.area ? (
                  <p id="help-area-error" className="field-error">
                    {t(`helpPage.errors.area.${formErrors.area}`)}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="min-w-0">
              <label htmlFor="help-location-note" className="field-label text-xs">
                {t('helpPage.form.locationNote')}
              </label>
              <input
                id="help-location-note"
                type="text"
                value={form.locationNote}
                onChange={field('locationNote')}
                maxLength={300}
                autoComplete="off"
                placeholder={t('helpPage.form.locationNotePlaceholder')}
                className={`input-field py-2 text-sm ${formErrors.locationNote ? 'input-field-error' : ''}`}
              />
              {formErrors.locationNote ? (
                <p className="field-error">{t('helpPage.errors.locationNote.long')}</p>
              ) : (
                <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
                  {t('helpPage.form.locationNoteHint')}
                </p>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="help-details" className="field-label mb-0 text-xs">
                  {t('helpPage.form.details')} *
                </label>
                <span className="text-[10px] text-ink-600" aria-hidden="true">
                  {detailsLength}/{MAX_DETAILS}
                </span>
              </div>
              <textarea
                id="help-details"
                rows={4}
                value={form.details}
                onChange={field('details')}
                maxLength={MAX_DETAILS}
                placeholder={t('helpPage.form.detailsPlaceholder')}
                aria-invalid={Boolean(formErrors.details)}
                className={`input-field mt-1.5 resize-y text-sm ${formErrors.details ? 'input-field-error' : ''}`}
              />
              {formErrors.details ? (
                <p className="field-error">{t(`helpPage.errors.details.${formErrors.details}`)}</p>
              ) : (
                <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
                  {t('helpPage.form.detailsHint')}
                </p>
              )}
            </div>

            {submitError ? (
              <p role="alert" className="field-error">
                <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                {submitError}
              </p>
            ) : null}

            <div className="rounded-2xl border border-ink-950/10 bg-white/75 p-3.5">
              <p className="flex items-start gap-2 text-[11px] leading-relaxed text-ink-700">
                <ShieldAlert size={14} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
                {t('helpPage.form.submitNote')}
              </p>
              <button
                type="submit"
                disabled={submitting}
                data-action="submit-help"
                className="btn btn-primary mt-3 min-h-[44px] w-full px-5 py-2 text-sm"
              >
                {submitting ? (
                  <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Send size={15} aria-hidden="true" />
                )}
                {submitting ? t('helpPage.form.submitting') : t('helpPage.form.submit')}
              </button>
            </div>
          </form>
        </section>

        {/* Your requests */}
        <section className="min-w-0" aria-labelledby="your-requests-title">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <h2
                id="your-requests-title"
                className="font-display text-xl font-bold tracking-tight text-ink-950 sm:text-2xl"
              >
                {t('helpPage.list.title')}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-ink-600">
                {t('helpPage.list.subtitle')}
              </p>
            </div>
            <button
              type="button"
              onClick={refreshList}
              disabled={listRefreshing || showInitialLoading}
              className="btn btn-secondary min-h-[44px] shrink-0 px-4 py-2 text-xs"
            >
              <RefreshCw
                size={14}
                className={listRefreshing ? 'animate-spin' : undefined}
                aria-hidden="true"
              />
              {listRefreshing ? t('helpPage.list.refreshing') : t('helpPage.list.refresh')}
            </button>
          </div>

          <div className="glass-card mt-4 p-3.5 sm:p-4">
            <p id="help-status-filter-label" className="text-[11px] font-semibold text-ink-600">
              {t('helpPage.list.filtersLabel')}
            </p>
            <div
              role="group"
              aria-labelledby="help-status-filter-label"
              className="mt-2 flex flex-wrap gap-1.5"
            >
              {STATUS_FILTERS.map((key) => {
                const active = statusFilter === key
                const tone = STATUS_TONES[key]
                return (
                  <button
                    key={key}
                    type="button"
                    data-status-filter={key}
                    aria-pressed={active}
                    onClick={() => setStatusFilter(key)}
                    className={`neu-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                      active
                        ? key === 'all'
                          ? 'text-brand-800'
                          : tone.badge
                        : 'text-ink-700 hover:text-ink-950'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        tone ? tone.dot : active ? 'bg-brand-700' : 'bg-ink-500'
                      }`}
                      aria-hidden="true"
                    />
                    {t(`helpPage.list.filters.${key}`)}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-600">
            <p aria-live="polite">
              {!showInitialLoading && !listError
                ? t('helpPage.list.count', { count: requests.length })
                : null}
            </p>
            {listRefreshing ? (
              <span className="inline-flex items-center gap-1.5 text-ink-700">
                <Loader2 size={12} className="animate-spin" aria-hidden="true" />
                {t('helpPage.list.refreshing')}
              </span>
            ) : null}
          </div>

          {showInitialLoading ? (
            <div className="mt-3 space-y-3" aria-busy="true" aria-live="polite">
              <p className="flex items-center gap-2 text-xs text-ink-600">
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                {t('helpPage.list.loading')}
              </p>
              {[0, 1].map((item) => (
                <div key={item} className="glass-card h-52 animate-pulse" />
              ))}
            </div>
          ) : listError && requests.length === 0 ? (
            <div
              role="alert"
              className="mt-3 rounded-2xl border border-rose-600/30 bg-rose-600/10 p-5 text-sm text-rose-900"
            >
              <p className="flex items-center gap-2 font-display text-base font-bold">
                <TriangleAlert size={18} className="shrink-0 text-rose-700" aria-hidden="true" />
                {t('helpPage.list.errorTitle')}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-rose-800/85">
                {t('helpPage.list.errorText')}
              </p>
              <button
                type="button"
                onClick={refreshList}
                className="btn btn-secondary mt-3 min-h-[44px] px-4 py-2 text-xs"
              >
                <RefreshCw size={14} aria-hidden="true" />
                {t('helpPage.list.retry')}
              </button>
            </div>
          ) : requests.length === 0 ? (
            <div className="glass-card mt-3 p-6 text-center sm:p-10">
              <span className="icon-tile mx-auto border-violet-600/25 bg-violet-600/10 text-violet-700">
                <ClipboardList size={20} aria-hidden="true" />
              </span>
              <p className="mt-3 font-display text-lg font-bold text-ink-950">
                {statusFilter === 'all'
                  ? t('helpPage.list.emptyTitle')
                  : t('helpPage.list.emptyFilteredTitle')}
              </p>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-ink-600">
                {statusFilter === 'all'
                  ? t('helpPage.list.emptyText')
                  : t('helpPage.list.emptyFilteredText')}
              </p>
              {statusFilter !== 'all' ? (
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className="btn btn-secondary mt-4 min-h-[44px] px-4 py-2 text-xs"
                >
                  <X size={14} aria-hidden="true" />
                  {t('helpPage.list.clearFilter')}
                </button>
              ) : null}
            </div>
          ) : (
            <div className="mt-3 space-y-3.5" aria-busy={listRefreshing}>
              {listError ? (
                <p role="alert" className="rounded-xl border border-amber-600/25 bg-amber-600/[0.07] px-3 py-2 text-[11px] text-amber-800/90">
                  {t('helpPage.list.staleError')}
                </p>
              ) : null}
              {requests.map((item) => (
                <RequestCard
                  key={item.id}
                  item={item}
                  t={t}
                  language={language}
                  onStatusChange={handleStatusChange}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="mt-8 flex flex-col gap-2 min-[420px]:flex-row">
        <Link to="/guide#helplines" className="btn btn-secondary w-full px-4 text-sm min-[420px]:w-auto">
          {t('helpPage.footerHelplines')}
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
