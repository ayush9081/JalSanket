import { Loader2 } from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'

/** Full-screen loading state used while restoring the auth session. */
export default function LoadingScreen({ label }) {
  const { t } = useLanguage()

  return (
    <div
      role="status"
      aria-live="polite"
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#e6ebf2] px-6"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 top-1/4 h-72 w-72 rounded-full bg-brand-600/10 blur-[100px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 bottom-1/4 h-72 w-72 rounded-full bg-emerald-600/10 blur-[100px]"
      />
      <div className="relative flex flex-col items-center gap-4 text-center">
        <div className="grid h-16 w-16 place-items-center rounded-2xl bg-[#e6ebf2] shadow-neu">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-brand-700 to-brand-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]">
            <svg viewBox="0 0 24 24" className="h-7 w-7 text-white" aria-hidden="true">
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
        </div>
        <Loader2 size={22} className="animate-spin text-brand-700" aria-hidden="true" />
        <p className="text-sm font-medium text-ink-600">{label || t('common.loading')}</p>
      </div>
    </div>
  )
}
