import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import api from '../api/client'
import {
  DEFAULT_PRESET_ID,
  defaultPresetLocation,
  getPreset,
  presetToLocation,
} from '../config/locations'
import { formatCoordinates } from '../utils/format'
import { placeShortLabel } from '../utils/places'
import { useAuth } from './AuthContext'

export const LOCATION_STORAGE_KEY = 'jalsanket_location_v1'

const LocationContext = createContext(null)

function savedToActive(saved) {
  return {
    kind: 'saved',
    id: saved.id,
    areaName: saved.area_name,
    label: saved.label,
    lat: saved.lat,
    lng: saved.lng,
  }
}

function cleanText(value, max) {
  return String(value ?? '').trim().slice(0, max)
}

/** Validate a persisted / arbitrary active-location object; null when unusable. */
function sanitizeLocation(raw) {
  if (!raw || typeof raw !== 'object') return null
  const lat = Number(raw.lat)
  const lng = Number(raw.lng)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null

  if (raw.kind === 'preset') {
    const preset = getPreset(raw.id)
    return preset ? presetToLocation(preset) : null
  }
  if (raw.kind === 'saved') {
    const id = Number(raw.id)
    if (!Number.isInteger(id) || id <= 0) return null
    return {
      kind: 'saved',
      id,
      areaName: cleanText(raw.areaName, 120) || formatCoordinates(lat, lng),
      label: cleanText(raw.label, 60) || cleanText(raw.areaName, 60) || formatCoordinates(lat, lng),
      lat,
      lng,
    }
  }
  if (raw.kind === 'gps') {
    return {
      kind: 'gps',
      areaName: cleanText(raw.areaName, 120) || formatCoordinates(lat, lng),
      lat,
      lng,
    }
  }
  if (raw.kind === 'search') {
    const label = cleanText(raw.label, 80) || cleanText(raw.areaName, 80) || formatCoordinates(lat, lng)
    return {
      kind: 'search',
      areaName: cleanText(raw.areaName, 120) || label,
      label,
      lat,
      lng,
    }
  }
  return null
}

function readStoredLocation() {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(LOCATION_STORAGE_KEY)
    return raw ? sanitizeLocation(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

const COLLAPSED_GPS = { status: 'idle' }

export function LocationProvider({ children }) {
  const { user } = useAuth()
  const initialStoredRef = useRef(null)
  if (initialStoredRef.current === null) {
    initialStoredRef.current = { location: readStoredLocation() }
  }
  const hadStoredLocationRef = useRef(Boolean(initialStoredRef.current.location))
  const previousUserIdRef = useRef(null)

  const [activeLocation, setActiveLocation] = useState(
    () => initialStoredRef.current.location || defaultPresetLocation(),
  )
  const [savedLocations, setSavedLocations] = useState([])
  const [savedLoading, setSavedLoading] = useState(false)
  const [savedError, setSavedError] = useState(false)
  const [gpsState, setGpsState] = useState(COLLAPSED_GPS)

  // Remember the active location (including device location) on this browser.
  useEffect(() => {
    try {
      window.localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(activeLocation))
    } catch {
      // Storage can be unavailable in private modes; the in-memory choice still works.
    }
  }, [activeLocation])

  // Reset per-user saved data on logout and fall back to the default preset.
  useEffect(() => {
    if (user) {
      previousUserIdRef.current = user.id
      return
    }
    const wasSignedIn = previousUserIdRef.current !== null
    previousUserIdRef.current = null
    setSavedLocations([])
    setSavedError(false)
    setSavedLoading(false)
    setGpsState(COLLAPSED_GPS)
    if (wasSignedIn) {
      hadStoredLocationRef.current = false
      setActiveLocation((current) =>
        current.kind === 'saved' ? defaultPresetLocation() : current,
      )
    }
  }, [user])

  // Load saved locations after login; pick the primary one when nothing is stored.
  useEffect(() => {
    if (!user) return undefined
    let cancelled = false
    setSavedLoading(true)
    api
      .get('/locations')
      .then(({ data }) => {
        if (cancelled) return
        const list = Array.isArray(data) ? data : []
        setSavedLocations(list)
        setSavedError(false)
        setActiveLocation((current) => {
          if (current.kind === 'saved') {
            const match = list.find((item) => item.id === current.id)
            if (match) return savedToActive(match)
            const primary = list.find((item) => item.is_primary) || list[0]
            return primary ? savedToActive(primary) : defaultPresetLocation()
          }
          // First login on this browser with no remembered choice: use the primary.
          if (
            !hadStoredLocationRef.current &&
            current.kind === 'preset' &&
            current.id === DEFAULT_PRESET_ID
          ) {
            const primary = list.find((item) => item.is_primary) || list[0]
            if (primary) return savedToActive(primary)
          }
          return current
        })
        hadStoredLocationRef.current = true
      })
      .catch(() => {
        if (!cancelled) setSavedError(true)
      })
      .finally(() => {
        if (!cancelled) setSavedLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [user])

  const reloadSaved = useCallback(async () => {
    const { data } = await api.get('/locations')
    const list = Array.isArray(data) ? data : []
    setSavedLocations(list)
    return list
  }, [])

  const selectPreset = useCallback((presetId) => {
    const preset = getPreset(presetId)
    if (!preset) return
    hadStoredLocationRef.current = true
    setGpsState(COLLAPSED_GPS)
    setActiveLocation(presetToLocation(preset))
  }, [])

  const selectSavedLocation = useCallback((saved) => {
    if (!saved) return
    hadStoredLocationRef.current = true
    setGpsState(COLLAPSED_GPS)
    setActiveLocation(savedToActive(saved))
  }, [])

  const selectSearchPlace = useCallback((place) => {
    if (!place) return
    const lat = Number(place.lat)
    const lng = Number(place.lng)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
    const label =
      placeShortLabel(place, 120) || cleanText(place.label || place.name, 120) ||
      formatCoordinates(lat, lng)
    hadStoredLocationRef.current = true
    setGpsState(COLLAPSED_GPS)
    setActiveLocation({
      kind: 'search',
      areaName: label,
      label,
      lat,
      lng,
    })
  }, [])

  /** Use the browser's device location (only ever called from an explicit click). */
  const requestGps = useCallback(() => {
    return new Promise((resolve) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setGpsState({ status: 'unavailable' })
        resolve(null)
        return
      }
      setGpsState({ status: 'requesting' })
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const lat = Number(position.coords.latitude.toFixed(5))
          const lng = Number(position.coords.longitude.toFixed(5))
          const next = { kind: 'gps', areaName: formatCoordinates(lat, lng), lat, lng }
          hadStoredLocationRef.current = true
          setGpsState({ status: 'granted' })
          setActiveLocation(next)
          // Resolve the coordinates to a nearby village/locality/town name in
          // the background; if reverse lookup fails we keep the coordinates.
          api
            .get('/places/reverse', { params: { lat, lng } })
            .then(({ data }) => {
              const resolved = data?.place
              const area = placeShortLabel(resolved, 120)
              if (!area) return
              setActiveLocation((current) =>
                current &&
                current.kind === 'gps' &&
                current.lat === lat &&
                current.lng === lng
                  ? { ...current, areaName: area }
                  : current,
              )
            })
            .catch(() => {})
          resolve(next)
        },
        (error) => {
          let status = 'unavailable'
          if (error && error.code === 1) status = 'denied'
          else if (error && error.code === 3) status = 'timeout'
          setGpsState({ status })
          resolve(null)
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
      )
    })
  }, [])

  const clearGpsState = useCallback(() => setGpsState(COLLAPSED_GPS), [])

  /**
   * Save a location for the signed-in user. The newly saved entry becomes the
   * active location so the "Saved" state is immediately visible.
   */
  const saveLocation = useCallback(
    async ({ label, areaName, lat, lng, isPrimary = false }) => {
      const payload = {
        label: String(label ?? '').trim(),
        area_name: String(areaName ?? '').trim().slice(0, 120),
        lat: Number(lat),
        lng: Number(lng),
        is_primary: Boolean(isPrimary),
      }
      const { data: created } = await api.post('/locations', payload)
      let list = null
      try {
        list = await reloadSaved()
      } catch {
        // The POST succeeded; keep the returned entry even if the refresh failed.
      }
      const fresh = list?.find((item) => item.id === created.id) || created
      hadStoredLocationRef.current = true
      setActiveLocation(savedToActive(fresh))
      return fresh
    },
    [reloadSaved],
  )

  const removeSavedLocation = useCallback(
    async (id) => {
      await api.delete(`/locations/${id}`)
      let list = []
      try {
        list = await reloadSaved()
      } catch {
        list = savedLocations.filter((item) => item.id !== id)
        setSavedLocations(list)
      }
      setActiveLocation((current) => {
        if (current.kind !== 'saved' || current.id !== id) return current
        const primary = list.find((item) => item.is_primary) || list[0]
        return primary ? savedToActive(primary) : defaultPresetLocation()
      })
    },
    [reloadSaved, savedLocations],
  )

  const makePrimarySaved = useCallback(
    async (id) => {
      await api.patch(`/locations/${id}`, { is_primary: true })
      try {
        await reloadSaved()
      } catch {
        setSavedLocations((previous) =>
          previous.map((item) => ({ ...item, is_primary: item.id === id })),
        )
      }
    },
    [reloadSaved],
  )

  const value = useMemo(
    () => ({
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
      reloadSaved,
    }),
    [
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
      reloadSaved,
    ],
  )

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>
}

export function useLocation() {
  const context = useContext(LocationContext)
  if (!context) {
    throw new Error('useLocation must be used inside a LocationProvider')
  }
  return context
}
