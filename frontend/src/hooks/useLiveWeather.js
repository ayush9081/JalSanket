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
 * The previous payload is kept while reloading so cards do not flash.
 */
export default function useLiveWeather({ useDefault = false, enabled = true } = {}) {
  const { activeLocation } = useLocation()
  const [live, setLive] = useState(null)
  const [loading, setLoading] = useState(enabled)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)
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

  useEffect(() => {
    if (!enabled) {
      setLoading(false)
      return undefined
    }
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    let cancelled = false
    const isManualRefresh = tick > 0
    if (isManualRefresh) setRefreshing(true)
    else setLoading(true)
    setError(null)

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
        setLive(data)
        setError(null)
      })
      .catch((err) => {
        if (cancelled || requestId !== requestIdRef.current) return
        setError(err?.response?.data?.detail || err?.message || 'request-failed')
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
    loading,
    refreshing,
    error,
    refresh,
    usingDefaultZone: !hasCoords,
    hasLive: Boolean(live),
  }
}
