import { useCallback, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Images, Info } from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'
import { CURATED_GALLERIES } from '../../data/curatedGalleries'

const SWIPE_THRESHOLD_PX = 48
const DRAG_START_SLOP_PX = 6
const FLICK_MIN_DISTANCE_PX = 24
const FLICK_VELOCITY_PX_PER_MS = 0.45
const EDGE_RESISTANCE = 0.28

function dampedOffset(deltaX, index, total) {
  if (total <= 1) return deltaX * EDGE_RESISTANCE
  const pullingPastStart = index === 0 && deltaX > 0
  const pullingPastEnd = index === total - 1 && deltaX < 0
  return pullingPastStart || pullingPastEnd ? deltaX * EDGE_RESISTANCE : deltaX
}

/**
 * Reusable, responsive, accessible multi-photo carousel.
 *
 * Uses curated local photos (via `galleryKey`) or an explicit `photos` array:
 * `[{ id, src, caption, alt? }]`. Every slide shares one strict 16:9 frame
 * compacted purely by width so full images stay visible on laptop/desktop. Supports
 * prev/next buttons, indicator dots, a "1 / 6" counter, keyboard
 * arrows/Home/End, touch swipe and desktop mouse/pointer dragging.
 */
export default function PhotoSlider({
  galleryKey = 'shelters',
  photos,
  className = '',
  headingId,
  title,
  subtitle,
}) {
  const { t } = useLanguage()
  const [activeIndex, setActiveIndex] = useState(0)
  const [dragOffset, setDragOffset] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const touchGestureRef = useRef(null)
  const pointerGestureRef = useRef(null)

  const items = useMemo(() => {
    if (Array.isArray(photos) && photos.length > 0) {
      return photos.map((photo, index) => ({
        id: photo.id ?? `slide-${index}`,
        src: photo.src,
        caption: photo.caption || photo.alt || '',
        alt: photo.alt || photo.caption || '',
      }))
    }
    const gallery = CURATED_GALLERIES[galleryKey] || []
    return gallery.map((item) => {
      const caption = t(item.captionKey)
      return { id: item.id, src: item.src, caption, alt: caption }
    })
  }, [galleryKey, photos, t])

  const total = items.length
  const index = total > 0 ? Math.min(activeIndex, total - 1) : 0
  const activeItem = total > 0 ? items[index] : null

  const goTo = useCallback(
    (nextIndex) => {
      if (total <= 0) return
      setActiveIndex(((nextIndex % total) + total) % total)
    },
    [total],
  )
  const goPrev = useCallback(() => {
    setActiveIndex((current) => (total > 0 ? (current - 1 + total) % total : 0))
  }, [total])
  const goNext = useCallback(() => {
    setActiveIndex((current) => (total > 0 ? (current + 1) % total : 0))
  }, [total])

  const settleDrag = useCallback(
    (gesture, canceled) => {
      if (!gesture) return
      const delta = gesture.rawDelta || 0
      const elapsed = Math.max(1, Date.now() - gesture.time)
      const velocity = Math.abs(delta) / elapsed
      const shouldAdvance =
        !canceled &&
        gesture.locked &&
        (Math.abs(delta) >= SWIPE_THRESHOLD_PX ||
          (Math.abs(delta) >= FLICK_MIN_DISTANCE_PX &&
            velocity >= FLICK_VELOCITY_PX_PER_MS))
      if (shouldAdvance) {
        if (delta < 0) goNext()
        else goPrev()
      }
      setDragOffset(0)
      setIsDragging(false)
    },
    [goNext, goPrev],
  )

  if (!activeItem) return null

  const resolvedTitle = title || t(`photoGallery.galleries.${galleryKey}.title`)
  const resolvedSubtitle =
    subtitle === undefined ? t(`photoGallery.galleries.${galleryKey}.subtitle`) : subtitle
  const regionLabel = t('photoGallery.region', { title: resolvedTitle })
  const resolvedHeadingId = headingId || `photo-slider-${galleryKey}-title`

  const handleKeyDown = (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      goPrev()
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      goNext()
    } else if (event.key === 'Home') {
      event.preventDefault()
      goTo(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      goTo(total - 1)
    }
  }

  const isInteractiveTarget = (target) =>
    Boolean(target?.closest?.('button, a, input, select, textarea, [role="button"]'))

  const handleTouchStart = (event) => {
    if (total <= 1 || isInteractiveTarget(event.target)) return
    if (event.touches?.length > 1) return
    const touch = event.changedTouches?.[0]
    if (!touch) return
    touchGestureRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now(),
      locked: false,
      rawDelta: 0,
    }
  }

  const handleTouchMove = (event) => {
    const gesture = touchGestureRef.current
    if (!gesture) return
    const touch = event.touches?.[0] || event.changedTouches?.[0]
    if (!touch) return
    const deltaX = touch.clientX - gesture.x
    const deltaY = touch.clientY - gesture.y
    if (!gesture.locked) {
      if (
        Math.abs(deltaX) < DRAG_START_SLOP_PX &&
        Math.abs(deltaY) < DRAG_START_SLOP_PX
      ) {
        return
      }
      if (Math.abs(deltaY) > Math.abs(deltaX)) {
        touchGestureRef.current = null
        return
      }
      gesture.locked = true
      setIsDragging(true)
    }
    gesture.rawDelta = deltaX
    setDragOffset(dampedOffset(deltaX, index, total))
  }

  const handleTouchEnd = (event) => {
    const gesture = touchGestureRef.current
    touchGestureRef.current = null
    if (!gesture) return
    const touch = event.changedTouches?.[0]
    if (!touch) {
      settleDrag(gesture, true)
      return
    }
    const deltaX = touch.clientX - gesture.x
    const deltaY = touch.clientY - gesture.y
    gesture.rawDelta = deltaX
    if (
      !gesture.locked &&
      Math.abs(deltaX) >= SWIPE_THRESHOLD_PX &&
      Math.abs(deltaX) > Math.abs(deltaY) * 1.2
    ) {
      gesture.locked = true
    }
    settleDrag(gesture, false)
  }

  const handleTouchCancel = () => {
    const gesture = touchGestureRef.current
    touchGestureRef.current = null
    settleDrag(gesture, true)
  }

  const handlePointerDown = (event) => {
    if (total <= 1 || event.pointerType === 'touch' || event.button !== 0) return
    if (event.isPrimary === false || isInteractiveTarget(event.target)) return
    pointerGestureRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      time: Date.now(),
      locked: false,
      rawDelta: 0,
    }
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId)
    } catch {
      // Pointer capture can reject synthetic or already-ended pointers.
    }
  }

  const handlePointerMove = (event) => {
    const gesture = pointerGestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    const deltaX = event.clientX - gesture.x
    const deltaY = event.clientY - gesture.y
    if (!gesture.locked) {
      if (
        Math.abs(deltaX) < DRAG_START_SLOP_PX &&
        Math.abs(deltaY) < DRAG_START_SLOP_PX
      ) {
        return
      }
      if (Math.abs(deltaY) > Math.abs(deltaX)) {
        pointerGestureRef.current = null
        try {
          if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId)
          }
        } catch {
          // Ignore capture cleanup failures.
        }
        return
      }
      gesture.locked = true
      setIsDragging(true)
    }
    gesture.rawDelta = deltaX
    setDragOffset(dampedOffset(deltaX, index, total))
  }

  const handlePointerUp = (event) => {
    const gesture = pointerGestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    pointerGestureRef.current = null
    gesture.rawDelta = event.clientX - gesture.x
    settleDrag(gesture, false)
  }

  const handlePointerCancel = (event) => {
    const gesture = pointerGestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    pointerGestureRef.current = null
    settleDrag(gesture, true)
  }

  const trackStyle = {
    transform: `translateX(calc(${-index * 100}% + ${dragOffset}px))`,
  }

  return (
    <section
      aria-roledescription="carousel"
      aria-label={regionLabel}
      aria-labelledby={resolvedHeadingId}
      data-photo-slider={galleryKey}
      data-slide-index={index}
      data-dragging={isDragging ? 'true' : 'false'}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className={`glass-card mx-auto w-full max-w-2xl overflow-hidden ${className}`}
    >
      <div className="flex items-start justify-between gap-2 px-4 pb-2.5 pt-3.5">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-ink-600">
            <Images size={12} className="shrink-0 text-brand-700" aria-hidden="true" />
            {t('photoGallery.badge')}
          </p>
          <p
            id={resolvedHeadingId}
            className="mt-1 font-display text-sm font-bold leading-snug text-ink-950 sm:text-base"
          >
            {resolvedTitle}
          </p>
          {resolvedSubtitle ? (
            <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-ink-600">
              {resolvedSubtitle}
            </p>
          ) : null}
        </div>
        <span
          className="shrink-0 rounded-full border border-ink-950/15 bg-white/85 px-2.5 py-1 text-[11px] font-bold tabular-nums text-ink-800 shadow-sm backdrop-blur transition duration-200 ease-out hover:border-brand-600/30 hover:bg-white"
          aria-hidden="true"
        >
          {index + 1} / {total}
        </span>
      </div>

      <div
        className={`relative aspect-[16/9] w-full touch-pan-y select-none overflow-hidden bg-ink-950/10 ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        style={{ touchAction: 'pan-y' }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      >
        <div
          className={`flex h-full w-full will-change-transform ${
            isDragging
              ? ''
              : 'transition-transform duration-500 ease-out motion-reduce:transition-none'
          }`}
          style={trackStyle}
          data-slider-track
        >
          {items.map((item, itemIndex) => {
            const isActive = itemIndex === index
            return (
              <figure
                key={item.id}
                className="h-full w-full shrink-0"
                aria-hidden={isActive ? undefined : 'true'}
              >
                <img
                  src={item.src}
                  alt={isActive ? item.alt : ''}
                  loading="lazy"
                  decoding="async"
                  draggable="false"
                  className="pointer-events-none h-full w-full select-none object-cover object-center"
                />
              </figure>
            )
          })}
        </div>

        <button
          type="button"
          onClick={goPrev}
          disabled={total <= 1}
          aria-label={t('photoGallery.previous')}
          className="absolute left-2.5 top-1/2 z-10 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/60 bg-white/90 text-ink-950 shadow-md backdrop-blur transition duration-200 ease-out hover:scale-105 hover:bg-white hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 active:scale-95 active:bg-white disabled:pointer-events-none disabled:opacity-40 sm:left-3 sm:h-12 sm:w-12"
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={goNext}
          disabled={total <= 1}
          aria-label={t('photoGallery.next')}
          className="absolute right-2.5 top-1/2 z-10 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/60 bg-white/90 text-ink-950 shadow-md backdrop-blur transition duration-200 ease-out hover:scale-105 hover:bg-white hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 active:scale-95 active:bg-white disabled:pointer-events-none disabled:opacity-40 sm:right-3 sm:h-12 sm:w-12"
        >
          <ChevronRight size={20} aria-hidden="true" />
        </button>

        {total > 1 ? (
          <div
            role="group"
            aria-label={t('photoGallery.indicators')}
            className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center bg-gradient-to-t from-ink-950/55 to-transparent pb-0.5 pt-7"
          >
            <div className="pointer-events-auto flex max-w-full items-center gap-0.5">
              {items.map((item, itemIndex) => {
                const isActive = itemIndex === index
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => goTo(itemIndex)}
                    aria-label={t('photoGallery.goTo', {
                      index: itemIndex + 1,
                      total,
                      title: resolvedTitle,
                    })}
                    aria-current={isActive ? 'true' : undefined}
                    className="group inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white active:scale-90"
                  >
                    <span
                      aria-hidden="true"
                      className={`block h-1.5 rounded-full transition-all duration-300 ease-out motion-reduce:transition-none ${
                        isActive
                          ? 'w-5 bg-white shadow-[0_1px_4px_rgba(0,0,0,0.45)]'
                          : 'w-1.5 bg-white/65 shadow-[0_1px_3px_rgba(0,0,0,0.4)] group-hover:scale-110 group-hover:bg-white'
                      }`}
                    />
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-ink-950/[0.07] px-4 py-2.5 text-[10px] leading-snug text-ink-600">
        <span className="inline-flex min-w-0 items-start gap-1">
          <Info size={11} className="mt-[1px] shrink-0 text-ink-600" aria-hidden="true" />
          <span>{t('photoGallery.note')}</span>
        </span>
        <span className="hidden shrink-0 sm:inline">{t('photoGallery.hint')}</span>
      </div>
    </section>
  )
}
