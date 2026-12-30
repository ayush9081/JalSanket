import { Link } from 'react-router-dom'

/**
 * JalSanket wordmark + custom droplet mark.
 * `to` can be changed (e.g. /dashboard when signed in).
 */
export default function Logo({ to = '/', onClick, className = '', subtitle = false }) {
  return (
    <Link
      to={to}
      onClick={onClick}
      aria-label="JalSanket — home"
      className={`group inline-flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-xl ${className}`}
    >
      <span className="relative grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-[11px] bg-gradient-to-br from-brand-700 via-brand-600 to-brand-800 shadow-[0_10px_22px_-10px_rgba(15,76,58,0.85)] transition duration-300 group-hover:shadow-[0_12px_26px_-10px_rgba(15,76,58,0.95)] sm:h-9 sm:w-9">
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5 text-white"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M12 3.1c3.25 3.65 5.9 6.6 5.9 10.25a5.9 5.9 0 1 1-11.8 0C6.1 9.7 8.75 6.75 12 3.1Z"
            fill="currentColor"
          />
          <path
            d="M7.6 15.3c1.2.95 2.5.95 3.7 0s2.5-.95 3.7 0 2.5.95 3.3.3"
            fill="none"
            stroke="#EAF6F0"
            strokeWidth="1.55"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span className="font-display text-lg font-extrabold tracking-tight text-ink-950 sm:text-xl">
          Jal<span className="text-brand-600">Sanket</span>
        </span>
        {subtitle ? (
          <span className="mt-1 hidden text-[10px] font-medium uppercase tracking-[0.2em] text-ink-600 sm:block">
            Flood awareness
          </span>
        ) : null}
      </span>
    </Link>
  )
}
