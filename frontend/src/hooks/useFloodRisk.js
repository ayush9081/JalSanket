import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../api/client'

/**
 * Fetch the Bihar district flood-risk layer from GET /flood-risk/districts.
 *
 * The previous payload is kept while reloading so the map does not flash, and
 * a failed refresh leaves the last successful result on screen.
 */
export default function useFloodRisk() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)
  const [tick, setTick] = useState(0)
  const requestIdRef = useRef(0)

  useEffect(() => {
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    let cancelled = false

    api
      .get('/flood-risk/districts')
      .then(({ data: payload }) => {
        if (cancelled || requestId !== requestIdRef.current) return
        setData(payload)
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
  }, [tick])

  const refresh = useCallback(() => {
    setRefreshing(true)
    setError(null)
    setTick((value) => value + 1)
  }, [])

  return { data, loading, refreshing, error, refresh }
}
