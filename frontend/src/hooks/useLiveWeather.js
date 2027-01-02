import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../api/client'
import { locationAreaName } from '../config/locations'
import { useLocation } from '../context/LocationContext'

/**
 * Fetch live Open-Meteo weather and rainfall from GET /weather/live.
 *
 * - Default mode (`useDefault: true`, e.g. the public landing page) sends no
 *   coordinates, so the backend uses its default zone: Bhagalpur's Ganga
 *   riverside ward.
 * - Otherwise the active location's coordinates are sent (the selected
 *   zone/city). If no valid coordinates are available the request also omits
 *   them and the backend falls back to its default zone.
 *
 * Each payload is stored with the location key it was fetched for, so
 * switching location never shows the previous place's numbers under the new
 * place's name (the card shows a loading state until the new payload lands).
 * A manual refresh keeps the matching payload on screen so cards do not
 * flash; if that refresh fails, the last payload stays visible and `error`
 * is set so the UI can say the data may be stale.
 */
export default function useLiveWeather({ useDefault = false, enabled = true } = {}) {
  const { activeLocation } = useLocation()
  const [payload, setPayload] = useState(null)
  const payloadRef = useRef(null)
  const [loading, setLoading] = useState(enabled)
  const [refreshing, setRefreshing] = useState(false)
  const [errorState, setErrorState] = useState(null)
  const [tick, setTick] = useState(0)
  const requestIdRef = useRef(0)

  const latNumber = Number(activeLocation?.lat)
  const lngNumber = Number(activeLocation?.lng)
  const hasCoords =
    !useDefault &&
    Boolean(activeLocation) &&
    Number.isFinite(latNumber) &&
    Number.isFinite(lngNumber) &&
    Math.abs(latNumber) <= 90 &&
    Math.abs(lngNumber) <= 180
  const lat = hasCoords ? latNumber : null
  const lng = hasCoords ? lngNumber : null
  const areaName = hasCoords ? locationAreaName(activeLocation) : ''
  const requestKey = hasCoords ? `active:${lat}:${lng}:${areaName}` : 'default'

  const live = payload && payload.key === requestKey ? payload.data : null
  const pendingLocation = Boolean(payload) && payload.key !== requestKey
  const error = errorState && errorState.key === requestKey ? errorState.message : null

  useEffect(() => {
    if (!enabled) {
      setLoading(false)
      setRefreshing(false)
      return undefined
    }
    const key = hasCoords ? `active:${lat}:${lng}:${areaName}` : 'default'
    const existing = payloadRef.current?.key === key ? payloadRef.current.data : null
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    let cancelled = false
    if (existing) {
      setRefreshing(true)
      setLoading(false)
    } else {
      setLoading(true)
      setRefreshing(false)
    }
    setErrorState(null)

    const params = {}
    if (hasCoords) {
      params.lat = lat
      params.lng = lng
      if (areaName) params.area_name = areaName
    }

    api
      .get('/weather/live', { params })
      .then(({ data }) => {
        if (cancelled || requestId !== requestIdRef.current) return
        const next = { key, data }
        payloadRef.current = next
        setPayload(next)
        setErrorState(null)
      })
      .catch((err) => {
        if (cancelled || requestId !== requestIdRef.current) return
        setErrorState({
          key,
          message: err?.response?.data?.detail || err?.message || 'request-failed',
        })
      })
      .finally(() => {
        if (cancelled || requestId !== requestIdRef.current) return
        setLoading(false)
        setRefreshing(false)
      })

    return () => {
      cancelled = true
    }
  }, [enabled, hasCoords, lat, lng, areaName, tick])

  const refresh = useCallback(() => setTick((value) => value + 1), [])

  return {
    live,
    loading: loading || pendingLocation,
    refreshing,
    error,
    refresh,
    usingDefaultZone: !hasCoords,
    hasLive: Boolean(live),
  }
}
