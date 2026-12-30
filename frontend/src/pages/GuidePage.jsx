import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Backpack,
  CloudRain,
  Droplets,
  HeartHandshake,
  HeartPulse,
  Home,
  Info,
  ListChecks,
  Phone,
  PhoneCall,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Sunrise,
  TriangleAlert,
  Waves,
} from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'

const STORAGE_KEY = 'jalsanket_guide_checklists'

const SECTIONS = [
  { id: 'helplines', icon: PhoneCall },
  { id: 'before', icon: Sunrise },
  { id: 'during', icon: Waves },
  { id: 'after', icon: Home },
  { id: 'checklists', icon: ListChecks },
]

const HELPLINES = [
  {
    key: 'emergency112',
    number: '112',
    icon: Siren,
    tone: 'border-rose-600/35 bg-rose-600/10 text-rose-800',
    tile: 'border-rose-600/30 bg-rose-600/10 text-rose-700',
    ring: 'hover:border-rose-500/60',
  },
  {
    key: 'ambulance108',
    number: '108',
    icon: HeartPulse,
    tone: 'border-emerald-600/35 bg-emerald-600/10 text-emerald-800',
    tile: 'border-emerald-600/30 bg-emerald-600/10 text-emerald-700',
    ring: 'hover:border-emerald-500/60',
  },
  {
    key: 'police100',
    number: '100',
    icon: ShieldCheck,
    tone: 'border-blue-600/35 bg-blue-600/10 text-blue-800',
    tile: 'border-blue-600/30 bg-blue-600/10 text-blue-700',
    ring: 'hover:border-blue-500/60',
  },
  {
    key: 'fire101',
    number: '101',
    icon: Siren,
    tone: 'border-orange-600/35 bg-orange-600/10 text-orange-800',
    tile: 'border-orange-600/30 bg-orange-600/10 text-orange-700',
    ring: 'hover:border-orange-500/60',
  },
  {
    key: 'disaster1078',
    number: '1078',
    icon: CloudRain,
    tone: 'border-sky-600/35 bg-sky-600/10 text-sky-800',
    tile: 'border-sky-600/30 bg-sky-600/10 text-sky-700',
    ring: 'hover:border-sky-500/60',
  },
  {
    key: 'child1098',
    number: '1098',
    icon: HeartHandshake,
    tone: 'border-violet-600/35 bg-violet-600/10 text-violet-800',
    tile: 'border-violet-600/30 bg-violet-600/10 text-violet-700',
    ring: 'hover:border-violet-500/60',
  },
  {
    key: 'women181',
    number: '181',
    icon: HeartHandshake,
    tone: 'border-fuchsia-600/35 bg-fuchsia-600/10 text-fuchsia-800',
    tile: 'border-fuchsia-600/30 bg-fuchsia-600/10 text-fuchsia-700',
    ring: 'hover:border-fuchsia-500/60',
  },
]

const BEFORE_STEPS = ['1', '2', '3', '4', '5', '6', '7']
const DURING_STEPS = ['1', '2', '3', '4', '5', '6', '7']
const AFTER_STEPS = ['1', '2', '3', '4', '5', '6']

const KIT_ITEMS = [
  'water',
  'food',
  'documents',
  'medicines',
  'torch',
  'powerBank',
  'firstAid',
  'whistle',
  'clothes',
  'sanitation',
  'cash',
  'contacts',
]

const EVAC_ITEMS = [
  'alerts',
  'familyPlan',
  'routes',
  'shelter',
  'documents',
  'medicines',
  'utilities',
  'valuables',
  'pets',
  'neighbours',
  'charged',
  'leaveEarly',
]

function loadChecklists() {
  const empty = { kit: {}, evacuation: {} }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return empty
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return empty
    const sanitize = (source, ids) => {
      const out = {}
      if (!source || typeof source !== 'object') return out
      for (const id of ids) {
        if (source[id] === true) out[id] = true
      }
      return out
    }
    return {
      kit: sanitize(parsed.kit, KIT_ITEMS),
      evacuation: sanitize(parsed.evacuation, EVAC_ITEMS),
    }
  } catch {
    return empty
  }
}

function CheckList({ id, items, checked, onToggle, onReset, t, tone }) {
  const done = items.filter((item) => checked[item]).length
  const total = items.length
  const pct = Math.round((done / total) * 100)
  return (
    <article
      data-checklist={id}
      className="glass-card flex h-full min-w-0 flex-col p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className={`icon-tile ${tone.tile}`}>
            <Backpack size={19} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-ink-950 sm:text-lg">
              {t(`guidePage.checklists.${id}.title`)}
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-600">
              {t(`guidePage.checklists.${id}.subtitle`)}
            </p>
          </div>
        </div>
        <span
          data-role="checklist-progress"
          className="shrink-0 rounded-full border border-ink-950/15 bg-[rgba(251,250,247,0.92)] px-2.5 py-1 text-[11px] font-semibold text-ink-900"
        >
          {t('guidePage.checklists.progress', { done, total })}
        </span>
      </div>

      <div className="mt-4">
        <div
          className="h-2 w-full overflow-hidden rounded-full bg-white/85"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
          aria-label={t('guidePage.checklists.progressAria', {
            name: t(`guidePage.checklists.${id}.title`),
          })}
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${tone.bar}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <ul className="mt-3 flex-1 space-y-1">
        {items.map((item) => {
          const isDone = Boolean(checked[item])
          const inputId = `check-${id}-${item}`
          return (
            <li key={item}>
              <label
                htmlFor={inputId}
                className={`flex min-h-[48px] cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 text-sm leading-snug transition ${
                  isDone
                    ? 'border-emerald-600/25 bg-emerald-600/[0.06] text-ink-600'
                    : 'border-ink-950/[0.07] bg-white/65 text-ink-900 hover:border-ink-950/15'
                }`}
              >
                <input
                  id={inputId}
                  type="checkbox"
                  checked={isDone}
                  onChange={() => onToggle(id, item)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-600"
                />
                <span className={`min-w-0 break-words ${isDone ? 'line-through decoration-ink-500/70' : ''}`}>
                  {t(`guidePage.checklists.${id}.items.${item}`)}
                </span>
              </label>
            </li>
          )
        })}
      </ul>

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-ink-950/[0.07] pt-3">
        <p className="text-[11px] text-ink-600">
          {done === total
            ? t('guidePage.checklists.allDone')
            : t('guidePage.checklists.remaining', { count: total - done })}
        </p>
        <button
          type="button"
          onClick={() => onReset(id)}
          disabled={done === 0}
          data-action={`reset-${id}`}
          className="btn btn-ghost min-h-[44px] px-3 py-2 text-xs"
        >
          <RotateCcw size={13} aria-hidden="true" />
          {t('guidePage.checklists.reset')}
        </button>
      </div>
    </article>
  )
}

export default function GuidePage() {
  const { t } = useLanguage()
  const [checked, setChecked] = useState(loadChecklists)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(checked))
    } catch {
      // Private mode or full storage: checklists still work for this visit.
    }
  }, [checked])

  const toggle = (listId, item) => {
    setChecked((prev) => {
      const current = prev[listId] || {}
      const next = { ...current }
      if (next[item]) delete next[item]
      else next[item] = true
      return { ...prev, [listId]: next }
    })
  }

  const reset = (listId) => {
    setChecked((prev) => ({ ...prev, [listId]: {} }))
  }

  const totalChecked = useMemo(
    () =>
      Object.keys(checked.kit || {}).length + Object.keys(checked.evacuation || {}).length,
    [checked],
  )

  return (
    <div className="section-shell py-6 sm:py-8 lg:py-9">
      <nav
        aria-label={t('map.breadcrumbLabel')}
        className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-ink-600"
      >
        <Link
          to="/dashboard"
          className="inline-flex min-h-[44px] items-center rounded px-1 font-medium text-ink-600 transition hover:text-brand-700"
        >
          {t('common.dashboard')}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-semibold text-ink-700">{t('guidePage.title')}</span>
      </nav>

      <div className="max-w-3xl">
        <span className="eyebrow">
          <span className="h-1.5 w-1.5 rounded-full bg-teal-500" aria-hidden="true" />
          {t('guidePage.eyebrow')}
        </span>
        <h1 className="mt-3 font-display text-2xl font-bold leading-tight tracking-tight text-ink-950 sm:text-3xl lg:text-4xl">
          {t('guidePage.title')}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-700/90 sm:text-base">
          {t('guidePage.subtitle')}
        </p>
      </div>

      {/* In-page anchors */}
      <nav aria-label={t('guidePage.anchorsLabel')} className="mt-4">
        <ul className="flex flex-wrap gap-1.5">
          {SECTIONS.map(({ id, icon: Icon }) => (
            <li key={id}>
              <a
                href={`#${id}`}
                data-anchor={id}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-ink-950/15 bg-[rgba(251,250,247,0.92)] px-3.5 py-1.5 text-xs font-semibold text-ink-900 transition hover:border-teal-500/50 hover:text-ink-950"
              >
                <Icon size={13} className="text-teal-700" aria-hidden="true" />
                {t(`guidePage.sections.${id}`)}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {/* ------------------------------------------------------------- Helplines */}
      <section id="helplines" aria-labelledby="helplines-title" className="mt-8 scroll-mt-24">
        <div className="flex items-start gap-3">
          <span className="icon-tile border-rose-600/25 bg-rose-600/10 text-rose-700">
            <PhoneCall size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2
              id="helplines-title"
              className="font-display text-xl font-bold tracking-tight text-ink-950 sm:text-2xl"
            >
              {t('guidePage.helplines.title')}
            </h2>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-ink-600">
              {t('guidePage.helplines.subtitle')}
            </p>
          </div>
        </div>

        <div
          role="note"
          className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-600/30 bg-amber-600/[0.07] p-3.5 text-xs leading-relaxed text-amber-900/90 sm:p-4"
        >
          <TriangleAlert size={17} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-display text-[13px] font-bold text-amber-900">
              {t('guidePage.helplines.noteTitle')}
            </p>
            <p className="mt-0.5 text-amber-800/85">{t('guidePage.helplines.note')}</p>
          </div>
        </div>

        <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {HELPLINES.map((item) => {
            const Icon = item.icon
            return (
              <li key={item.key} className="min-w-0">
                <article
                  data-helpline={item.number}
                  className={`glass-card flex h-full min-w-0 flex-col p-4 transition ${item.ring}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className={`icon-tile h-10 w-10 rounded-xl ${item.tile}`}>
                      <Icon size={18} aria-hidden="true" />
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${item.tone}`}
                    >
                      {t(`guidePage.helplines.items.${item.key}.badge`)}
                    </span>
                  </div>
                  <p className="mt-3 font-display text-3xl font-extrabold tracking-tight text-ink-950">
                    {item.number}
                  </p>
                  <h3 className="mt-1 font-display text-sm font-bold leading-snug text-ink-950">
                    {t(`guidePage.helplines.items.${item.key}.name`)}
                  </h3>
                  <p className="mt-1.5 flex-1 text-xs leading-relaxed text-ink-600">
                    {t(`guidePage.helplines.items.${item.key}.description`)}
                  </p>
                  <a
                    href={`tel:${item.number}`}
                    data-call={item.number}
                    aria-label={t('guidePage.helplines.callAria', {
                      number: item.number,
                      name: t(`guidePage.helplines.items.${item.key}.name`),
                    })}
                    className="btn btn-secondary mt-3 min-h-[44px] w-full px-4 py-2 text-xs"
                  >
                    <Phone size={14} aria-hidden="true" />
                    {t('guidePage.helplines.callButton', { number: item.number })}
                  </a>
                </article>
              </li>
            )
          })}
        </ul>
        <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-ink-600">
          <Info size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{t('guidePage.helplines.footnote')}</span>
        </p>
      </section>

      {/* --------------------------------------------------------------- Before */}
      <section id="before" aria-labelledby="before-title" className="mt-12 scroll-mt-24">
        <StepSection
          id="before"
          icon={Sunrise}
          tile="border-brand-600/25 bg-brand-600/10 text-brand-700"
          title={t('guidePage.before.title')}
          subtitle={t('guidePage.before.subtitle')}
          steps={BEFORE_STEPS}
          prefix="before"
          t={t}
        />
      </section>

      {/* --------------------------------------------------------------- During */}
      <section id="during" aria-labelledby="during-title" className="mt-12 scroll-mt-24">
        <StepSection
          id="during"
          icon={Waves}
          tile="border-amber-600/25 bg-amber-600/10 text-amber-700"
          title={t('guidePage.during.title')}
          subtitle={t('guidePage.during.subtitle')}
          steps={DURING_STEPS}
          prefix="during"
          t={t}
          highlight
        />
      </section>

      {/* ---------------------------------------------------------------- After */}
      <section id="after" aria-labelledby="after-title" className="mt-12 scroll-mt-24">
        <StepSection
          id="after"
          icon={Home}
          tile="border-emerald-600/25 bg-emerald-600/10 text-emerald-700"
          title={t('guidePage.after.title')}
          subtitle={t('guidePage.after.subtitle')}
          steps={AFTER_STEPS}
          prefix="after"
          t={t}
        />
      </section>

      {/* ----------------------------------------------------------- Checklists */}
      <section id="checklists" aria-labelledby="checklists-title" className="mt-12 scroll-mt-24">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="icon-tile border-teal-600/25 bg-teal-600/10 text-teal-700">
              <ListChecks size={20} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="checklists-title"
                className="font-display text-xl font-bold tracking-tight text-ink-950 sm:text-2xl"
              >
                {t('guidePage.checklists.title')}
              </h2>
              <p className="mt-1 max-w-3xl text-sm leading-relaxed text-ink-600">
                {t('guidePage.checklists.subtitle')}
              </p>
            </div>
          </div>
          {totalChecked > 0 ? (
            <p className="shrink-0 text-[11px] text-ink-600" aria-live="polite">
              {t('guidePage.checklists.totalProgress', { count: totalChecked })}
            </p>
          ) : null}
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-ink-950/10 bg-white/75 px-3.5 py-3 text-xs leading-relaxed text-ink-700">
          <ShieldCheck size={15} className="mt-0.5 shrink-0 text-teal-700" aria-hidden="true" />
          <span>{t('guidePage.checklists.deviceNote')}</span>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <CheckList
            id="kit"
            items={KIT_ITEMS}
            checked={checked.kit || {}}
            onToggle={toggle}
            onReset={reset}
            t={t}
            tone={{
              tile: 'border-brand-600/25 bg-brand-600/10 text-brand-700',
              bar: 'bg-gradient-to-r from-brand-600 to-indigo-600',
            }}
          />
          <CheckList
            id="evacuation"
            items={EVAC_ITEMS}
            checked={checked.evacuation || {}}
            onToggle={toggle}
            onReset={reset}
            t={t}
            tone={{
              tile: 'border-amber-600/25 bg-amber-600/10 text-amber-700',
              bar: 'bg-gradient-to-r from-amber-600 to-rose-600',
            }}
          />
        </div>
      </section>

      {/* ------------------------------------------------------------- Disclaimer */}
      <div
        role="note"
        data-role="guide-disclaimer"
        className="mt-10 flex items-start gap-3 rounded-2xl border border-rose-600/25 bg-rose-600/[0.06] p-4 text-xs leading-relaxed text-rose-900/90 sm:p-5"
      >
        <ShieldAlert size={18} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-display text-sm font-bold text-rose-900">{t('guidePage.disclaimer.title')}</p>
          <p className="mt-1 text-rose-800/80">{t('guidePage.disclaimer.text')}</p>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-2 min-[420px]:flex-row">
        <Link to="/assistance" className="btn btn-secondary w-full px-4 text-sm min-[420px]:w-auto">
          {t('nav.assistance')}
        </Link>
        <Link
          to="/family"
          className="btn btn-ghost w-full border border-ink-950/10 px-4 text-sm min-[420px]:w-auto"
        >
          {t('nav.family')}
        </Link>
        <Link
          to="/dashboard"
          className="btn btn-ghost w-full border border-ink-950/10 px-4 text-sm min-[420px]:w-auto"
        >
          {t('common.backToDashboard')}
        </Link>
      </div>
    </div>
  )
}

function StepSection({ id, icon: Icon, tile, title, subtitle, steps, prefix, t, highlight = false }) {
  return (
    <>
      <div className="flex items-start gap-3">
        <span className={`icon-tile ${tile}`}>
          <Icon size={20} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2
            id={`${id}-title`}
            className="font-display text-xl font-bold tracking-tight text-ink-950 sm:text-2xl"
          >
            {title}
          </h2>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-ink-600">{subtitle}</p>
        </div>
      </div>

      <ol className="mt-4 grid gap-3 sm:grid-cols-2">
        {steps.map((step) => (
          <li
            key={step}
            data-step={`${prefix}-${step}`}
            className={`flex min-w-0 items-start gap-3 rounded-2xl border p-3.5 sm:p-4 ${
              highlight
                ? 'border-amber-600/20 bg-amber-600/[0.04]'
                : 'border-ink-950/[0.08] bg-white/75'
            }`}
          >
            {highlight ? (
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border border-amber-600/40 bg-amber-600/10 font-display text-xs font-bold text-amber-800">
                {step}
              </span>
            ) : (
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border border-teal-600/35 bg-teal-600/10 font-display text-xs font-bold text-teal-800">
                {step}
              </span>
            )}
            <p className="min-w-0 break-words text-sm leading-relaxed text-ink-900">
              {t(`guidePage.${prefix}.steps.${step}`)}
            </p>
          </li>
        ))}
      </ol>

      {prefix === 'during' ? (
        <p className="mt-3 flex items-start gap-2 rounded-xl border border-rose-600/25 bg-rose-600/[0.06] px-3.5 py-2.5 text-xs leading-relaxed text-rose-900/90">
          <TriangleAlert size={14} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
          <span>{t('guidePage.during.emergencyNote')}</span>
        </p>
      ) : null}
      {prefix === 'after' ? (
        <p className="mt-3 flex items-start gap-2 rounded-xl border border-amber-600/25 bg-amber-600/[0.06] px-3.5 py-2.5 text-xs leading-relaxed text-amber-900/90">
          <Droplets size={14} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
          <span>{t('guidePage.after.healthNote')}</span>
        </p>
      ) : null}
    </>
  )
}
