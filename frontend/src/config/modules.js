import {
  BellRing,
  BookOpen,
  Building2,
  Flag,
  HandHeart,
  History,
  Map,
  Route,
  UserRound,
  Users,
} from 'lucide-react'

// Single source of truth for protected module routes, dashboard cards and
// landing-page feature cards. `live: true` marks modules that render a real
// page (Phase 2: dashboard, flood map, shelter locator; Phase 3: citizen
// reporting, safe-route awareness, timeline; Phase 4: alerts & dispatch
// previews, family safety circle, help requests, emergency guide); the rest
// stay labelled Planned.
export const MODULES = [
  {
    key: 'map',
    path: '/map',
    icon: Map,
    tone: 'cyan',
    phase: 'Phase 2',
    live: true,
  },
  {
    key: 'alerts',
    path: '/alerts',
    icon: BellRing,
    tone: 'amber',
    phase: 'Phase 4',
    live: true,
  },
  {
    key: 'report',
    path: '/report',
    icon: Flag,
    tone: 'rose',
    phase: 'Phase 3',
    live: true,
  },
  {
    key: 'routes',
    path: '/routes',
    icon: Route,
    tone: 'blue',
    phase: 'Phase 3',
    live: true,
  },
  {
    key: 'timeline',
    path: '/timeline',
    icon: History,
    tone: 'orange',
    phase: 'Phase 3',
    live: true,
  },
  {
    key: 'family',
    path: '/family',
    icon: Users,
    tone: 'emerald',
    phase: 'Phase 4',
    live: true,
  },
  {
    key: 'shelters',
    path: '/shelters',
    icon: Building2,
    tone: 'sky',
    phase: 'Phase 2',
    live: true,
  },
  {
    key: 'assistance',
    path: '/assistance',
    icon: HandHeart,
    tone: 'violet',
    phase: 'Phase 4',
    live: true,
  },
  {
    key: 'guide',
    path: '/guide',
    icon: BookOpen,
    tone: 'teal',
    phase: 'Phase 4',
    live: true,
  },
  {
    key: 'profile',
    path: '/profile',
    icon: UserRound,
    tone: 'slate',
    phase: 'Planned',
  },
]

// Full class strings so Tailwind's content scanner can see every utility.
export const MODULE_TONES = {
  cyan: 'border-brand-600/25 bg-brand-600/10 text-brand-700',
  amber: 'border-amber-600/25 bg-amber-600/10 text-amber-700',
  blue: 'border-blue-600/25 bg-blue-600/10 text-blue-700',
  emerald: 'border-emerald-600/25 bg-emerald-600/10 text-emerald-700',
  rose: 'border-rose-600/25 bg-rose-600/10 text-rose-700',
  sky: 'border-sky-600/25 bg-sky-600/10 text-sky-700',
  violet: 'border-violet-600/25 bg-violet-600/10 text-violet-700',
  orange: 'border-orange-600/25 bg-orange-600/10 text-orange-700',
  teal: 'border-teal-600/25 bg-teal-600/10 text-teal-700',
  slate: 'border-ink-500/25 bg-ink-400/10 text-ink-700',
}

export function getModule(key) {
  return MODULES.find((module) => module.key === key)
}
