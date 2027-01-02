import {
  CloudRain,
  Droplets,
  Info,
  MapPin,
  Radar,
  Thermometer,
} from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'
import useLiveWeather from '../../hooks/useLiveWeather'
import { metric } from '../../utils/format'

/**
 * Floating live-weather card for the landing hero.
 * Shows the current Open-Meteo conditions for the default ward alongside a
 * decorative ward map. Styled as a crisp frosted-white sheet with a clean dark
 * drop shadow so it floats legibly over the dark river hero photograph.
 */
export default function FloodPreviewCard() {
  const { t } = useLanguage()
  const { live, loading, error } = useLiveWeather({ useDefault: true })

  const current = live?.current
  const rainfall = live?.rainfall
  const isLive = live?.is_live === true
  const cached = isLive && live?.cache?.hit === true
  const unavailable = Boolean(error && !live)

  const temperature =
    current?.temperature_c !== null && current?.temperature_c !== undefined
      ? `${Math.round(Number(current.temperature_c))}°C`
      : '—'
  const last24 = metric(rainfall?.last_24h_mm, 1)
  const next24 = metric(rainfall?.next_24h_mm, 1)
  const humidity =
    current?.humidity_pct !== null && current?.humidity_pct !== undefined
      ? `${Math.round(Number(current.humidity_pct))}%`
      : '—'

  const status =
    loading && !live
      ? {
          label: t('landing.preview.loading'),
          tone: 'border-sky-700/30 bg-sky-50 text-sky-900',
          dot: 'bg-sky-600',
        }
      : unavailable
        ? {
            label: t('landing.preview.unavailable'),
            tone: 'border-amber-700/35 bg-amber-50 text-amber-900',
            dot: 'bg-amber-600',
          }
        : cached
          ? {
              label: t('landing.preview.cachedBadge'),
              tone: 'border-sky-700/30 bg-sky-50 text-sky-900',
              dot: 'bg-sky-600',
            }
          : isLive
            ? {
                label: t('landing.preview.liveBadge'),
                tone: 'border-emerald-700/30 bg-emerald-50 text-emerald-900',
                dot: 'bg-emerald-600',
              }
            : {
              label: t('landing.preview.fallbackBadge'),
              tone: 'border-amber-700/35 bg-amber-50 text-amber-900',
              dot: 'bg-amber-600',
            }

  const indicators = [
    {
      key: 'temperature',
      icon: Thermometer,
      label: t('landing.preview.temperatureLabel'),
      value: temperature,
      iconTile: 'text-rose-700',
      valueClass: 'text-rose-800',
      dot: 'bg-rose-500',
      halo: 'bg-rose-500/10',
    },
    {
      key: 'rainLast',
      icon: CloudRain,
      label: t('landing.preview.rainLastLabel'),
      value: last24 !== null ? t('weather.mm', { value: last24 }) : '—',
      iconTile: 'text-teal-700',
      valueClass: 'text-teal-800',
      dot: 'bg-teal-600',
      halo: 'bg-teal-600/10',
    },
    {
      key: 'rainNext',
      icon: CloudRain,
      label: t('landing.preview.rainNextLabel'),
      value: next24 !== null ? t('weather.mm', { value: next24 }) : '—',
      iconTile: 'text-blue-700',
      valueClass: 'text-blue-800',
      dot: 'bg-blue-600',
      halo: 'bg-blue-600/10',
    },
    {
      key: 'humidity',
      icon: Droplets,
      label: t('landing.preview.humidityLabel'),
      value: humidity,
      iconTile: 'text-indigo-700',
      valueClass: 'text-indigo-800',
      dot: 'bg-indigo-500',
      halo: 'bg-indigo-500/10',
    },
  ]

  return (
    <div className="relative mx-auto w-full max-w-xl lg:max-w-none lg:animate-float-slow">
      {/* Frosted-white hero sheet with a clean dark drop shadow (no white
          neumorphic halo against the dark river photo). */}
      <div className="hero-floating-card relative rounded-[1.75rem] p-2">
        <div className="relative overflow-hidden rounded-[1.45rem] p-5 sm:p-6 lg:p-4 xl:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="icon-tile h-11 w-11 rounded-2xl text-teal-700">
                <Radar size={20} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[15px] font-bold text-ink-950">{t('landing.preview.title')}</p>
                <p className="mt-0.5 truncate text-xs font-medium text-ink-600">{t('landing.preview.subtitle')}</p>
              </div>
            </div>
            <span
              className={`badge-pill shrink-0 normal-case tracking-wide ${status.tone}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} aria-hidden="true" />
              {status.label}
            </span>
          </div>

          {/* Fixed 480:280 aspect ratio keeps SVG coordinates aligned with HTML markers */}
          <div className="relative mt-4 aspect-[480/280] w-full overflow-hidden rounded-2xl border border-ink-950/15 bg-[#edf4ef] sm:mt-5 lg:mt-3.5 xl:mt-4">
            <svg
              viewBox="0 0 480 280"
              className="absolute inset-0 h-full w-full"
              aria-hidden="true"
              focusable="false"
            >
              <defs>
                <linearGradient id="js-river" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#9ccfd0" stopOpacity="0.95" />
                  <stop offset="55%" stopColor="#63a5a9" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#3f8289" stopOpacity="0.95" />
                </linearGradient>
                <radialGradient id="js-radar-fill" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#135d47" stopOpacity="0.2" />
                  <stop offset="60%" stopColor="#135d47" stopOpacity="0.06" />
                  <stop offset="100%" stopColor="#135d47" stopOpacity="0" />
                </radialGradient>
              </defs>

              <rect width="480" height="280" fill="#edf4ef" />

              {/* High-ground / green cover patches */}
              <g fill="#d5e6d8">
                <path d="M 0 0 H 152 C 132 36 92 54 44 52 C 24 51 10 46 0 38 Z" opacity="0.9" />
                <path d="M 480 196 C 430 196 386 214 360 244 C 346 260 340 270 338 280 H 480 Z" opacity="0.85" />
                <path d="M 204 0 H 302 C 292 22 264 36 232 32 C 216 30 206 20 204 0 Z" opacity="0.6" />
              </g>
              {/* Contour lines on the green cover */}
              <g fill="none" stroke="rgba(15,76,58,0.16)" strokeWidth="1">
                <path d="M 14 12 C 58 34 104 34 140 10" />
                <path d="M 384 268 C 408 242 438 226 472 222" />
                <path d="M 222 8 C 250 22 276 22 296 8" />
              </g>

              {/* Stylised river — a broad calm bend across the ward sketch */}
              <path
                d="M -20 186 C 72 148 130 204 216 172 C 292 144 342 102 500 142"
                fill="none"
                stroke="url(#js-river)"
                strokeWidth="34"
                strokeLinecap="round"
              />
              <path
                d="M -20 186 C 72 148 130 204 216 172 C 292 144 342 102 500 142"
                fill="none"
                stroke="rgba(255,255,255,0.55)"
                strokeWidth="1.6"
                strokeDasharray="8 12"
                strokeLinecap="round"
              />
              <path
                d="M -20 176 C 72 138 130 194 216 162 C 292 134 342 92 500 132"
                fill="none"
                stroke="rgba(255,255,255,0.32)"
                strokeWidth="6"
                strokeLinecap="round"
              />

              {/* Abstract ward shapes */}
              <g fill="rgba(255,255,255,0.55)" stroke="rgba(15,76,58,0.26)" strokeWidth="1.1">
                <path d="M 36 54 L 148 42 L 206 86 L 184 124 L 86 124 Z" />
                <path d="M 224 52 L 362 40 L 424 84 L 384 116 L 302 98 Z" />
                <path d="M 56 222 L 168 206 L 242 238 L 112 264 Z" />
                <path d="M 300 214 L 410 200 L 468 236 L 362 260 Z" />
              </g>
              <g fill="none" stroke="rgba(20,24,22,0.2)" strokeWidth="1.1">
                <path d="M 148 42 L 184 124 M 224 52 L 302 98 L 384 116 M 56 222 L 112 264 M 300 214 L 362 260" />
              </g>

              {/* Radar rings centred at (300, 140) */}
              <g transform="translate(300 140)">
                <circle r="130" fill="url(#js-radar-fill)" />
                <circle
                  r="42"
                  fill="none"
                  stroke="rgba(15,76,58,0.38)"
                  strokeWidth="1"
                  strokeDasharray="3 6"
                />
                <circle
                  r="84"
                  fill="none"
                  stroke="rgba(47,111,106,0.34)"
                  strokeWidth="1"
                  strokeDasharray="3 6"
                />
                <circle
                  r="126"
                  fill="none"
                  stroke="rgba(31,138,99,0.26)"
                  strokeWidth="1"
                  strokeDasharray="3 6"
                />
                <line x1="-130" y1="0" x2="130" y2="0" stroke="rgba(15,76,58,0.14)" strokeWidth="1" />
                <line x1="0" y1="-130" x2="0" y2="130" stroke="rgba(15,76,58,0.14)" strokeWidth="1" />
              </g>
            </svg>

            {/* Rotating sweep: 54.2% width = 260/480, centred on radar origin */}
            <div
              aria-hidden="true"
              className="radar-sweep pointer-events-none absolute left-[62.5%] top-1/2 aspect-square w-[54.2%] rounded-full opacity-80"
            />

            <span className="badge-pill absolute left-2.5 top-2.5 border-brand-700/30 text-brand-900">
              <MapPin size={11} aria-hidden="true" />
              {t('landing.preview.mapLabel')}
            </span>
            <span className="badge-pill absolute right-2.5 top-2.5 border-emerald-700/35 text-emerald-900">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
              {t('landing.preview.sourceLabel')}
            </span>

            {/* Decorative ward markers */}
            <span
              aria-hidden="true"
              className="absolute left-[62.5%] top-1/2 flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
            >
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-500 opacity-50" />
              <span className="relative inline-flex h-3 w-3 rounded-full border-2 border-white bg-amber-600 shadow-[0_2px_10px_rgba(180,83,9,0.55)]" />
            </span>
            <span
              aria-hidden="true"
              className="absolute left-[27%] top-[58%] flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
            >
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-600 opacity-40 [animation-delay:1.2s]" />
              <span className="relative inline-flex h-3 w-3 rounded-full border-2 border-white bg-emerald-700 shadow-[0_2px_10px_rgba(4,120,87,0.55)]" />
            </span>
            <span
              aria-hidden="true"
              className="absolute left-[81%] top-[31%] flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
            >
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full border-2 border-white bg-rose-600 shadow-[0_2px_10px_rgba(190,18,60,0.55)]" />
            </span>
          </div>

          {/* Four live Open-Meteo readings for the default ward */}
          <div className="mt-4 grid grid-cols-2 gap-2.5 lg:mt-3 lg:gap-2 xl:mt-3.5 xl:gap-2.5">
            {indicators.map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.key}
                  className="relative overflow-hidden rounded-xl border border-white/60 bg-[#e6ebf2] p-3 shadow-[inset_2px_2px_5px_rgba(163,177,198,0.42),inset_-2px_-2px_5px_rgba(255,255,255,0.85)] sm:p-3.5 lg:p-2.5 xl:p-3"
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute -right-6 -top-6 h-16 w-16 rounded-full blur-xl ${item.halo}`}
                  />
                  <div className="relative flex items-center justify-between gap-2">
                    <span
                      className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#e6ebf2] shadow-[2px_2px_5px_rgba(163,177,198,0.4),-2px_-2px_5px_rgba(255,255,255,0.82)] lg:h-6 lg:w-6 xl:h-7 xl:w-7 ${item.iconTile}`}
                    >
                      <Icon size={15} aria-hidden="true" />
                    </span>
                    <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                      <span
                        className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-50 ${item.dot}`}
                      />
                      <span className={`relative inline-flex h-2 w-2 rounded-full ${item.dot}`} />
                    </span>
                  </div>
                  <p className="relative mt-2.5 text-[11px] font-semibold leading-snug text-ink-800 sm:text-xs lg:mt-2 xl:mt-2.5">
                    {item.label}
                  </p>
                  <p
                    className={`relative mt-1 text-[13px] font-bold leading-tight sm:text-sm ${item.valueClass}`}
                  >
                    {item.value}
                  </p>
                </div>
              )
            })}
          </div>

          <p className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-ink-600 lg:mt-3 xl:mt-3.5">
            <Info size={14} className="mt-0.5 shrink-0 text-brand-700" aria-hidden="true" />
            <span>{t('landing.preview.footnote')}</span>
          </p>
        </div>
      </div>
    </div>
  )
}
