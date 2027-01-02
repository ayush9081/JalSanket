import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CheckCircle2,
  Clock3,
  ImagePlus,
  Info,
  LocateFixed,
  Loader2,
  MapPin,
  RefreshCw,
  Send,
  Trash2,
  TriangleAlert,
  XCircle,
} from 'lucide-react'
import api, { resolveMediaUrl } from '../api/client'
import PlaceAutocomplete from '../components/location/PlaceAutocomplete'
import MapView from '../components/map/MapView'
import InfoDisclosureChip from '../components/ui/InfoDisclosureChip'
import { locationAreaName } from '../config/locations'
import { REPORT_STATUS_TONES, SEVERITY_TONES } from '../config/mapStyles'
import { useLanguage } from '../context/LanguageContext'
import { useLocation } from '../context/LocationContext'
import { extractApiError } from '../utils/apiError'
import { formatCoordinates, formatDateTime, formatRelative } from '../utils/format'
import { placeShortLabel } from '../utils/places'

const CATEGORIES = ['waterlogging', 'rising_water', 'flooded_road', 'blocked_route', 'other']
const SEVERITIES = ['low', 'moderate', 'high']
const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_PHOTO_BYTES = 5 * 1024 * 1024
const PIN_COLOR = '#E11D48'

const STATUS_ICONS = {
  unverified: Clock3,
  verified: CheckCircle2,
  rejected: XCircle,
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('read-failed'))
    reader.readAsDataURL(file)
  })
}

export default function ReportPage() {
  const { t, language } = useLanguage()
  const { activeLocation } = useLocation()

  const initialPin = useMemo(
    () => ({
      lat: Number(activeLocation.lat),
      lng: Number(activeLocation.lng),
    }),
    [activeLocation.lat, activeLocation.lng],
  )

  // ---- Form state ---------------------------------------------------------
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('')
  const [severity, setSeverity] = useState('moderate')
  const [description, setDescription] = useState('')
  const [areaName, setAreaName] = useState(() => locationAreaName(activeLocation))
  const areaTouchedRef = useRef(false)
  const [pin, setPin] = useState(initialPin)
  const latestPinRef = useRef(initialPin)
  const [mapCenter, setMapCenter] = useState(initialPin)
  const [recenterToken, setRecenterToken] = useState(0)
  const [photo, setPhoto] = useState(null)
  const [photoError, setPhotoError] = useState('')
  const [readingPhoto, setReadingPhoto] = useState(false)
  const [geoStatus, setGeoStatus] = useState('idle')
  const [errors, setErrors] = useState({})
  const [submitStage, setSubmitStage] = useState(null) // null | 'photo' | 'report'
  const [submitError, setSubmitError] = useState('')
  const [success, setSuccess] = useState(null)

  // ---- My reports state ---------------------------------------------------
  const [myReports, setMyReports] = useState([])
  const [myLoading, setMyLoading] = useState(true)
  const [myRefreshing, setMyRefreshing] = useState(false)
  const [myError, setMyError] = useState(false)

  const submitting = submitStage !== null

  const loadMyReports = useCallback(async ({ initial = false } = {}) => {
    if (initial) setMyLoading(true)
    else setMyRefreshing(true)
    setMyError(false)
    try {
      const { data } = await api.get('/reports/my', { params: { limit: 50 } })
      setMyReports(Array.isArray(data) ? data : [])
    } catch {
      setMyError(true)
    } finally {
      setMyLoading(false)
      setMyRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadMyReports({ initial: true })
  }, [loadMyReports])

  const pinMarker = useMemo(
    () => [
      {
        key: 'report-pin',
        kind: 'pin',
        id: 'pin',
        lat: pin.lat,
        lng: pin.lng,
        color: PIN_COLOR,
        size: 34,
        pulse: true,
        title: t('reportPage.form.locationLabel'),
      },
    ],
    [pin.lat, pin.lng, t],
  )

  const movePin = (lat, lng, { areaLabel, recenter = false, resolveArea = false } = {}) => {
    const nextLat = Number(Number(lat).toFixed(5))
    const nextLng = Number(Number(lng).toFixed(5))
    latestPinRef.current = { lat: nextLat, lng: nextLng }
    setPin({ lat: nextLat, lng: nextLng })
    if (!areaTouchedRef.current) {
      setAreaName(areaLabel || formatCoordinates(nextLat, nextLng))
    }
    if (recenter) {
      setMapCenter({ lat: nextLat, lng: nextLng })
      setRecenterToken((value) => value + 1)
    }
    if (resolveArea && !areaTouchedRef.current) {
      api
        .get('/places/reverse', { params: { lat: nextLat, lng: nextLng } })
        .then(({ data }) => {
          if (areaTouchedRef.current) return
          const current = latestPinRef.current
          if (current.lat !== nextLat || current.lng !== nextLng) return
          const resolved = placeShortLabel(data?.place, 120)
          if (resolved) setAreaName(resolved)
        })
        .catch(() => {})
    }
  }

  const handleMapClick = ({ lat, lng }) => {
    setGeoStatus('idle')
    movePin(lat, lng, { resolveArea: true })
  }

  const handleAreaSelect = (place) => {
    const lat = Number(place?.lat)
    const lng = Number(place?.lng)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return
    areaTouchedRef.current = true
    clearFieldError('area')
    movePin(lat, lng, { areaLabel: placeShortLabel(place, 140), recenter: true })
    setGeoStatus('idle')
  }

  const handleUseMyLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoStatus('unavailable')
      return
    }
    setGeoStatus('requesting')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude)
        const lng = Number(position.coords.longitude)
        movePin(lat, lng, {
          recenter: true,
          resolveArea: true,
        })
        setGeoStatus('set')
      },
      (error) => {
        if (error && error.code === 1) setGeoStatus('denied')
        else if (error && error.code === 3) setGeoStatus('timeout')
        else setGeoStatus('unavailable')
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    )
  }

  const handleResetLocation = () => {
    setGeoStatus('idle')
    movePin(initialPin.lat, initialPin.lng, {
      areaLabel: locationAreaName(activeLocation),
      recenter: true,
    })
  }

  const handlePhotoChange = async (event) => {
    const file = event.target.files && event.target.files[0]
    event.target.value = ''
    if (!file) return
    setPhotoError('')
    if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
      setPhotoError(t('reportPage.form.photoBadType'))
      return
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError(t('reportPage.form.photoTooLarge'))
      return
    }
    setReadingPhoto(true)
    try {
      const dataUrl = await readFileAsDataUrl(file)
      const comma = dataUrl.indexOf(',')
      if (comma < 0) throw new Error('read-failed')
      setPhoto({
        name: file.name || 'photo.jpg',
        type: file.type,
        size: file.size,
        dataUrl,
        base64: dataUrl.slice(comma + 1),
      })
    } catch {
      setPhotoError(t('reportPage.form.photoReadError'))
    } finally {
      setReadingPhoto(false)
    }
  }

  const handleRemovePhoto = () => {
    setPhoto(null)
    setPhotoError('')
  }

  const clearFieldError = (field) => {
    setErrors((previous) => {
      if (!previous[field]) return previous
      const next = { ...previous }
      delete next[field]
      return next
    })
  }

  const validate = () => {
    const next = {}
    const cleanTitle = title.trim()
    const cleanDescription = description.trim()
    const cleanArea = areaName.trim()
    if (cleanTitle.length < 3) next.title = t('reportPage.form.errors.title')
    else if (cleanTitle.length > 140) next.title = t('reportPage.form.errors.titleLong')
    if (!CATEGORIES.includes(category)) next.category = t('reportPage.form.errors.category')
    if (!SEVERITIES.includes(severity)) next.severity = t('reportPage.form.errors.severity')
    if (cleanDescription.length < 5) next.description = t('reportPage.form.errors.description')
    else if (cleanDescription.length > 2000) next.description = t('reportPage.form.errors.descriptionLong')
    if (cleanArea.length < 2) next.area = t('reportPage.form.errors.area')
    else if (cleanArea.length > 120) next.area = t('reportPage.form.errors.areaLong')
    if (!Number.isFinite(pin.lat) || !Number.isFinite(pin.lng)) {
      next.location = t('reportPage.form.errors.location')
    }
    setErrors(next)
    return {
      valid: Object.keys(next).length === 0,
      payload: {
        title: cleanTitle,
        category,
        severity,
        description: cleanDescription,
        area_name: cleanArea,
        lat: pin.lat,
        lng: pin.lng,
      },
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submitting) return
    setSubmitError('')
    setSuccess(null)
    const { valid, payload } = validate()
    if (!valid) return

    let stage = 'photo'
    setSubmitStage('photo')
    try {
      let photoUrl = null
      if (photo) {
        const { data } = await api.post('/reports/photo', {
          filename: photo.name,
          content_type: photo.type,
          data: photo.base64,
        })
        photoUrl = data.photo_url
      }
      stage = 'report'
      setSubmitStage('report')
      const { data: created } = await api.post('/reports', {
        ...payload,
        photo_url: photoUrl,
      })
      setSuccess({ id: created.id, title: created.title })
      setMyReports((previous) => [created, ...previous.filter((item) => item.id !== created.id)])
      // Reset the form for a possible second report but keep the map pin.
      setTitle('')
      setCategory('')
      setSeverity('moderate')
      setDescription('')
      setPhoto(null)
      setPhotoError('')
      setErrors({})
      loadMyReports()
    } catch (error) {
      const wasPhotoStage = stage === 'photo'
      const fallback = wasPhotoStage
        ? t('reportPage.form.errors.photoFailed')
        : t('reportPage.form.errors.submit')
      setSubmitError(
        wasPhotoStage && error?.response
          ? fallback
          : extractApiError(error, fallback).message || fallback,
      )
    } finally {
      setSubmitStage(null)
    }
  }

  const geoMessage = (() => {
    if (geoStatus === 'idle') return null
    const keys = {
      requesting: 'reportPage.form.locating',
      set: 'reportPage.form.locationSet',
      denied: 'reportPage.form.locationDenied',
      timeout: 'reportPage.form.locationTimeout',
      unavailable: 'reportPage.form.locationUnavailable',
    }
    return {
      key: geoStatus,
      text: t(keys[geoStatus] || keys.unavailable),
      tone:
        geoStatus === 'set'
          ? 'border-emerald-600/30 bg-emerald-600/10 text-emerald-800'
          : geoStatus === 'requesting'
            ? 'border-ink-950/10 bg-white/70 text-ink-700'
            : 'border-amber-600/30 bg-amber-600/10 text-amber-800',
    }
  })()

  return (
    <div className="section-shell py-4 sm:py-8 lg:py-9">
      <nav
        aria-label={t('map.breadcrumbLabel')}
        className="mb-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-600 sm:mb-3"
      >
        <Link
          to="/dashboard"
          className="inline-flex min-h-[44px] items-center rounded px-2 font-medium text-ink-600 transition hover:text-brand-700"
        >
          {t('common.dashboard')}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-semibold text-ink-700">{t('reportPage.title')}</span>
      </nav>

      <div className="max-w-3xl">
        <span className="eyebrow">
          <span className="h-1.5 w-1.5 rounded-full bg-rose-500" aria-hidden="true" />
          {t('reportPage.eyebrow')}
        </span>
        <h1 className="mt-2 font-display text-[22px] font-bold leading-tight tracking-tight text-ink-950 sm:mt-3 sm:text-3xl lg:text-4xl">
          {t('reportPage.title')}
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-700/90 sm:mt-2 sm:text-base">
          {t('reportPage.subtitle')}
        </p>
      </div>

      {/* Honest status notice */}
      <div className="mt-3">
        <InfoDisclosureChip
          label={t('reportPage.noticeChip')}
          details={`${t('reportPage.noticeTitle')}. ${t('reportPage.noticeText')}`}
        />
      </div>

      <div className="mt-2.5 grid gap-4 sm:mt-3 sm:gap-5 lg:grid-cols-[minmax(0,1.06fr)_minmax(0,0.94fr)] lg:items-start">
        {/* ------------------------------------------------------------ Form */}
        <form
          noValidate
          onSubmit={handleSubmit}
          aria-labelledby="report-form-title"
          className="glass-card min-w-0 p-4 sm:p-6"
        >
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink-600">
                {t('reportPage.form.detailsLabel')}
              </p>
              <h2
                id="report-form-title"
                className="mt-1 font-display text-xl font-bold tracking-tight text-ink-950"
              >
                {t('reportPage.form.title')}
              </h2>
            </div>
            <p className="text-[11px] text-ink-600">{t('reportPage.form.requiredNote')}</p>
          </div>

          {success ? (
            <div
              role="status"
              className="mt-4 rounded-2xl border border-emerald-600/35 bg-emerald-600/10 p-4 text-emerald-900"
            >
              <p className="flex items-start gap-2 font-display text-sm font-bold text-emerald-800">
                <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
                {t('reportPage.successTitle')}
              </p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-emerald-900/85">
                {t('reportPage.successText', { title: success.title })}
              </p>
              <div className="mt-3 flex flex-col gap-2 min-[380px]:flex-row">
                <Link to="/timeline" className="btn btn-secondary min-h-[44px] px-3.5 py-2 text-xs">
                  {t('reportPage.successTimeline')}
                </Link>
                <Link to="/map" className="btn btn-ghost min-h-[44px] border border-ink-950/10 px-3.5 py-2 text-xs">
                  {t('reportPage.successMap')}
                </Link>
              </div>
            </div>
          ) : null}

          {/* Title */}
          <div className="mt-4">
            <label htmlFor="report-title" className="field-label">
              {t('reportPage.form.titleLabel')}
            </label>
            <input
              id="report-title"
              type="text"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value)
                clearFieldError('title')
              }}
              placeholder={t('reportPage.form.titlePlaceholder')}
              maxLength={200}
              autoComplete="off"
              aria-invalid={Boolean(errors.title)}
              aria-describedby={errors.title ? 'report-title-error' : 'report-title-hint'}
              className={`input-field ${errors.title ? 'input-field-error' : ''}`}
            />
            {errors.title ? (
              <p id="report-title-error" role="alert" className="field-error">
                <TriangleAlert size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                {errors.title}
              </p>
            ) : (
              <p id="report-title-hint" className="mt-1.5 text-[11px] text-ink-600">
                {t('reportPage.form.titleHint')}
              </p>
            )}
          </div>

          {/* Category + severity */}
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <label htmlFor="report-category" className="field-label">
                {t('reportPage.form.categoryLabel')}
              </label>
              <select
                id="report-category"
                value={category}
                onChange={(event) => {
                  setCategory(event.target.value)
                  clearFieldError('category')
                }}
                aria-invalid={Boolean(errors.category)}
                aria-describedby={errors.category ? 'report-category-error' : 'report-category-hint'}
                className={`input-field cursor-pointer ${category ? '' : 'text-ink-600'} ${
                  errors.category ? 'input-field-error' : ''
                }`}
              >
                <option value="" disabled>
                  {t('reportPage.form.categoryPlaceholder')}
                </option>
                {CATEGORIES.map((key) => (
                  <option key={key} value={key} className="text-ink-950">
                    {t(`reports.category.${key}`)}
                  </option>
                ))}
              </select>
              {errors.category ? (
                <p id="report-category-error" role="alert" className="field-error">
                  <TriangleAlert size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                  {errors.category}
                </p>
              ) : (
                <p id="report-category-hint" className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
                  {t('reportPage.form.categoryHint')}
                </p>
              )}
            </div>

            <div className="min-w-0">
              <span id="report-severity-label" className="field-label">
                {t('reportPage.form.severityLabel')}
              </span>
              <div
                role="group"
                aria-labelledby="report-severity-label"
                className="grid grid-cols-3 gap-1.5"
              >
                {SEVERITIES.map((key) => {
                  const active = severity === key
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setSeverity(key)
                        clearFieldError('severity')
                      }}
                      className={`neu-pill inline-flex min-h-[48px] items-center justify-center rounded-xl border px-2 text-sm font-semibold ${
                        active
                          ? SEVERITY_TONES[key]
                          : 'text-ink-700 hover:text-ink-950'
                      }`}
                    >
                      {t(`reports.severity.${key}`)}
                    </button>
                  )
                })}
              </div>
              {errors.severity ? (
                <p role="alert" className="field-error">
                  <TriangleAlert size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                  {errors.severity}
                </p>
              ) : (
                <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
                  {t('reportPage.form.severityHint')}
                </p>
              )}
            </div>
          </div>

          {/* Description */}
          <div className="mt-4">
            <label htmlFor="report-description" className="field-label">
              {t('reportPage.form.descriptionLabel')}
            </label>
            <textarea
              id="report-description"
              rows={4}
              value={description}
              onChange={(event) => {
                setDescription(event.target.value)
                clearFieldError('description')
              }}
              placeholder={t('reportPage.form.descriptionPlaceholder')}
              maxLength={2200}
              aria-invalid={Boolean(errors.description)}
              aria-describedby={errors.description ? 'report-description-error' : 'report-description-hint'}
              className={`input-field min-h-[120px] resize-y ${errors.description ? 'input-field-error' : ''}`}
            />
            {errors.description ? (
              <p id="report-description-error" role="alert" className="field-error">
                <TriangleAlert size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                {errors.description}
              </p>
            ) : (
              <p id="report-description-hint" className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
                {t('reportPage.form.descriptionHint')}
              </p>
            )}
          </div>

          {/* Area name */}
          <div className="mt-4">
            <label htmlFor="report-area" className="field-label">
              {t('reportPage.form.areaLabel')}
            </label>
            <PlaceAutocomplete
              id="report-area"
              value={areaName}
              onChange={(value) => {
                areaTouchedRef.current = true
                setAreaName(value)
                clearFieldError('area')
              }}
              onSelect={handleAreaSelect}
              getDisplayValue={(place) => placeShortLabel(place, 140)}
              placeholder={t('reportPage.form.areaPlaceholder')}
              maxLength={140}
              ariaInvalid={Boolean(errors.area)}
              ariaDescribedBy={errors.area ? 'report-area-error' : 'report-area-hint'}
              className={errors.area ? 'input-field-error' : ''}
            />
            {errors.area ? (
              <p id="report-area-error" role="alert" className="field-error">
                <TriangleAlert size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                {errors.area}
              </p>
            ) : (
              <p id="report-area-hint" className="mt-1.5 text-[11px] leading-relaxed text-ink-600">
                {t('reportPage.form.areaHint')}
              </p>
            )}
          </div>

          {/* Photo */}
          <div className="mt-4">
            <label htmlFor="report-photo" className="field-label">
              {t('reportPage.form.photoLabel')}
            </label>
            <p className="mb-2 text-[11px] leading-relaxed text-ink-600">
              {t('reportPage.form.photoHint')}
            </p>
            <input
              id="report-photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoChange}
              disabled={readingPhoto || submitting}
              aria-describedby={photoError ? 'report-photo-error' : undefined}
              className="peer sr-only"
            />
            {photo ? (
              <div className="flex flex-col gap-3 rounded-2xl border border-ink-950/10 bg-white/75 p-3 min-[420px]:flex-row min-[420px]:items-center">
                <img
                  src={photo.dataUrl}
                  alt={t('reportPage.form.photoPreviewAlt')}
                  className="h-28 w-full rounded-xl border border-ink-950/10 object-cover min-[420px]:h-20 min-[420px]:w-28"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink-950">{photo.name}</p>
                  <p className="mt-0.5 text-[11px] text-ink-600">
                    {(photo.size / 1024).toFixed(0)} KB · {photo.type.replace('image/', '').toUpperCase()}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <label
                      htmlFor="report-photo"
                      className="inline-flex min-h-[44px] cursor-pointer items-center rounded-xl border border-ink-950/15 bg-white/85 px-3 text-xs font-semibold text-ink-950 transition hover:border-brand-600/50 hover:bg-brand-600/10 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-600/70"
                    >
                      {t('reportPage.form.photoReplace')}
                    </label>
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      disabled={submitting}
                      className="btn btn-danger-soft min-h-[44px] px-3 py-2 text-xs"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      {t('reportPage.form.photoRemove')}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <label
                htmlFor="report-photo"
                className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-xl border border-dashed border-ink-950/15 bg-white/75 px-4 py-2.5 text-sm font-semibold text-ink-900 transition hover:border-brand-600/50 hover:bg-brand-600/[0.07] hover:text-ink-950 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-600/70"
              >
                {readingPhoto ? (
                  <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                ) : (
                  <ImagePlus size={16} aria-hidden="true" />
                )}
                {t('reportPage.form.photoChoose')}
              </label>
            )}
            {photoError ? (
              <p id="report-photo-error" role="alert" className="field-error">
                <TriangleAlert size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                {photoError}
              </p>
            ) : null}
          </div>

          {/* Location picker */}
          <div className="mt-5">
            <span className="field-label flex items-center gap-1.5">
              <MapPin size={15} className="text-rose-700" aria-hidden="true" />
              {t('reportPage.form.locationLabel')}
            </span>
            <p className="mb-2.5 text-[11px] leading-relaxed text-ink-600">
              {t('reportPage.form.locationHint')}
            </p>
            <div className="relative isolate z-0 h-[260px] overflow-hidden rounded-2xl border border-brand-500/20 bg-paper-light shadow-card-deep sm:h-[300px]">
              <MapView
                center={mapCenter}
                zoom={14}
                markers={pinMarker}
                onMapClick={handleMapClick}
                recenterToken={recenterToken}
                scrollWheelZoom={false}
                ariaLabel={t('reportPage.form.mapAria')}
              />
            </div>
            <div className="mt-2.5 grid gap-2 grid-cols-1 min-[420px]:grid-cols-2">
              <button
                type="button"
                onClick={handleUseMyLocation}
                disabled={geoStatus === 'requesting'}
                className="btn btn-secondary min-h-[44px] w-full px-3 py-2 text-xs sm:text-sm"
              >
                {geoStatus === 'requesting' ? (
                  <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                ) : (
                  <LocateFixed size={15} aria-hidden="true" />
                )}
                {geoStatus === 'requesting'
                  ? t('reportPage.form.locating')
                  : t('reportPage.form.useMyLocation')}
              </button>
              <button
                type="button"
                onClick={handleResetLocation}
                className="btn btn-ghost min-h-[44px] w-full border border-ink-950/10 px-3 py-2 text-xs sm:text-sm"
              >
                <MapPin size={15} aria-hidden="true" />
                {t('reportPage.form.resetLocation')}
              </button>
            </div>
            <p className="mt-2 text-[11px] font-medium text-ink-600">
              {t('reportPage.form.pinCoords', { coords: formatCoordinates(pin.lat, pin.lng) })}
            </p>
            {errors.location ? (
              <p role="alert" className="field-error">
                <TriangleAlert size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                {errors.location}
              </p>
            ) : null}
            {geoMessage ? (
              <p
                role="status"
                className={`mt-2 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs leading-relaxed ${geoMessage.tone}`}
              >
                {geoMessage.key === 'set' ? (
                  <CheckCircle2 size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                ) : geoMessage.key === 'requesting' ? (
                  <Loader2 size={14} className="mt-0.5 shrink-0 animate-spin" aria-hidden="true" />
                ) : (
                  <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                )}
                <span>{geoMessage.text}</span>
              </p>
            ) : null}
          </div>

          {submitError ? (
            <p
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-rose-600/35 bg-rose-600/10 px-3 py-2.5 text-xs leading-relaxed text-rose-800"
            >
              <TriangleAlert size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{submitError}</span>
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitting || readingPhoto}
            className="btn btn-primary mt-5 w-full px-5 text-sm sm:w-auto sm:min-w-[220px]"
          >
            {submitting ? (
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <Send size={16} aria-hidden="true" />
            )}
            {submitting ? t('reportPage.form.submitting') : t('reportPage.form.submit')}
          </button>
        </form>

        {/* ---------------------------------------------------- My reports */}
        <section
          id="my-reports"
          aria-labelledby="my-reports-title"
          className="glass-card min-w-0 p-4 sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink-600">
                {t('reportPage.myReports.eyebrow')}
              </p>
              <h2
                id="my-reports-title"
                className="mt-1 font-display text-xl font-bold tracking-tight text-ink-950"
              >
                {t('reportPage.myReports.title')}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => loadMyReports()}
              disabled={myRefreshing || myLoading}
              className="btn btn-secondary min-h-[44px] shrink-0 px-3.5 py-2 text-xs"
            >
              <RefreshCw
                size={14}
                className={myRefreshing || myLoading ? 'animate-spin' : undefined}
                aria-hidden="true"
              />
              {myRefreshing ? t('reportPage.myReports.refreshing') : t('reportPage.myReports.refresh')}
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-ink-600">
            {t('reportPage.myReports.subtitle')}
          </p>

          <div className="mt-3 flex items-start gap-2 rounded-xl border border-ink-950/10 bg-white/70 px-3 py-2 text-[11px] leading-relaxed text-ink-600">
            <Info size={14} className="mt-0.5 shrink-0 text-ink-700" aria-hidden="true" />
            <span>
              <span className="font-semibold text-ink-700">{t('reports.status.unverified')}:</span>{' '}
              {t('reportPage.myReports.statusNote.unverified')}{' '}
              <span className="font-semibold text-ink-700">{t('reports.status.verified')}:</span>{' '}
              {t('reportPage.myReports.statusNote.verified')}{' '}
              <span className="font-semibold text-ink-700">{t('reports.status.rejected')}:</span>{' '}
              {t('reportPage.myReports.statusNote.rejected')}
            </span>
          </div>

          {myLoading ? (
            <div className="mt-4 space-y-3" aria-busy="true" aria-live="polite">
              <p className="flex items-center gap-2 text-xs text-ink-600">
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                {t('reportPage.myReports.loading')}
              </p>
              {[0, 1].map((item) => (
                <div
                  key={item}
                  className="h-24 animate-pulse rounded-2xl border border-ink-950/[0.07] bg-white/75"
                />
              ))}
            </div>
          ) : myError ? (
            <div
              role="alert"
              className="mt-4 rounded-2xl border border-rose-600/30 bg-rose-600/10 p-4 text-sm text-rose-900"
            >
              <p className="flex items-center gap-2 font-display font-bold">
                <TriangleAlert size={16} className="shrink-0 text-rose-700" aria-hidden="true" />
                {t('reportPage.myReports.errorTitle')}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-rose-800/85">
                {t('reportPage.myReports.errorText')}
              </p>
              <button
                type="button"
                onClick={() => loadMyReports({ initial: myReports.length === 0 })}
                className="btn btn-secondary mt-3 min-h-[44px] px-4 py-2 text-xs"
              >
                <RefreshCw size={14} aria-hidden="true" />
                {t('reportPage.myReports.retry')}
              </button>
            </div>
          ) : myReports.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-ink-950/15 bg-white/65 p-5 text-center">
              <span className="icon-tile mx-auto border-brand-600/25 bg-brand-600/10 text-brand-700">
                <MapPin size={19} aria-hidden="true" />
              </span>
              <p className="mt-3 font-display text-base font-bold text-ink-950">
                {t('reportPage.myReports.emptyTitle')}
              </p>
              <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-ink-600">
                {t('reportPage.myReports.emptyText')}
              </p>
            </div>
          ) : (
            <>
              <p className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-ink-600">
                {t('reportPage.myReports.count', { count: myReports.length })}
              </p>
              <ul className="mt-2 space-y-3">
                {myReports.map((report) => {
                  const status = report.status || 'unverified'
                  const StatusIcon = STATUS_ICONS[status] || Clock3
                  const date = formatDateTime(report.created_at, language)
                  const relative = formatRelative(report.created_at, t)
                  return (
                    <li key={report.id}>
                      <article className="rounded-2xl border border-ink-950/10 bg-white/75 p-3.5 sm:p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <h3 className="min-w-0 flex-1 break-words text-sm font-bold leading-snug text-ink-950">
                            {report.title}
                          </h3>
                          <span
                            data-status={status}
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                              REPORT_STATUS_TONES[status] || REPORT_STATUS_TONES.unverified
                            }`}
                          >
                            <StatusIcon size={11} aria-hidden="true" />
                            {t(`reports.status.${status}`)}
                          </span>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full border border-ink-950/15 bg-[rgba(251,250,247,0.92)] px-2 py-0.5 text-[10px] font-semibold text-ink-800">
                            {t(`reports.category.${report.category || 'other'}`)}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                              SEVERITY_TONES[report.severity] || SEVERITY_TONES.moderate
                            }`}
                          >
                            {t(`reports.severity.${report.severity || 'moderate'}`)}
                          </span>
                        </div>

                        {report.description ? (
                          <p className="mt-2 break-words text-xs leading-relaxed text-ink-700">
                            {report.description}
                          </p>
                        ) : null}

                        {report.photo_url ? (
                          <a
                            href={resolveMediaUrl(report.photo_url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={t('reportPage.myReports.viewPhoto')}
                            className="mt-3 block w-fit overflow-hidden rounded-xl border border-ink-950/10 transition hover:border-brand-600/50"
                          >
                            <img
                              src={resolveMediaUrl(report.photo_url)}
                              alt={t('reportPage.myReports.photoAlt', { title: report.title })}
                              loading="lazy"
                              className="h-24 w-36 object-cover"
                            />
                          </a>
                        ) : null}

                        <dl className="mt-3 grid grid-cols-1 gap-1.5 text-[11px] min-[380px]:grid-cols-2">
                          <div className="rounded-xl border border-ink-950/[0.08] bg-white/65 px-2.5 py-1.5">
                            <dt className="text-[10px] uppercase tracking-wider text-ink-600">
                              {t('reportPage.form.areaLabel')}
                            </dt>
                            <dd className="mt-0.5 truncate font-semibold text-ink-900">
                              {report.area_name}
                            </dd>
                          </div>
                          <div className="rounded-xl border border-ink-950/[0.08] bg-white/65 px-2.5 py-1.5">
                            <dt className="text-[10px] uppercase tracking-wider text-ink-600">
                              {t('reportPage.myReports.submittedLabel')}
                            </dt>
                            <dd className="mt-0.5 font-semibold text-ink-900">
                              {date}
                              <span className="block text-[10px] font-normal text-ink-600">
                                {relative}
                              </span>
                            </dd>
                          </div>
                        </dl>
                        <p className="mt-2 text-[11px] leading-relaxed text-ink-600">
                          {t(`reportPage.myReports.statusNote.${status}`)}
                        </p>
                      </article>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
