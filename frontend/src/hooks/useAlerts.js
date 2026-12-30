import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../api/client'
import { locationAreaName } from '../config/locations'
import { useAuth } from '../context/AuthContext'
import { useLocation } from '../context/LocationContext'

/**
 * Feature 2 live rainfall alerts for the signed-in user's selected area.
 *
 * On every location change (and manual re-check) this hook:
 *   1. reads existing active alerts (GET /alert-engine/active), then
 *   2. asks the backend to evaluate live Open-Meteo rainfall for the area
 *      (POST /alert-engine/evaluate), which may create/refresh/resolve an
 *      alert and trigger a cooldown-limited automatic email at High/Critical.
 *
 * Identical in-flight requests are shared so React StrictMode's development
 * double-effect does not evaluate the same area twice.
 */
const inflightRequests = new Map()

function errorDetail(error) {
  const detail = error?.response?.data?.detail
  if (detail && typeof detail === 'object') return detail
  return null
}

async function fetchAlertState({ key, params, evaluateBody }) {
  if (inflightRequests.has(key)) return inflightRequests.get(key)
  const promise = (async () => {
    let active = null
    let activeError = null
    try {
      const response = await api.get('/alert-engine/active', { params })
      active = response.data
    } catch (err) {
      activeError = err?.response?.status || 'network'
    }

    let evaluation = null
    let evaluateError = null
    try {
      const response = await api.post('/alert-engine/evaluate', evaluateBody)
      evaluation = response.data
    } catch (err) {
      evaluateError = err?.response?.status || 'network'
    }

    return { active, activeError, evaluation, evaluateError }
  })()
  inflightRequests.set(key, promise)
  promise.finally(() => {
    inflightRequests.delete(key)
  })
  return promise
}

export default function useAlerts({ enabled = true } = {}) {
  const { user } = useAuth()
  const { activeLocation } = useLocation()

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
  const areaName = hasCoords ? String(locationAreaName(activeLocation) || '').trim() : ''
  const verified = user?.email_verified !== false
  const canRun = Boolean(enabled && user?.id && verified && hasCoords && areaName.length >= 2)
  const locationKey = canRun ? `${user.id}|${lat.toFixed(5)}|${lng.toFixed(5)}|${areaName}` : ''

  const [active, setActive] = useState(null)
  const [evaluation, setEvaluation] = useState(null)
  const [loading, setLoading] = useState(Boolean(enabled && user?.id))
  const [refreshing, setRefreshing] = useState(false)
  const [activeError, setActiveError] = useState(null)
  const [evaluateError, setEvaluateError] = useState(null)
  const [tick, setTick] = useState(0)

  const [testSending, setTestSending] = useState(false)
  const [testResult, setTestResult] = useState(null)
  const [testError, setTestError] = useState(null)
  const [cooldownUntil, setCooldownUntil] = useState(0)
  const [clock, setClock] = useState(() => Date.now())

  const requestIdRef = useRef(0)
  const lastLocationRef = useRef('')

  useEffect(() => {
    if (!canRun) {
      requestIdRef.current += 1
      lastLocationRef.current = ''
      setActive(null)
      setEvaluation(null)
      setActiveError(null)
      setEvaluateError(null)
      setLoading(false)
      setRefreshing(false)
      return undefined
    }

    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    const sameLocation = lastLocationRef.current === locationKey
    lastLocationRef.current = locationKey
    if (sameLocation) {
      setRefreshing(true)
    } else {
      setLoading(true)
      setActive(null)
      setEvaluation(null)
      setTestResult(null)
      setTestError(null)
      setCooldownUntil(0)
    }
    setActiveError(null)
    setEvaluateError(null)

    const forceRefresh = sameLocation && tick > 0
    const params = { lat, lng, area_name: areaName }
    const evaluateBody = {
      area_name: areaName,
      lat,
      lng,
      force_refresh: forceRefresh,
    }
    const key = `${locationKey}|${tick}`

    fetchAlertState({ key, params, evaluateBody })
      .then((result) => {
        if (requestId !== requestIdRef.current) return
        setActive(result.active)
        setEvaluation(result.evaluation)
        setActiveError(result.activeError)
        setEvaluateError(result.evaluateError)
      })
      .finally(() => {
        if (requestId !== requestIdRef.current) return
        setLoading(false)
        setRefreshing(false)
      })

    return undefined
  }, [canRun, locationKey, lat, lng, areaName, tick])

  // Tick the visible cooldown countdown while one is active.
  useEffect(() => {
    if (cooldownUntil <= 0) return undefined
    const timer = window.setInterval(() => {
      const now = Date.now()
      if (now >= cooldownUntil) {
        setCooldownUntil(0)
      }
      setClock(now)
    }, 250)
    return () => window.clearInterval(timer)
  }, [cooldownUntil])

  const refresh = useCallback(() => setTick((value) => value + 1), [])

  const cooldownRemaining =
    cooldownUntil > clock ? Math.max(1, Math.ceil((cooldownUntil - clock) / 1000)) : 0

  const sendTestAlert = useCallback(async () => {
    if (testSending || cooldownRemaining > 0) return
    setTestSending(true)
    setTestError(null)
    setTestResult(null)
    try {
      const payload = {}
      if (areaName) payload.area_name = areaName
      if (hasCoords) {
        payload.lat = lat
        payload.lng = lng
      }
      const { data } = await api.post('/alert-engine/test', payload)
      setTestResult(data)
      const seconds = Math.max(0, Number(data?.test_cooldown_seconds) || 0)
      if (seconds > 0) {
        const now = Date.now()
        setClock(now)
        setCooldownUntil(now + seconds * 1000)
      }
    } catch (err) {
      const status = err?.response?.status
      const detail = errorDetail(err)
      if (status === 429 && detail) {
        const retry = Math.max(1, Number(detail.retry_after_seconds) || 30)
        const now = Date.now()
        setClock(now)
        setCooldownUntil(now + retry * 1000)
        setTestError({ code: 'test_alert_cooldown', retryAfter: retry })
      } else if (!err?.response) {
        setTestError({ code: 'network' })
      } else {
        setTestError({ code: detail?.code || 'generic' })
      }
    } finally {
      setTestSending(false)
    }
  }, [testSending, cooldownRemaining, areaName, hasCoords, lat, lng])

  const alerts = evaluation ? evaluation.active_alerts || [] : active?.alerts || []
  const thresholds = evaluation?.thresholds || active?.thresholds || null

  return {
    canRun,
    hasCoords,
    areaName,
    lat,
    lng,
    evaluation,
    active,
    alerts,
    thresholds,
    loading: Boolean(loading && !evaluation && !active),
    refreshing,
    activeError,
    evaluateError,
    refresh,
    testAlert: {
      sending: testSending,
      result: testResult,
      error: testError,
      cooldownRemaining,
      send: sendTestAlert,
    },
  }
}
