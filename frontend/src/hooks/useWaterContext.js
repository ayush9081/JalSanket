import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../api/client'
import { locationAreaName } from '../config/locations'
import { useLocation } from '../context/LocationContext'

/**
 * Fetch Feature 4 river discharge (GET /water/river) and coastal / sea-level
 * context (GET /water/coastal) for the active location in parallel.
 *
 * - The active location's coordinates are sent when valid; otherwise both
 *   requests omit them and the backend uses its default zone (Bhagalpur's
 *   Ganga riverside ward).
 * - River and coastal requests settle independently so one network error
 *   never hides the other card.
 * - Changing location clears stale values and shows skeletons for the new
 *   place; a manual retry keeps any previous payload until it resolves.
 */
export default function useWaterContext({ enabled = true } = {}) {
  const { activeLocation } = useLocation()
  const [river, setRiver] = useState(null)
  const [coastal, setCoastal] = useState(null)
  const [loading, setLoading] = useState(enabled)
  const [refreshing, setRefreshing] = useState(false)
  const [riverError, setRiverError] = useState(null)
  const [coastalError, setCoastalError] = useState(null)
  const [tick, setTick] = useState(0)
  const requestIdRef = useRef(0)
  const locationKeyRef = useRef(null)

  const latNumber = Number(activeLocation?.lat)
  const lngNumber = Number(activeLocation?.lng)
  const hasCoords =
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

    const locationKey = hasCoords ? `${lat},${lng},${areaName}` : 'default'
    const locationChanged = locationKeyRef.current !== locationKey
    locationKeyRef.current = locationKey
    if (locationChanged) {
      setRiver(null)
      setCoastal(null)
      setLoading(true)
      setRefreshing(false)
    } else if (tick > 0) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setRiverError(null)
    setCoastalError(null)

    const params = {}
    if (hasCoords) {
      params.lat = lat
      params.lng = lng
      if (areaName) params.area_name = areaName
    }

    Promise.allSettled([
      api.get('/water/river', { params }),
      api.get('/water/coastal', { params }),
    ])
      .then(([riverResult, coastalResult]) => {
        if (cancelled || requestId !== requestIdRef.current) return
        if (riverResult.status === 'fulfilled') {
          setRiver(riverResult.value.data)
          setRiverError(null)
        } else {
          const reason = riverResult.reason
          setRiverError(
            reason?.response?.data?.detail || reason?.message || 'request-failed',
          )
        }
        if (coastalResult.status === 'fulfilled') {
          setCoastal(coastalResult.value.data)
          setCoastalError(null)
        } else {
          const reason = coastalResult.reason
          setCoastalError(
            reason?.response?.data?.detail || reason?.message || 'request-failed',
          )
        }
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
    river,
    coastal,
    loading,
    refreshing,
    riverError,
    coastalError,
    refresh,
  }
}
