import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../api/client'
import { locationAreaName } from '../config/locations'
import { useLanguage } from '../context/LanguageContext'
import { useLocation } from '../context/LocationContext'

/**
 * Fetch /weather/overview for the active location and UI language.
 *
 * The previous payload is kept while refreshing the same location/language so
 * the page does not flash. Switching location drops the old payload from the
 * returned value immediately (the hook reports loading until the new place
 * arrives), so another city's weather is never shown under the new label.
 * A failed refresh keeps the last successful payload on screen and exposes
 * `error`, letting the page warn that the data is stale instead of hiding it.
 */
export default function useWeatherOverview() {
  const { activeLocation } = useLocation()
  const { language } = useLanguage()
  const [payload, setPayload] = useState(null)
  const payloadRef = useRef(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [errorState, setErrorState] = useState(null)
  const [tick, setTick] = useState(0)
  const requestIdRef = useRef(0)

  const lat = Number(activeLocation?.lat)
  const lng = Number(activeLocation?.lng)
  const areaName = locationAreaName(activeLocation)
  const validCoords = Number.isFinite(lat) && Number.isFinite(lng)
  const locationKey = validCoords ? `${lat}|${lng}|${areaName}` : ''
  const overview = payload && payload.key === locationKey ? payload.data : null
  const pendingLocation =
    validCoords && Boolean(payload) && payload.key !== locationKey
  const error = errorState && errorState.key === locationKey ? errorState.message : null

  useEffect(() => {
    if (!validCoords) {
      setErrorState({ key: '', message: 'invalid-location' })
      setLoading(false)
      setRefreshing(false)
      return undefined
    }
    const key = `${lat}|${lng}|${areaName}`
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

    api
      .get('/weather/overview', {
        params: { lat, lng, area_name: areaName, lang: language },
      })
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
  }, [validCoords, lat, lng, areaName, language, tick])

  const refresh = useCallback(() => setTick((value) => value + 1), [])

  return {
    overview,
    loading: loading || pendingLocation,
    refreshing,
    error,
    refresh,
    activeLocation,
    hasOverview: Boolean(overview),
  }
}
