import { useEffect, useId, useRef, useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  Loader2,
  LocateFixed,
  MapPin,
  Save,
  Search,
  Star,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react'
import api from '../../api/client'
import {
  PRESET_LOCATIONS,
  locationAreaName,
  locationDisplayLabel,
} from '../../config/locations'
import { useLanguage } from '../../context/LanguageContext'
import { useLocation } from '../../context/LocationContext'
import { formatCoordinates } from '../../utils/format'

const MAX_SAVED = 20

/**
 * Location selector shared by the dashboard, flood map and shelter locator:
 * presets, saved locations, place search, optional device GPS and saving.
 */
export default function LocationBar({ compact = false, className = '' }) {
  const { t } = useLanguage()
  const {
    activeLocation,
    savedLocations,
    savedLoading,
    savedError,
    gpsState,
    selectPreset,
    selectSavedLocation,
    selectSearchPlace,
    requestGps,
    clearGpsState,
    saveLocation,
    removeSavedLocation,
    makePrimarySaved,
  } = useLocation()

  const uid = useId()
  const selectId = `${uid}-select`
  const searchInputRef = useRef(null)
  const saveInputRef = useRef(null)

  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [searchResults, setSearchResults] = useState(null)
  const [searchError, setSearchError] = useState('')

  const [saveOpen, setSaveOpen] = useState(false)
  const [saveLabel, setSaveLabel] = useState('')
  const [makePrimary, setMakePrimary] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saveSuccess, setSaveSuccess] = useState('')

  const [busy, setBusy] = useState('')
  const [savedActionError, setSavedActionError] = useState('')

  const activeLabel = locationDisplayLabel(activeLocation, t)
  const lat = Number(activeLocation.lat)
  const lng = Number(activeLocation.lng)

  const patnaPresets = PRESET_LOCATIONS.filter((preset) => preset.local)
  const cityPresets = PRESET_LOCATIONS.filter((preset) => !preset.local)

  let selectValue = 'preset:patna'
  if (activeLocation.kind === 'preset') selectValue = `preset:${activeLocation.id}`
  else if (activeLocation.kind === 'saved') selectValue = `saved:${activeLocation.id}`
  else if (activeLocation.kind === 'gps') selectValue = 'gps'
  else if (activeLocation.kind === 'search') selectValue = 'search'

  // Auto-hide the saved confirmation after a few seconds.
  useEffect(() => {
    if (!saveSuccess) return undefined
    const timer = window.setTimeout(() => setSaveSuccess(''), 5000)
    return () => window.clearTimeout(timer)
  }, [saveSuccess])

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus()
  }, [searchOpen])

  useEffect(() => {
    if (saveOpen) saveInputRef.current?.focus()
  }, [saveOpen])

  const closePanels = () => {
    setSearchOpen(false)
    setSaveOpen(false)
  }

  const handleSelect = (event) => {
    const value = event.target.value
    setSaveSuccess('')
    if (value.startsWith('preset:')) {
      selectPreset(value.slice('preset:'.length))
      closePanels()
    } else if (value.startsWith('saved:')) {
      const saved = savedLocations.find((item) => item.id === Number(value.slice('saved:'.length)))
      if (saved) {
        selectSavedLocation(saved)
        closePanels()
      }
    }
  }

  const handleGps = async () => {
    setSaveSuccess('')
    const result = await requestGps()
    if (result) closePanels()
  }

  const toggleSearch = () => {
    setSaveOpen(false)
    setSearchOpen((open) => !open)
    setSearchError('')
  }

  const toggleSave = () => {
    setSearchOpen(false)
    setSaveOpen((open) => !open)
    setSaveError('')
  }

  const handleSearch = async (event) => {
    event.preventDefault()
    const cleaned = query.trim()
    if (cleaned.length < 2) {
      setSearchError(t('location.search.tooShort'))
      setSearchResults(null)
      return
    }
    setSearching(true)
    setSearchError('')
    try {
      const { data } = await api.get('/weather/geocode', { params: { q: cleaned } })
      setSearchResults(Array.isArray(data?.results) ? data.results : [])
    } catch (error) {
      const detail = error?.response?.data?.detail
      setSearchError(typeof detail === 'string' && detail ? detail : t('location.search.error'))
      setSearchResults(null)
    } finally {
      setSearching(false)
    }
  }

  const handleChoosePlace = (place) => {
    selectSearchPlace(place)
    setSearchOpen(false)
    setSearchResults(null)
    setQuery('')
    setSearchError('')
  }

  const handleSave = async (event) => {
    event.preventDefault()
    const label = saveLabel.trim()
    if (!label) {
      setSaveError(t('location.bar.labelRequired'))
      return
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setSaveError(t('location.bar.savedError'))
      return
    }
    setSaving(true)
    setSaveError('')
    try {
      const created = await saveLocation({
        label,
        areaName: locationAreaName(activeLocation),
        lat,
        lng,
        isPrimary: makePrimary || savedLocations.length === 0,
      })
      setSaveOpen(false)
      setSaveLabel('')
      setMakePrimary(false)
      setSaveSuccess(t('location.bar.savedSuccess', { label: created.label }))
    } catch (error) {
      const detail = error?.response?.data?.detail
      setSaveError(typeof detail === 'string' && detail ? detail : t('location.bar.savedError'))
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteSaved = async (saved) => {
    const confirmed = window.confirm(t('location.bar.deleteConfirm', { label: saved.label }))
    if (!confirmed) return
    setBusy(`delete:${saved.id}`)
    setSavedActionError('')
    try {
      await removeSavedLocation(saved.id)
    } catch {
      setSavedActionError(t('location.bar.deleteError'))
    } finally {
      setBusy('')
    }
  }

  const handleMakePrimary = async (saved) => {
    setBusy(`primary:${saved.id}`)
    setSavedActionError('')
    try {
      await makePrimarySaved(saved.id)
    } catch {
      setSavedActionError(t('location.bar.primaryError'))
    } finally {
      setBusy('')
    }
  }

  const gpsBusy = gpsState.status === 'requesting'
  const gpsMessageKey =
    gpsState.status === 'denied'
      ? 'location.gps.denied'
      : gpsState.status === 'timeout'
        ? 'location.gps.timeout'
        : gpsState.status === 'unavailable'
          ? 'location.gps.unavailable'
          : gpsState.status === 'granted'
            ? 'location.gps.ready'
            : null
  const gpsIsError = gpsMessageKey && gpsState.status !== 'granted'

  return (
    <section
      aria-labelledby={`${uid}-title`}
      data-testid="location-bar"
      className={`glass-card relative p-4 sm:p-5 ${className}`}
    >
      <div className="flex flex-col gap-1">
        <p
          id={`${uid}-title`}
          className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-ink-600"
        >
          <MapPin size={13} className="text-brand-700" aria-hidden="true" />
          {t('location.bar.eyebrow')}
        </p>
        <p
          data-testid="location-active-label"
          className="font-display text-lg font-bold leading-snug text-ink-950 sm:text-xl"
        >
          {activeLabel}
        </p>
        {Number.isFinite(lat) && Number.isFinite(lng) ? (
          <p className="text-[11px] font-medium text-ink-600">
            {formatCoordinates(lat, lng)}
            {activeLocation.kind === 'gps' ? ` · ${t('location.kind.gps')}` : ''}
          </p>
        ) : null}
      </div>

      {/* Selector */}
      <div className="relative mt-3">
        <label htmlFor={selectId} className="sr-only">
          {t('location.bar.selectLabel')}
        </label>
        <select
          id={selectId}
          value={selectValue}
          onChange={handleSelect}
          className="input-field min-h-[44px] cursor-pointer appearance-none py-2 pr-10 text-sm font-semibold"
        >
          {activeLocation.kind === 'gps' ? (
            <option value="gps">{t('location.myLocation')}</option>
          ) : null}
          {activeLocation.kind === 'search' ? (
            <option value="search">{activeLocation.label || activeLocation.areaName}</option>
          ) : null}
          {savedLocations.length > 0 ? (
            <optgroup label={t('location.bar.groupSaved')}>
              {savedLocations.map((saved) => (
                <option key={saved.id} value={`saved:${saved.id}`}>
                  {saved.is_primary ? '★ ' : ''}
                  {saved.label} — {saved.area_name}
                </option>
              ))}
            </optgroup>
          ) : null}
          <optgroup label={t('location.bar.groupPatna')}>
            {patnaPresets.map((preset) => (
              <option key={preset.id} value={`preset:${preset.id}`}>
                {t(`location.presets.${preset.id}`)}
              </option>
            ))}
          </optgroup>
          <optgroup label={t('location.bar.groupCities')}>
            {cityPresets.map((preset) => (
              <option key={preset.id} value={`preset:${preset.id}`}>
                {t(`location.presets.${preset.id}`)}
              </option>
            ))}
          </optgroup>
        </select>
        <ChevronDown
          size={16}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-600"
          aria-hidden="true"
        />
      </div>

      {/* Actions */}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleGps}
          disabled={gpsBusy}
          className="btn btn-secondary col-span-2 min-h-[44px] px-3 py-2 text-sm"
        >
          {gpsBusy ? (
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          ) : (
            <LocateFixed size={16} aria-hidden="true" />
          )}
          {gpsBusy ? t('location.bar.gpsRequesting') : t('location.bar.gps')}
        </button>
        <button
          type="button"
          onClick={toggleSearch}
          aria-expanded={searchOpen}
          aria-controls={`${uid}-search`}
          className={`btn min-h-[44px] border px-3 py-2 text-sm ${
            searchOpen
              ? 'border-brand-600/50 bg-brand-600/10 text-brand-800'
              : 'border-ink-950/10 bg-white/80 text-ink-900 hover:border-brand-600/40 hover:text-ink-950'
          }`}
        >
          <Search size={15} aria-hidden="true" />
          {t('location.bar.search')}
        </button>
        <button
          type="button"
          onClick={toggleSave}
          aria-expanded={saveOpen}
          aria-controls={`${uid}-save`}
          disabled={savedLocations.length >= MAX_SAVED && !saveOpen}
          className={`btn min-h-[44px] border px-3 py-2 text-sm ${
            saveOpen
              ? 'border-brand-600/50 bg-brand-600/10 text-brand-800'
              : 'border-ink-950/10 bg-white/80 text-ink-900 hover:border-brand-600/40 hover:text-ink-950'
          }`}
        >
          <Save size={15} aria-hidden="true" />
          {t('location.bar.save')}
        </button>
      </div>

      {/* GPS status */}
      {gpsMessageKey ? (
        <div
          role="status"
          className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs leading-relaxed ${
            gpsIsError
              ? 'border-amber-600/30 bg-amber-600/10 text-amber-800'
              : 'border-emerald-600/30 bg-emerald-600/10 text-emerald-800'
          }`}
        >
          {gpsIsError ? (
            <TriangleAlert size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          )}
          <span className="min-w-0 flex-1">{t(gpsMessageKey)}</span>
          <button
            type="button"
            onClick={clearGpsState}
            aria-label={t('location.dismiss')}
            className="-m-2 inline-flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-current opacity-80 transition hover:bg-ink-950/[0.06] hover:opacity-100"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {saveSuccess ? (
        <p
          role="status"
          className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-600/30 bg-emerald-600/10 px-3 py-2 text-xs font-medium leading-relaxed text-emerald-800"
        >
          <CheckCircle2 size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{saveSuccess}</span>
        </p>
      ) : null}

      {/* Place search panel */}
      {searchOpen ? (
        <div id={`${uid}-search`} className="mt-3 rounded-2xl border border-ink-950/10 bg-white/75 p-3">
          <form onSubmit={handleSearch} className="flex flex-col gap-2 min-[380px]:flex-row">
            <label htmlFor={`${uid}-query`} className="sr-only">
              {t('location.search.title')}
            </label>
            <input
              ref={searchInputRef}
              id={`${uid}-query`}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('location.search.placeholder')}
              autoComplete="off"
              maxLength={80}
              className="input-field min-h-[44px] flex-1 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={searching}
              className="btn btn-primary min-h-[44px] shrink-0 px-4 py-2 text-sm"
            >
              {searching ? (
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              ) : (
                <Search size={15} aria-hidden="true" />
              )}
              {searching ? t('location.search.searching') : t('location.search.submit')}
            </button>
          </form>

          {searchError ? (
            <p role="alert" className="mt-2 text-xs leading-relaxed text-amber-800">
              {searchError}
            </p>
          ) : null}

          {searchResults && searchResults.length > 0 ? (
            <div className="mt-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-600">
                {t('location.search.results')}
              </p>
              <ul className="mt-1.5 space-y-1.5">
                {searchResults.map((place) => (
                  <li key={`${place.lat},${place.lng},${place.label}`}>
                    <button
                      type="button"
                      onClick={() => handleChoosePlace(place)}
                      aria-label={t('location.search.choose', { place: place.label })}
                      className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl border border-ink-950/10 bg-white/75 px-3 py-2 text-left transition hover:border-brand-600/40 hover:bg-brand-600/[0.07]"
                    >
                      <MapPin size={15} className="shrink-0 text-brand-700" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink-950">
                          {place.name}
                        </span>
                        <span className="block truncate text-[11px] text-ink-600">
                          {[place.region, place.country].filter(Boolean).join(', ') || place.label}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {searchResults && searchResults.length === 0 && !searchError ? (
            <p className="mt-2 text-xs leading-relaxed text-ink-600">
              {t('location.search.empty')}
            </p>
          ) : null}

          <p className="mt-2 text-[11px] leading-relaxed text-ink-600">
            {t('location.search.note')}
          </p>
        </div>
      ) : null}

      {/* Save panel */}
      {saveOpen ? (
        <form
          id={`${uid}-save`}
          onSubmit={handleSave}
          className="mt-3 rounded-2xl border border-ink-950/10 bg-white/75 p-3"
        >
          <p className="text-xs font-semibold text-ink-900">
            {t('location.bar.saveFor', { label: activeLabel })}
          </p>
          <label htmlFor={`${uid}-label`} className="mt-2 block text-[11px] font-medium text-ink-600">
            {t('location.bar.saveLabel')}
          </label>
          <input
            ref={saveInputRef}
            id={`${uid}-label`}
            type="text"
            value={saveLabel}
            onChange={(event) => setSaveLabel(event.target.value)}
            placeholder={t('location.bar.saveLabelPlaceholder')}
            maxLength={40}
            autoComplete="off"
            className="input-field mt-1 min-h-[44px] py-2 text-sm"
          />
          <label className="mt-2 flex min-h-[44px] cursor-pointer items-center gap-2.5 text-xs text-ink-700">
            <input
              type="checkbox"
              checked={makePrimary || savedLocations.length === 0}
              disabled={savedLocations.length === 0}
              onChange={(event) => setMakePrimary(event.target.checked)}
              className="h-4 w-4 rounded border-ink-950/15 bg-paper-light accent-brand-600"
            />
            <span>
              {savedLocations.length === 0
                ? t('location.bar.firstIsPrimary')
                : t('location.bar.savePrimary')}
            </span>
          </label>
          {saveError ? (
            <p role="alert" className="mt-1 text-xs leading-relaxed text-rose-700">
              {saveError}
            </p>
          ) : null}
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="submit" disabled={saving} className="btn btn-primary min-h-[44px] px-3 py-2 text-sm">
              {saving ? (
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              ) : (
                <Save size={15} aria-hidden="true" />
              )}
              {saving ? t('location.bar.saving') : t('location.bar.saveSubmit')}
            </button>
            <button
              type="button"
              onClick={() => {
                setSaveOpen(false)
                setSaveError('')
              }}
              className="btn btn-ghost min-h-[44px] border border-ink-950/10 px-3 py-2 text-sm"
            >
              {t('location.bar.cancel')}
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-ink-600">
            {t('location.bar.savedLimitNote', { count: savedLocations.length, max: MAX_SAVED })}
          </p>
        </form>
      ) : null}

      {/* Saved location chips */}
      {!compact && savedLocations.length > 0 ? (
        <div className="mt-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-600">
            {t('location.bar.savedTitle')}
          </p>
          <ul className="mt-1.5 flex flex-wrap gap-2">
            {savedLocations.map((saved) => {
              const isActive = activeLocation.kind === 'saved' && activeLocation.id === saved.id
              return (
                <li
                  key={saved.id}
                  className={`inline-flex max-w-full items-center overflow-hidden rounded-xl border ${
                    isActive
                      ? 'border-brand-600/50 bg-brand-600/10'
                      : 'border-ink-950/10 bg-white/80'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectSavedLocation(saved)}
                    aria-pressed={isActive}
                    className="inline-flex min-h-[44px] min-w-0 items-center gap-1.5 px-3 text-xs font-semibold text-ink-950 transition hover:text-ink-950"
                  >
                    {saved.is_primary ? (
                      <Star size={13} className="shrink-0 fill-amber-700 text-amber-700" aria-hidden="true" />
                    ) : (
                      <MapPin size={13} className="shrink-0 text-ink-600" aria-hidden="true" />
                    )}
                    <span className="max-w-[130px] truncate">{saved.label}</span>
                    {saved.is_primary ? (
                      <span className="sr-only">({t('location.bar.primary')})</span>
                    ) : null}
                  </button>
                  {!saved.is_primary ? (
                    <button
                      type="button"
                      onClick={() => handleMakePrimary(saved)}
                      disabled={busy === `primary:${saved.id}`}
                      aria-label={t('location.bar.makePrimaryAria', { label: saved.label })}
                      title={t('location.bar.makePrimaryAria', { label: saved.label })}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center border-l border-ink-950/10 text-ink-600 transition hover:bg-amber-600/10 hover:text-amber-800 disabled:opacity-50"
                    >
                      {busy === `primary:${saved.id}` ? (
                        <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <Star size={14} aria-hidden="true" />
                      )}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => handleDeleteSaved(saved)}
                    disabled={busy === `delete:${saved.id}`}
                    aria-label={t('location.bar.deleteAria', { label: saved.label })}
                    title={t('location.bar.deleteAria', { label: saved.label })}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center border-l border-ink-950/10 text-ink-600 transition hover:bg-rose-600/10 hover:text-rose-800 disabled:opacity-50"
                  >
                    {busy === `delete:${saved.id}` ? (
                      <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Trash2 size={14} aria-hidden="true" />
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}

      {savedLoading && savedLocations.length === 0 ? (
        <p className="mt-2 text-[11px] text-ink-600">{t('location.bar.savedLoading')}</p>
      ) : null}
      {savedError ? (
        <p className="mt-2 text-[11px] leading-relaxed text-amber-800/90">
          {t('location.bar.savedLoadError')}
        </p>
      ) : null}
      {savedActionError ? (
        <p role="alert" className="mt-2 text-[11px] leading-relaxed text-rose-700">
          {savedActionError}
        </p>
      ) : null}
    </section>
  )
}
