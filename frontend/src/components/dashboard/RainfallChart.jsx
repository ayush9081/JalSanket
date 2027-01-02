import { useMemo } from 'react'
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useLanguage } from '../../context/LanguageContext'
import { formatDayLabel, formatHourLabel } from '../../utils/format'

function ChartTooltip({ active, payload, t }) {
  if (!active || !payload || payload.length === 0) return null
  const point = payload[0]?.payload
  if (!point) return null
  return (
    <div className="rounded-xl border border-brand-600/35 bg-white/95 px-3 py-2.5 text-xs shadow-card-deep">
      <p className="font-display text-[13px] font-bold text-ink-950">
        {t('weather.chart.tooltipTime', { day: point.day, time: point.hour })}
      </p>
      <div className="mt-1.5 space-y-1 text-ink-900">
        <p className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-brand-700" aria-hidden="true" />
            {t('weather.chart.tooltipRain')}
          </span>
          <span className="font-semibold text-ink-950">
            {t('weather.mm', { value: point.rain.toFixed(1) })}
          </span>
        </p>
        <p className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-600" aria-hidden="true" />
            {t('weather.chart.tooltipProb')}
          </span>
          <span className="font-semibold text-ink-950">
            {point.prob === null || point.prob === undefined
              ? '—'
              : t('weather.chanceUnit', { value: Math.round(point.prob) })}
          </span>
        </p>
        <p className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-ink-400" aria-hidden="true" />
            {t('weather.chart.tooltipTemp')}
          </span>
          <span className="font-semibold text-ink-950">
            {point.temp === null || point.temp === undefined
              ? '—'
              : `${Math.round(point.temp)}°C`}
          </span>
        </p>
      </div>
    </div>
  )
}

/**
 * Next-24-hour rainfall chart: hourly rainfall (bars, mm) plus the chance of
 * rain (line, %) from the same weather snapshot. Pure presentation — the parent
 * supplies the source note and fallback notice.
 */
export default function RainfallChart({ hourly, className = '' }) {
  const { t, language } = useLanguage()

  const data = useMemo(() => {
    if (!Array.isArray(hourly)) return []
    return hourly.map((point, index) => ({
      key: `${point.time || 'hour'}-${index}`,
      hour: formatHourLabel(point.time, language) || String(index),
      day: formatDayLabel(point.time, language),
      rain: Number.isFinite(Number(point.precipitation_mm))
        ? Number(point.precipitation_mm)
        : 0,
      prob:
        point.probability_pct === null || point.probability_pct === undefined
          ? null
          : Number(point.probability_pct),
      temp:
        point.temperature_c === null || point.temperature_c === undefined
          ? null
          : Number(point.temperature_c),
    }))
  }, [hourly, language])

  const total = useMemo(
    () => data.reduce((sum, point) => sum + (point.rain || 0), 0),
    [data],
  )

  if (data.length === 0) {
    return (
      <p className={`rounded-2xl border border-ink-950/10 bg-white/70 p-4 text-sm text-ink-600 ${className}`}>
        {t('weather.chart.empty')}
      </p>
    )
  }

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-medium text-ink-600 sm:gap-x-4 sm:gap-y-1.5 sm:text-[11px]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-gradient-to-b from-brand-700 to-indigo-600" aria-hidden="true" />
          {t('weather.chart.rainLegend')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full bg-amber-600" aria-hidden="true" />
          {t('weather.chart.probLegend')}
        </span>
        <span className="ml-auto font-semibold text-ink-700">
          {t('weather.chart.total', { value: t('weather.mm', { value: total.toFixed(1) }) })}
        </span>
      </div>

      <div className="mt-1.5 h-[200px] w-full min-w-0 sm:mt-2 sm:h-[270px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="jsRainGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2C8264" stopOpacity={0.95} />
                <stop offset="100%" stopColor="#0F4C3A" stopOpacity={0.72} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="rgba(20, 24, 22, 0.10)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="hour"
              tick={{ fontSize: 11, fill: '#5B6861' }}
              tickLine={false}
              axisLine={{ stroke: 'rgba(20, 24, 22, 0.16)' }}
              interval="preserveStartEnd"
              minTickGap={16}
              tickMargin={8}
            />
            <YAxis
              yAxisId="rain"
              width={44}
              tick={{ fontSize: 11, fill: '#0F4C3A' }}
              tickLine={false}
              axisLine={false}
              allowDecimals
              domain={[0, (dataMax) => Math.max(2, Math.ceil(dataMax || 0))]}
            />
            <YAxis
              yAxisId="prob"
              orientation="right"
              width={38}
              domain={[0, 100]}
              ticks={[0, 50, 100]}
              tick={{ fontSize: 11, fill: '#9A641C' }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(value) => `${value}%`}
            />
            <Tooltip
              content={<ChartTooltip t={t} />}
              cursor={{ fill: 'rgba(15,76,58, 0.08)' }}
              isAnimationActive={false}
            />
            <Bar
              yAxisId="rain"
              dataKey="rain"
              name={t('weather.chart.rainLegend')}
              fill="url(#jsRainGradient)"
              radius={[4, 4, 0, 0]}
              maxBarSize={16}
              isAnimationActive={false}
            />
            <Line
              yAxisId="prob"
              type="monotone"
              dataKey="prob"
              name={t('weather.chart.probLegend')}
              stroke="#B45309"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, fill: '#B45309', stroke: '#FBFAF7', strokeWidth: 2 }}
              connectNulls
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {total === 0 ? (
        <p className="mt-1 text-xs leading-relaxed text-ink-600">{t('weather.chart.noRainNote')}</p>
      ) : null}
    </div>
  )
}
