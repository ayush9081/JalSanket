import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../api/client'
import { locationAreaName } from '../config/locations'
import { useLanguage } from '../context/LanguageContext'
import { useLocation } from '../context/LocationContext'

/**
 * Fetch /weather/overview for the active location and UI language.
 * Keeps the previous payload while refreshing so the page does not flash.
 */
export default function useWeatherOverview() {
  const { activeLocation } = useLocation()
  const { language } = useLanguage()
  const [overview, setOverview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)
  const [tick, setTick] = useState(0)
  const requestIdRef = useRef(0)

  const lat = Number(activeLocation?.lat)
  const lng = Number(activeLocation?.lng)
  const areaName = locationAreaName(activeLocation)

  useEffect(() => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setError('invalid-location')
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

    api
      .get('/weather/overview', {
        params: { lat, lng, area_name: areaName, lang: language },
      })
      .then(({ data }) => {
        if (cancelled || requestId !== requestIdRef.current) return
        setOverview(data)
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
  }, [lat, lng, areaName, language, tick])

  const refresh = useCallback(() => setTick((value) => value + 1), [])

  return {
    overview,
    loading,
    refreshing,
    error,
    refresh,
    activeLocation,
    hasOverview: Boolean(overview),
  }
}
