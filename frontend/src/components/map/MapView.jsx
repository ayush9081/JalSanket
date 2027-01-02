import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { markerIconHtml } from './mapUtils'

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors'
const POPUP_OPTIONS = {
  className: 'jalsanket-popup',
  maxWidth: 290,
  minWidth: 220,
  autoPanPadding: [28, 28],
}

/**
 * Thin imperative wrapper around Leaflet (no react-leaflet).
 *
 * Props
 *  - center: { lat, lng } — changing lat/lng pans the map there
 *  - zoom: number
 *  - markers: [{ key, kind: 'user'|'shelter'|'report'|'start'|'end'|'hazard'|'pin'|'district', id, lat, lng, color, ring, size, pulse, title, popup }]
 *  - zones: [{ key, lat, lng, radiusMeters, color, fillColor, fillOpacity, weight, opacity, className, popup }]
 *  - polylines: [{ key, positions: [{lat,lng}, …], color, weight, opacity, dashArray }]
 *  - focus: { key, token, zoom } — fly to a marker and open its popup when token changes
 *  - fitToMarkers: fit all markers once; bump `fitToken` to fit them again
 *  - recenterToken: bumping this number flies back to `center`
 *  - onMapClick({ lat, lng }): called when the map background is clicked
 *  - onNavigate(path): called when a popup link with data-nav is clicked
 */
export default function MapView({
  center,
  zoom = 12,
  markers = [],
  zones = [],
  polylines = [],
  focus = null,
  fitToMarkers = false,
  fitToken = 0,
  scrollWheelZoom = true,
  recenterToken = 0,
  onNavigate,
  onMapClick,
  className = '',
  ariaLabel,
}) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const layerRef = useRef(null)
  const zoneLayerRef = useRef(null)
  const polylineLayerRef = useRef(null)
  const markersByKeyRef = useRef(new Map())
  const onNavigateRef = useRef(onNavigate)
  const onMapClickRef = useRef(onMapClick)
  const centerRef = useRef(center)
  const zoomRef = useRef(zoom)
  const hasFittedRef = useRef(false)
  const lastFitTokenRef = useRef(fitToken)
  const didCenterRef = useRef(false)

  // Only the first render's values are used when the Leaflet map is created.
  const [initial] = useState(() => ({
    center: center || { lat: 25.5941, lng: 85.1376 },
    zoom,
    scrollWheelZoom,
  }))

  useEffect(() => {
    onNavigateRef.current = onNavigate
    onMapClickRef.current = onMapClick
    centerRef.current = center
    zoomRef.current = zoom
  }, [onNavigate, onMapClick, center, zoom])

  // Create the map once on mount; clean up fully so StrictMode remounts work.
  useEffect(() => {
    const container = containerRef.current
    if (!container) return undefined
    const start = initial.center
    const markersByKey = markersByKeyRef.current

    const map = L.map(container, {
      center: [start.lat, start.lng],
      zoom: initial.zoom,
      minZoom: 4,
      maxZoom: 19,
      zoomControl: true,
      scrollWheelZoom: initial.scrollWheelZoom,
      attributionControl: true,
      worldCopyJump: true,
      zoomSnap: 0.5,
    })

    L.tileLayer(TILE_URL, {
      attribution: TILE_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(map)

    // Zones are added first (lowest), then route lines, then markers on top.
    const zoneLayer = L.layerGroup().addTo(map)
    zoneLayerRef.current = zoneLayer
    const polylineLayer = L.layerGroup().addTo(map)
    polylineLayerRef.current = polylineLayer
    const layer = L.layerGroup().addTo(map)
    layerRef.current = layer
    mapRef.current = map

    const handlePopupOpen = (event) => {
      const element = event.popup?.getElement?.()
      if (!element) return
      element.querySelectorAll('[data-nav]').forEach((anchor) => {
        anchor.addEventListener('click', (clickEvent) => {
          clickEvent.preventDefault()
          const target = anchor.getAttribute('data-nav')
          if (!target) return
          map.closePopup()
          if (typeof onNavigateRef.current === 'function') onNavigateRef.current(target)
          else window.location.assign(target)
        })
      })
    }
    map.on('popupopen', handlePopupOpen)

    const handleMapClick = (event) => {
      if (typeof onMapClickRef.current !== 'function') return
      const lat = Number(event.latlng?.lat)
      const lng = Number(event.latlng?.lng)
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
      onMapClickRef.current({ lat, lng })
    }
    map.on('click', handleMapClick)

    let frame = 0
    const resizeObserver = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (mapRef.current === map) map.invalidateSize({ pan: false })
      })
    })
    resizeObserver.observe(container)
    frame = requestAnimationFrame(() => {
      if (mapRef.current === map) map.invalidateSize({ pan: false })
    })

    return () => {
      cancelAnimationFrame(frame)
      resizeObserver.disconnect()
      map.off('popupopen', handlePopupOpen)
      map.off('click', handleMapClick)
      markersByKey.clear()
      layerRef.current = null
      zoneLayerRef.current = null
      polylineLayerRef.current = null
      mapRef.current = null
      map.remove()
    }
  }, [initial])

  // Rebuild coloured zones (translucent circles with optional popups).
  useEffect(() => {
    const zoneLayer = zoneLayerRef.current
    if (!zoneLayer) return
    zoneLayer.clearLayers()

    zones.forEach((zone) => {
      if (!zone) return
      const lat = Number(zone.lat)
      const lng = Number(zone.lng)
      const radius = Number(zone.radiusMeters)
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(radius) || radius <= 0) {
        return
      }
      const color = zone.color || '#1F8A63'
      const circle = L.circle([lat, lng], {
        radius,
        color,
        fillColor: zone.fillColor || color,
        fillOpacity: zone.fillOpacity ?? 0.22,
        weight: zone.weight ?? 1.5,
        opacity: zone.opacity ?? 0.85,
        className: zone.className || 'js-risk-zone',
        interactive: Boolean(zone.popup),
      })
      if (zone.popup) circle.bindPopup(zone.popup, POPUP_OPTIONS)
      circle.addTo(zoneLayer)
    })
  }, [zones])

  // Rebuild route / path lines whenever the (memois) list changes.
  useEffect(() => {
    const polylineLayer = polylineLayerRef.current
    if (!polylineLayer) return
    polylineLayer.clearLayers()

    polylines.forEach((line) => {
      if (!line || !Array.isArray(line.positions) || line.positions.length < 2) return
      const positions = line.positions
        .map((point) => [Number(point?.lat ?? point?.[0]), Number(point?.lng ?? point?.[1])])
        .filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng))
      if (positions.length < 2) return
      L.polyline(positions, {
        color: line.color || '#0F766E',
        weight: line.weight || 4,
        opacity: line.opacity ?? 0.9,
        dashArray: line.dashArray || null,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(polylineLayer)
    })
  }, [polylines])

  // Rebuild markers whenever the (memoised) marker list changes.
  useEffect(() => {
    const map = mapRef.current
    const layer = layerRef.current
    if (!map || !layer) return

    layer.clearLayers()
    markersByKeyRef.current.clear()
    const bounds = []

    markers.forEach((marker) => {
      if (!marker || !Number.isFinite(marker.lat) || !Number.isFinite(marker.lng)) return
      const size = marker.size || 30
      // Keep the visible pin compact while giving it a comfortable 44px hit area.
      const hitSize = Math.max(44, size)
      const icon = L.divIcon({
        className: 'jalsanket-marker',
        html: markerIconHtml({
          kind: marker.kind,
          color: marker.color,
          ring: marker.ring,
          size,
          pulse: marker.pulse,
        }),
        iconSize: [hitSize, hitSize],
        iconAnchor: [hitSize / 2, hitSize / 2],
        popupAnchor: [0, -size / 2 - 4],
      })
      const leafletMarker = L.marker([marker.lat, marker.lng], {
        icon,
        title: marker.title || '',
        alt: marker.title || '',
        keyboard: true,
        riseOnHover: true,
        zIndexOffset:
          marker.kind === 'user'
            ? 1000
            : marker.kind === 'report'
              ? 500
              : marker.kind === 'hazard'
                ? 450
                : marker.kind === 'district'
                  ? 400
                  : 100,
      })
      if (marker.popup) {
        leafletMarker.bindPopup(marker.popup, POPUP_OPTIONS)
      }
      leafletMarker.addTo(layer)
      markersByKeyRef.current.set(marker.key, leafletMarker)
      bounds.push([marker.lat, marker.lng])
    })

    const shouldFit =
      fitToMarkers &&
      bounds.length > 1 &&
      (!hasFittedRef.current || lastFitTokenRef.current !== fitToken)
    if (shouldFit) {
      hasFittedRef.current = true
      lastFitTokenRef.current = fitToken
      map.fitBounds(L.latLngBounds(bounds), { padding: [44, 44], maxZoom: 14 })
    }
  }, [markers, fitToMarkers, fitToken])

  // Fly to a focused marker and open its popup (from ?focus=… links).
  useEffect(() => {
    const token = focus?.token
    if (!token) return undefined
    const map = mapRef.current
    if (!map) return undefined
    const marker = markersByKeyRef.current.get(focus.key)
    if (!marker) return undefined

    const target = marker.getLatLng()
    map.flyTo(target, Math.max(map.getZoom(), focus.zoom || 14), { duration: 0.8 })
    const openPopup = () => {
      if (mapRef.current === map && markersByKeyRef.current.get(focus.key) === marker) {
        marker.openPopup()
      }
    }
    map.once('moveend', openPopup)
    const timer = window.setTimeout(openPopup, 1000)
    return () => {
      window.clearTimeout(timer)
      map.off('moveend', openPopup)
    }
  }, [focus])

  // Pan when the active location changes after mount.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (!didCenterRef.current) {
      didCenterRef.current = true
      return
    }
    const lat = Number(center?.lat)
    const lng = Number(center?.lng)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
    map.flyTo([lat, lng], zoomRef.current, { duration: 0.6 })
  }, [center?.lat, center?.lng])

  // Explicit recenter button.
  useEffect(() => {
    if (!recenterToken) return
    const map = mapRef.current
    if (!map) return
    const lat = Number(centerRef.current?.lat)
    const lng = Number(centerRef.current?.lng)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
    map.flyTo([lat, lng], zoomRef.current, { duration: 0.6 })
  }, [recenterToken])

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={ariaLabel}
      className={`jalsanket-map h-full w-full ${className}`}
    />
  )
}
