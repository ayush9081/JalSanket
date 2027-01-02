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
// landing-page feature cards. `live: true` marks modules that render a
// working page; Profile keeps its placeholder route until it ships. `tone`
// selects the accent colour used by the inset icon well on the dashboard grid.
export const MODULES = [
  {
    key: 'map',
    path: '/map',
    icon: Map,
    tone: 'teal',
    live: true,
  },
  {
    key: 'alerts',
    path: '/alerts',
    icon: BellRing,
    tone: 'rose',
    live: true,
  },
  {
    key: 'report',
    path: '/report',
    icon: Flag,
    tone: 'purple',
    live: true,
  },
  {
    key: 'routes',
    path: '/routes',
    icon: Route,
    tone: 'blue',
    live: true,
  },
  {
    key: 'timeline',
    path: '/timeline',
    icon: History,
    tone: 'amber',
    live: true,
  },
  {
    key: 'family',
    path: '/family',
    icon: Users,
    tone: 'emerald',
    live: true,
  },
  {
    key: 'shelters',
    path: '/shelters',
    icon: Building2,
    tone: 'cyan',
    live: true,
  },
  {
    key: 'assistance',
    path: '/assistance',
    icon: HandHeart,
    tone: 'indigo',
    live: true,
  },
  {
    key: 'guide',
    path: '/guide',
    icon: BookOpen,
    tone: 'slate',
    live: true,
  },
  {
    key: 'profile',
    path: '/profile',
    icon: UserRound,
    tone: 'slate',
    live: false,
  },
]

// Full class strings so Tailwind's content scanner can see every accent utility.
// The icon well supplies its own inset soft-UI surface, so only the text colour
// (plus a subtle accent border utility where used outside a well) is needed.
export const MODULE_TONES = {
  teal: 'text-teal-700',
  rose: 'text-rose-700',
  purple: 'text-purple-700',
  blue: 'text-blue-700',
  amber: 'text-amber-700',
  emerald: 'text-emerald-700',
  cyan: 'text-cyan-700',
  indigo: 'text-indigo-700',
  slate: 'text-slate-700',
  // legacy aliases kept so any older tone key still resolves
  sky: 'text-cyan-700',
  violet: 'text-purple-700',
  orange: 'text-amber-700',
}

export function getModule(key) {
  return MODULES.find((module) => module.key === key)
}
