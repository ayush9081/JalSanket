import { useEffect, useId, useRef, useState } from 'react'
import { Info } from 'lucide-react'

/**
 * Compact disclosure chip with an accessible hover/focus/tap popover.
 *
 * The visible label stays short; the full disclaimer lives in the popover
 * that opens on hover or focus and can be pinned/unpinned with click, Enter or
 * Space. Escape or an outside click dismisses it.
 */
export default function InfoDisclosureChip({ label, details, className = '' }) {
  const [open, setOpen] = useState(false)
  const [pinned, setPinned] = useState(false)
  const wrapperRef = useRef(null)
  const buttonRef = useRef(null)
  const popoverId = useId()

  const close = () => {
    setOpen(false)
    setPinned(false)
  }

  useEffect(() => {
    if (!open) return undefined

    const handlePointerDown = (event) => {
      if (!wrapperRef.current?.contains(event.target)) close()
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        close()
        buttonRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const handleClick = () => {
    if (pinned) {
      close()
      return
    }
    setPinned(true)
    setOpen(true)
  }

  return (
    <span
      ref={wrapperRef}
      className={`relative inline-flex max-w-full ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => {
        if (!pinned) setOpen(false)
      }}
      onBlur={(event) => {
        if (!pinned && !wrapperRef.current?.contains(event.relatedTarget)) {
          setOpen(false)
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={popoverId}
        aria-describedby={open ? popoverId : undefined}
        onClick={handleClick}
        onFocus={() => setOpen(true)}
        className="inline-flex min-h-[44px] max-w-full items-center gap-1.5 rounded-full border border-ink-950/[0.08] bg-white/70 px-3.5 py-2 text-[11px] font-semibold leading-none text-ink-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur transition hover:border-brand-600/30 hover:bg-white hover:text-ink-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600/60 focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
      >
        <Info size={13} className="shrink-0 text-brand-700" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </button>

      {open ? (
        <span
          id={popoverId}
          role="tooltip"
          className="absolute left-0 top-[calc(100%+6px)] z-40 block w-max max-w-[min(22rem,calc(100vw-3rem))] rounded-2xl border border-ink-950/10 bg-white/95 p-3.5 text-left text-xs font-medium leading-relaxed text-ink-700 shadow-[0_12px_32px_rgba(15,23,42,0.14)] backdrop-blur"
        >
          {details}
        </span>
      ) : null}
    </span>
  )
}
