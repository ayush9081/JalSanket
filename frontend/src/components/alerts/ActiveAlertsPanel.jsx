import {
  CheckCircle2,
  Clock3,
  CloudRain,
  FlaskConical,
  Info,
  Loader2,
  Mail,
  MapPin,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'
import { formatDateTime, formatTime, metric } from '../../utils/format'

const LEVEL_ORDER = { low: 0, moderate: 1, high: 2, critical: 3 }

const LEVEL_TONES = {
  low: {
    badge: 'border-emerald-600/30 bg-emerald-600/10 text-emerald-800',
    panel: 'border-emerald-600/25 bg-emerald-600/[0.06]',
    dot: 'bg-emerald-600',
  },
  moderate: {
    badge: 'border-sky-600/30 bg-sky-600/10 text-sky-800',
    panel: 'border-sky-600/25 bg-sky-600/[0.06]',
    dot: 'bg-sky-600',
  },
  high: {
    badge: 'border-amber-600/40 bg-amber-500/15 text-amber-900',
    panel: 'border-amber-600/35 bg-amber-500/[0.08]',
    dot: 'bg-amber-500',
  },
  critical: {
    badge: 'border-rose-600/40 bg-rose-600/10 text-rose-800',
    panel: 'border-rose-600/35 bg-rose-600/[0.07]',
    dot: 'bg-rose-600',
  },
}

const EMAIL_STATUS_KEYS = ['sent', 'partial', 'failed', 'unconfigured']
const TEST_STATUS_KEYS = ['sent', 'partial', 'failed', 'unconfigured']
const TIP_KEYS = {
  high: ['tip1', 'tip2', 'tip3', 'tip4'],
  critical: ['tip1', 'tip2', 'tip3', 'tip4'],
}
const TEST_TONES = {
  sent: 'border-emerald-600/30 bg-emerald-600/[0.07] text-emerald-900',
  partial: 'border-amber-600/35 bg-amber-500/[0.08] text-amber-900',
  failed: 'border-rose-600/35 bg-rose-600/[0.08] text-rose-900',
  unconfigured: 'border-amber-600/35 bg-amber-500/[0.08] text-amber-900',
}

function toneFor(level) {
  return LEVEL_TONES[level] || LEVEL_TONES.low
}

/**
 * Feature 2 — live rainfall alerts panel for the Dashboard.
 *
 * Reads state from `useAlerts()` (passed in as `state`) so the Dashboard's
 * refresh action can re-check the same area. Every level is labelled honestly;
 * fallback estimates are never shown as active alerts, and Test Alert results
 * report the real email delivery status.
 */
export default function ActiveAlertsPanel({ state }) {
  const { t, language } = useLanguage()
  const {
    canRun,
    areaName,
    evaluation,
    alerts,
    loading,
    refreshing,
    activeError,
    evaluateError,
    refresh,
    testAlert,
  } = state

  const hasActive = alerts.length > 0
  const topActiveLevel = alerts.reduce(
    (highest, alert) =>
      (LEVEL_ORDER[alert.level] || 0) > (LEVEL_ORDER[highest] || 0) ? alert.level : highest,
    'low',
  )
  const evaluatedLevel = evaluation?.level || null
  const bannerLevel = hasActive ? topActiveLevel : evaluation?.is_live ? evaluatedLevel : null
  const tipLevel = hasActive && TIP_KEYS[topActiveLevel] ? topActiveLevel : null

  const showError =
    !loading && canRun && !evaluation && Boolean(activeError || evaluateError)
  const showPartialError = showError && hasActive
  const showUnavailable = !loading && !canRun
  const showCurrent = !loading && Boolean(evaluation)

  let stateKey = 'clear'
  if (loading) stateKey = 'loading'
  else if (showUnavailable) stateKey = 'unavailable'
  else if (showError) stateKey = 'error'
  else if (hasActive) stateKey = 'active'
  else if (evaluation && !evaluation.is_live) stateKey = 'fallback'

  // ---- Test Alert presentation -------------------------------------------
  const result = testAlert.result
  const delivery = result?.email || null
  const deliveryStatus =
    delivery && TEST_STATUS_KEYS.includes(delivery.status) ? delivery.status : null
  const provider = delivery?.provider || t('alertsEngine.test.providerUnknown')
  const recipients = delivery?.recipients || []
  const testBusy = testAlert.sending
  const testCoolingDown = testAlert.cooldownRemaining > 0
  const testDisabled = testBusy || testCoolingDown
  const testButtonLabel = testBusy
    ? t('alertsEngine.test.sending')
    : testCoolingDown
      ? t('alertsEngine.test.cooldown', { seconds: testAlert.cooldownRemaining })
      : t('alertsEngine.test.button')
  const testError = testAlert.error
  const testErrorText =
    testError?.code === 'test_alert_cooldown'
      ? t('alertsEngine.test.cooldownError', {
          seconds: testError.retryAfter || testAlert.cooldownRemaining || 30,
        })
      : testError?.code === 'network'
        ? t('alertsEngine.test.networkError')
        : testError
          ? t('alertsEngine.test.genericError')
          : ''

  const unit = t('alertsEngine.unitMm')

  const alertsList = hasActive ? (
    <div className="mt-4" data-role="active-alert-list">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-base font-bold text-ink-950">
          {t('alertsEngine.activeTitle', { area: alerts[0].area_name || areaName })}
        </h3>
        <span className="eyebrow" data-role="active-alert-count">
          {t('alertsEngine.activeCount', { count: alerts.length })}
        </span>
      </div>
      <div className="mt-2.5 space-y-3">
        {alerts.map((alert) => {
          const alertTone = toneFor(alert.level)
          const emailStatusKey = EMAIL_STATUS_KEYS.includes(alert.last_email_status)
            ? alert.last_email_status
            : 'none'
          return (
            <article
              key={alert.id}
              data-role="active-alert"
              data-alert-id={alert.id}
              data-alert-level={alert.level}
              className={`rounded-2xl border p-3.5 sm:p-4 ${alertTone.panel}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-words font-display text-base font-bold text-ink-950">
                    {alert.area_name}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-700">
                    {metric(alert.rainfall_mm, 1)} {unit} ·{' '}
                    {t(`alertsEngine.basisLabels.${alert.rainfall_basis}`)}
                  </p>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${alertTone.badge}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${alertTone.dot}`} aria-hidden="true" />
                  {t(`alertsEngine.levelLabels.${alert.level}`)}
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-ink-600">
                <span>
                  {t('alertsEngine.triggeredAt', {
                    time: formatDateTime(alert.triggered_at, language),
                  })}
                </span>
                <span>
                  {t('alertsEngine.activeUpdated', {
                    time: formatDateTime(alert.updated_at, language),
                  })}
                </span>
                <span>
                  {t('alertsEngine.activeExpiry', {
                    time: formatDateTime(alert.expires_at, language),
                  })}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-700">
                <span className="inline-flex items-center gap-1">
                  <Mail size={12} aria-hidden="true" />
                  {t('alertsEngine.emailStatus', {
                    status: t(`alertsEngine.emailStatusLabels.${emailStatusKey}`),
                  })}
                </span>
                {alert.last_notified_at ? (
                  <span>
                    {t('alertsEngine.notifiedAt', {
                      time: formatDateTime(alert.last_notified_at, language),
                    })}
                  </span>
                ) : null}
              </div>
            </article>
          )
        })}
      </div>
      <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-600">
        <Info size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span>{t('alertsEngine.emailSentSummary')}</span>
      </p>

      {tipLevel ? (
        <div
          className="mt-3 rounded-2xl border border-ink-950/10 bg-white/70 p-3.5 sm:p-4"
          data-role="alert-safety-tips"
        >
          <p className="flex items-center gap-1.5 font-display text-sm font-bold text-ink-950">
            <ShieldCheck size={15} className="shrink-0 text-brand-700" aria-hidden="true" />
            {t('alertsEngine.tipsTitle')}
          </p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-ink-700 marker:text-ink-400">
            {TIP_KEYS[tipLevel].map((key) => (
              <li key={key}>{t(`alertsEngine.tips.${tipLevel}.${key}`)}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  ) : null

  return (
    <section
      id="active-alerts"
      data-role="alert-engine-panel"
      data-alert-state={stateKey}
      data-alert-level={bannerLevel || ''}
      data-alert-live={
        evaluation ? String(Boolean(evaluation.is_live)) : hasActive ? 'true' : ''
      }
      aria-labelledby="active-alerts-title"
      aria-busy={loading ? 'true' : undefined}
      className="glass-panel mt-5 overflow-hidden p-4 sm:p-6"
    >
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <span className="eyebrow">
            <CloudRain size={12} aria-hidden="true" />
            {t('alertsEngine.eyebrow')}
          </span>
          <h2
            id="active-alerts-title"
            className="mt-3 font-display text-xl font-bold tracking-tight text-ink-950"
          >
            {t('alertsEngine.title')}
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-600">
            {t('alertsEngine.subtitle')}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {areaName ? (
            <span
              className="inline-flex min-h-[36px] max-w-full items-center gap-1.5 rounded-full border border-ink-950/15 bg-[rgba(251,250,247,0.92)] px-3 py-1.5 text-[11px] font-semibold text-ink-800"
              data-role="alert-area"
            >
              <MapPin size={12} className="shrink-0" aria-hidden="true" />
              <span className="truncate">
                {t('alertsEngine.areaLabel')}: {areaName}
              </span>
            </span>
          ) : null}
          <button
            type="button"
            onClick={refresh}
            disabled={refreshing || loading || !canRun}
            data-action="refresh-alerts"
            className="btn btn-secondary min-h-[44px] shrink-0 px-3 py-2 text-xs"
          >
            <RefreshCw
              size={14}
              className={refreshing ? 'animate-spin' : undefined}
              aria-hidden="true"
            />
            {refreshing ? t('alertsEngine.refreshing') : t('alertsEngine.refresh')}
          </button>
        </div>
      </div>

      {/* Loading */}
      {loading ? (
        <div
          className="mt-5 flex items-center gap-2.5 rounded-2xl border border-ink-950/10 bg-white/70 px-4 py-5 text-sm text-ink-700"
          data-role="alert-loading"
          aria-live="polite"
        >
          <Loader2 size={18} className="shrink-0 animate-spin text-brand-700" aria-hidden="true" />
          <span>{t('alertsEngine.loading', { area: areaName || '…' })}</span>
        </div>
      ) : null}

      {/* No usable location */}
      {showUnavailable ? (
        <p
          className="mt-5 flex items-start gap-2 rounded-2xl border border-ink-950/10 bg-white/70 px-4 py-4 text-sm leading-relaxed text-ink-700"
          data-role="alert-unavailable"
        >
          <Info size={16} className="mt-0.5 shrink-0 text-brand-700" aria-hidden="true" />
          <span>{t('alertsEngine.noLocation')}</span>
        </p>
      ) : null}

      {/* Error (no evaluation available) */}
      {showError ? (
        <div
          role="alert"
          data-role="alert-error"
          className="mt-5 rounded-2xl border border-rose-600/30 bg-rose-600/10 p-4 text-sm text-rose-900"
        >
          <p className="flex items-center gap-2 font-display text-base font-bold">
            <TriangleAlert size={18} className="shrink-0 text-rose-700" aria-hidden="true" />
            {showPartialError ? t('alertsEngine.partialError') : t('alertsEngine.errorTitle')}
          </p>
          {showPartialError ? null : (
            <p className="mt-1 text-xs leading-relaxed text-rose-800/85">
              {t('alertsEngine.errorText')}
            </p>
          )}
          <button
            type="button"
            onClick={refresh}
            className="btn btn-secondary mt-3 min-h-[44px] px-4 py-2 text-xs"
          >
            <RefreshCw size={14} aria-hidden="true" />
            {t('alertsEngine.retry')}
          </button>
        </div>
      ) : null}

      {/* Current live rainfall check */}
      {showCurrent ? (
        <div
          className={`mt-5 rounded-2xl border p-4 sm:p-5 ${
            evaluation.is_live ? toneFor(evaluation.level).panel : 'border-amber-600/35 bg-amber-500/[0.08]'
          }`}
          data-role="alert-current"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink-600">
                {t('alertsEngine.currentTitle')}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span
                  data-role="alert-current-level"
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${toneFor(evaluation.level).badge}`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${toneFor(evaluation.level).dot}`}
                    aria-hidden="true"
                  />
                  {t(`alertsEngine.levelLabels.${evaluation.level}`)}
                </span>
                {evaluation.is_live ? (
                  <span
                    data-role="alert-source"
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-600/25 bg-emerald-600/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-800"
                  >
                    <Radio size={11} aria-hidden="true" />
                    {t('alertsEngine.liveBadge')}
                  </span>
                ) : (
                  <span
                    data-role="alert-source"
                    className="inline-flex items-center gap-1 rounded-full border border-amber-600/35 bg-amber-500/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-900"
                  >
                    <TriangleAlert size={11} aria-hidden="true" />
                    {t('alertsEngine.fallbackBadge')}
                  </span>
                )}
              </div>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink-600">
                {t('alertsEngine.rainfall')}
              </p>
              <p
                className="mt-0.5 font-display text-2xl font-extrabold tracking-tight text-ink-950 sm:text-3xl"
                data-role="alert-rainfall-mm"
              >
                {metric(evaluation.rainfall_mm, 1)}{' '}
                <span className="text-sm font-bold text-ink-600">{unit}</span>
              </p>
            </div>
          </div>

          <p className="mt-2.5 text-sm leading-relaxed text-ink-800">
            {evaluation.is_live
              ? t(`alertsEngine.levelHints.${evaluation.level}`)
              : t('alertsEngine.fallbackTitle')}
          </p>

          {evaluation.is_live ? (
            <>
              <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-ink-950/[0.08] bg-white/70 px-3 py-2">
                  <dt className="text-[11px] text-ink-600">{t('alertsEngine.observed')}</dt>
                  <dd className="text-xs font-semibold text-ink-900">
                    {metric(evaluation.observed_24h_mm, 1)} {unit}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl border border-ink-950/[0.08] bg-white/70 px-3 py-2">
                  <dt className="text-[11px] text-ink-600">{t('alertsEngine.forecast')}</dt>
                  <dd className="text-xs font-semibold text-ink-900">
                    {metric(evaluation.forecast_24h_mm, 1)} {unit}
                  </dd>
                </div>
              </dl>
              <p className="mt-2 text-xs leading-relaxed text-ink-600">
                {t('alertsEngine.basisLine', {
                  basis: t(`alertsEngine.basisLabels.${evaluation.rainfall_basis}`),
                })}
              </p>
            </>
          ) : (
            <div
              className="mt-3 rounded-xl border border-amber-600/30 bg-white/70 px-3 py-2.5 text-xs leading-relaxed text-amber-900"
              data-role="alert-fallback-note"
            >
              <p>{t('alertsEngine.fallbackText', { area: evaluation.area_name || areaName })}</p>
              {evaluation.fallback_reason ? (
                <p className="mt-1 text-[11px] text-amber-800/80">
                  {t('alertsEngine.fallbackReason', { reason: evaluation.fallback_reason })}
                </p>
              ) : null}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-600">
            <span className="inline-flex items-center gap-1">
              <Clock3 size={12} aria-hidden="true" />
              {t('alertsEngine.checkedAt', {
                time: formatTime(evaluation.evaluated_at, language),
              })}
            </span>
          </div>
        </div>
      ) : null}

      {/* Active alerts or honest clear state */}
      {!loading && !showUnavailable ? alertsList : null}

      {!loading &&
      !showUnavailable &&
      !showError &&
      evaluation?.is_live &&
      !hasActive &&
      ['low', 'moderate'].includes(evaluation.level) ? (
        <div
          className="mt-4 rounded-2xl border border-emerald-600/25 bg-emerald-600/[0.06] p-4"
          data-role="alert-clear"
        >
          <p className="flex items-start gap-2 font-display text-base font-bold text-emerald-900">
            <CheckCircle2
              size={18}
              className="mt-0.5 shrink-0 text-emerald-700"
              aria-hidden="true"
            />
            {t('alertsEngine.clearTitle', { area: evaluation.area_name || areaName })}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-emerald-800/85">
            {t('alertsEngine.clearText', {
              level: t(`alertsEngine.levelLabels.${evaluation.level}`),
              mm: metric(evaluation.rainfall_mm, 1),
            })}
          </p>
        </div>
      ) : null}

      {showCurrent && !evaluation.is_live && !hasActive ? (
        <p
          className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-600/30 bg-amber-500/[0.06] px-3.5 py-3 text-xs leading-relaxed text-amber-900"
          data-role="alert-fallback-summary"
        >
          <Info size={15} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
          <span>{t('alertsEngine.fallbackText', { area: evaluation.area_name || areaName })}</span>
        </p>
      ) : null}

      {/* Manual Test Alert */}
      <div
        className="mt-5 rounded-2xl border border-ink-950/10 bg-white/75 p-4"
        data-role="test-alert-box"
        data-test-state={
          testBusy ? 'sending' : result ? `result-${deliveryStatus || 'unknown'}` : testError ? 'error' : 'idle'
        }
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-display text-sm font-bold text-ink-950">
              <FlaskConical size={15} className="shrink-0 text-brand-700" aria-hidden="true" />
              {t('alertsEngine.test.title')}
            </p>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-600">
              {t('alertsEngine.test.text')}
            </p>
          </div>
          <button
            type="button"
            onClick={testAlert.send}
            disabled={testDisabled}
            data-action="send-test-alert"
            className="btn btn-secondary min-h-[44px] shrink-0 px-4 py-2 text-xs"
          >
            {testBusy ? (
              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            ) : (
              <Send size={14} aria-hidden="true" />
            )}
            {testButtonLabel}
          </button>
        </div>

        {result && deliveryStatus ? (
          <div
            role="status"
            data-role="test-alert-result"
            data-email-status={deliveryStatus}
            className={`mt-3 rounded-xl border px-3.5 py-3 text-xs leading-relaxed ${TEST_TONES[deliveryStatus]}`}
          >
            <p className="flex items-center gap-1.5 font-display text-sm font-bold">
              {deliveryStatus === 'sent' ? (
                <CheckCircle2 size={15} className="shrink-0" aria-hidden="true" />
              ) : (
                <TriangleAlert size={15} className="shrink-0" aria-hidden="true" />
              )}
              {t(`alertsEngine.test.resultTitles.${deliveryStatus}`)}
            </p>
            <p className="mt-1">
              {t('alertsEngine.test.simulatedLine', { area: result.area_name })}
            </p>
            <p className="mt-1">
              {t(`alertsEngine.test.status.${deliveryStatus}`, {
                sent: delivery.recipients_sent ?? 0,
                total: delivery.recipients_total ?? 0,
                failed: delivery.recipients_failed ?? 0,
                provider,
              })}
            </p>
            {recipients.length > 0 ? (
              <div className="mt-1.5">
                <p className="font-semibold">{t('alertsEngine.test.recipientsLabel')}</p>
                <ul className="mt-0.5 space-y-0.5">
                  {recipients.map((recipient, index) => (
                    <li
                      key={`${recipient.role}-${index}`}
                      className="flex min-w-0 items-center gap-1.5"
                    >
                      <Mail size={11} className="shrink-0" aria-hidden="true" />
                      <span className="min-w-0 break-words">
                        {t('alertsEngine.test.recipientLine', {
                          role: t(
                            `alertsEngine.test.role.${recipient.role === 'circle' ? 'circle' : 'self'}`,
                          ),
                          name: recipient.name,
                          email: recipient.email_masked,
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <p className="mt-1.5 text-[11px] opacity-80">{t('alertsEngine.test.simulatedNotice')}</p>
          </div>
        ) : null}

        {testError ? (
          <p
            role="alert"
            data-role="test-alert-error"
            className="mt-3 flex items-start gap-2 rounded-xl border border-rose-600/30 bg-rose-600/10 px-3.5 py-2.5 text-xs leading-relaxed text-rose-800"
          >
            <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{testErrorText}</span>
          </p>
        ) : null}
      </div>

      {/* Prototype disclaimer */}
      <p className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-ink-600">
        <Info size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span>{t('alertsEngine.disclaimer')}</span>
      </p>
    </section>
  )
}
