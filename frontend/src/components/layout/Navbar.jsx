import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { ChevronDown, LogIn, LogOut, Menu, ShieldCheck, UserPlus, X } from 'lucide-react'
import Logo from '../brand/Logo'
import LanguageSwitcher from '../ui/LanguageSwitcher'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'

const PUBLIC_LINKS = [
  { key: 'home', to: '/', end: true },
  { key: 'about', to: '/about' },
  { key: 'howItWorks', to: '/#how-it-works', hashLink: true },
  { key: 'features', to: '/#features', hashLink: true },
]

// Primary desktop links (always visible). Kept to six so the floating bar
// still fits at 1024px alongside the admin link, language switcher and logout.
const AUTH_LINKS = [
  { key: 'dashboard', to: '/dashboard' },
  { key: 'map', to: '/map' },
  { key: 'shelters', to: '/shelters' },
  { key: 'report', to: '/report' },
  { key: 'routes', to: '/routes' },
  { key: 'timeline', to: '/timeline' },
]

// Phase 4 modules live behind the desktop "More" menu and are listed directly
// in the mobile drawer. Profile is the only planned module left.
const MORE_LINKS = [
  { key: 'alerts', to: '/alerts' },
  { key: 'family', to: '/family' },
  { key: 'assistance', to: '/assistance' },
  { key: 'guide', to: '/guide' },
  { key: 'profile', to: '/profile', planned: true },
]

// Shared look for the active desktop pill: soft emerald tint with a crisp
// inset ring and a short emerald indicator tucked under the label.
const DESKTOP_ACTIVE =
  'relative bg-brand-700/[0.12] text-brand-900 ring-1 ring-inset ring-brand-700/25 after:absolute after:bottom-[6px] after:left-1/2 after:h-[2px] after:w-4 after:-translate-x-1/2 after:rounded-full after:bg-brand-700 after:content-[""]'
const DESKTOP_IDLE = 'text-ink-800 hover:bg-ink-950/[0.06] hover:text-ink-950'

// Compact horizontal padding at 1024px so six links + More + admin + language
// + logout fit without overlap inside the floating bar.
function desktopLinkClass({ isActive }) {
  return `inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-xl px-2 text-[13px] font-semibold transition duration-200 xl:px-3 xl:text-sm ${
    isActive ? DESKTOP_ACTIVE : DESKTOP_IDLE
  }`
}

function mobileLinkClass({ isActive }) {
  return `flex min-h-[48px] items-center rounded-xl px-4 text-[15px] font-semibold transition duration-200 ${
    isActive
      ? 'bg-brand-700/[0.12] text-brand-900 ring-1 ring-inset ring-brand-700/25'
      : 'text-ink-900 hover:bg-white/90 hover:text-ink-950'
  }`
}

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'JS'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const moreRef = useRef(null)
  const moreButtonRef = useRef(null)
  const { user, isAdmin } = useAuth()
  const { t } = useLanguage()
  const location = useLocation()
  const navigate = useNavigate()

  // Close the mobile menu and desktop dropdown whenever the route or hash changes.
  useEffect(() => {
    setMenuOpen(false)
    setMoreOpen(false)
  }, [location.pathname, location.hash])

  // Escape-to-close, breakpoint close and body scroll lock while the menu is open.
  useEffect(() => {
    if (!menuOpen) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    const mediaQuery = window.matchMedia('(min-width: 1024px)')
    const handleBreakpoint = (event) => {
      if (event.matches) setMenuOpen(false)
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', handleKeyDown)
    mediaQuery.addEventListener('change', handleBreakpoint)

    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
      mediaQuery.removeEventListener('change', handleBreakpoint)
    }
  }, [menuOpen])

  // Desktop "More" dropdown: close on outside click, Escape or breakpoint change.
  useEffect(() => {
    if (!moreOpen) return undefined

    const handlePointerDown = (event) => {
      if (moreRef.current && !moreRef.current.contains(event.target)) setMoreOpen(false)
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMoreOpen(false)
        moreButtonRef.current?.focus()
      }
    }
    const mediaQuery = window.matchMedia('(min-width: 1024px)')
    const handleBreakpoint = (event) => {
      if (!event.matches) setMoreOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    mediaQuery.addEventListener('change', handleBreakpoint)

    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
      mediaQuery.removeEventListener('change', handleBreakpoint)
    }
  }, [moreOpen])

  const closeMenu = () => setMenuOpen(false)

  const handleLogout = () => {
    closeMenu()
    setMoreOpen(false)
    // LogoutPage clears the session once no protected guard is mounted.
    navigate('/logout', { replace: true })
  }

  const initials = getInitials(user?.name)
  const moreActive = MORE_LINKS.some(
    (link) => link.to === location.pathname,
  )

  return (
    <>
      {/* Floating glass navigation: the header element stays 72px tall (8px top
          inset + 56px bar + 8px bottom inset) so page content clears it. */}
      <header className="sticky top-0 z-50 px-2 pb-2 pt-2 sm:px-4 lg:px-5">
        <div className="mx-auto w-full max-w-7xl">
          <div className="relative flex h-14 items-center justify-between gap-2 rounded-2xl border border-ink-950/[0.12] bg-paper-light/95 px-2 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.95),0_16px_36px_-24px_rgba(24,40,32,0.42)] backdrop-blur-xl sm:px-3">
            <Logo to={user ? '/dashboard' : '/'} onClick={closeMenu} />

            {/* Desktop navigation */}
            <nav aria-label={t('nav.primaryNavigation')} className="hidden items-center gap-0.5 lg:flex">
              {user
                ? AUTH_LINKS.map((link) => (
                    <NavLink key={link.key} to={link.to} className={desktopLinkClass}>
                      {t(`nav.${link.key}`)}
                    </NavLink>
                  ))
                : PUBLIC_LINKS.map((link) =>
                    link.hashLink ? (
                      <Link
                        key={link.key}
                        to={link.to}
                        className="inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-xl px-2.5 text-[13px] font-semibold text-ink-800 transition duration-200 hover:bg-brand-700/[0.09] hover:text-brand-900 xl:px-3 xl:text-sm"
                      >
                        {t(`nav.${link.key}`)}
                      </Link>
                    ) : (
                      <NavLink key={link.key} to={link.to} end={link.end} className={desktopLinkClass}>
                        {t(`nav.${link.key}`)}
                      </NavLink>
                    ),
                  )}

              {user ? (
                <div ref={moreRef} className="relative shrink-0">
                  <button
                    ref={moreButtonRef}
                    type="button"
                    onClick={() => setMoreOpen((open) => !open)}
                    aria-expanded={moreOpen}
                    aria-haspopup="menu"
                    aria-controls="more-menu"
                    data-role="more-button"
                    className={`inline-flex min-h-[44px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-2 text-[13px] font-semibold transition duration-200 xl:px-3 xl:text-sm ${
                      moreOpen || moreActive ? DESKTOP_ACTIVE : DESKTOP_IDLE
                    }`}
                  >
                    {t('nav.more')}
                    <ChevronDown
                      size={14}
                      className={`transition-transform duration-200 ${moreOpen ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>

                  {moreOpen ? (
                    <div
                      id="more-menu"
                      role="menu"
                      aria-label={t('nav.moreMenuLabel')}
                      className="absolute right-0 top-[calc(100%+12px)] z-50 w-64 rounded-2xl border border-ink-950/[0.12] bg-paper-light/95 p-2 shadow-card-deep ring-1 ring-inset ring-white/70 backdrop-blur-xl"
                    >
                      <p
                        role="presentation"
                        className="px-3 pb-1.5 pt-1 text-[10px] font-bold uppercase tracking-[0.16em] text-ink-600"
                      >
                        {t('nav.moreMenuLabel')}
                      </p>
                      {MORE_LINKS.map((link) => (
                        <NavLink
                          key={link.key}
                          to={link.to}
                          role="menuitem"
                          onClick={() => setMoreOpen(false)}
                          className={({ isActive }) =>
                            `flex min-h-[44px] items-center justify-between gap-2 rounded-xl px-3 text-sm font-semibold transition duration-200 ${
                              isActive
                                ? 'bg-brand-700/[0.12] text-brand-900 ring-1 ring-inset ring-brand-700/25'
                                : 'text-ink-900 hover:bg-white/90 hover:text-ink-950'
                            }`
                          }
                        >
                          <span>{t(`nav.${link.key}`)}</span>
                          {link.planned ? (
                            <span className="badge-pill shrink-0 text-ink-800">
                              {t('common.planned')}
                            </span>
                          ) : null}
                        </NavLink>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {user && isAdmin ? (
                <NavLink
                  to="/admin"
                  className={({ isActive }) =>
                    `ml-0.5 inline-flex min-h-[44px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border px-2 text-[13px] font-semibold transition duration-200 xl:ml-1 xl:gap-1.5 xl:px-3 xl:text-sm ${
                      isActive
                        ? 'border-amber-600/40 bg-amber-600/15 text-amber-900 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.6)]'
                        : 'border-amber-600/25 bg-amber-600/[0.07] text-amber-900 hover:border-amber-600/45 hover:bg-amber-600/10'
                    }`
                  }
                >
                  <ShieldCheck size={15} aria-hidden="true" />
                  {t('nav.admin')}
                </NavLink>
              ) : null}
            </nav>

            {/* Desktop actions */}
            <div className="hidden items-center gap-1.5 lg:flex xl:gap-2">
              <LanguageSwitcher />
              {user ? (
                <>
                  <span
                    className="ml-1 hidden max-w-[160px] items-center gap-2 xl:inline-flex"
                    title={user.email}
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-brand-700/25 bg-brand-700/10 text-xs font-bold text-brand-800">
                      {initials}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-ink-600">
                        {t('nav.signedInAs')}
                      </span>
                      <span className="block truncate text-xs font-semibold text-ink-950">
                        {user.name}
                      </span>
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="btn btn-ghost hidden min-h-[44px] border border-ink-950/10 bg-paper-light/80 px-3 text-sm xl:inline-flex"
                  >
                    <LogOut size={16} aria-hidden="true" />
                    {t('common.logout')}
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    aria-label={t('common.logout')}
                    title={t('common.logout')}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-ink-950/15 bg-paper-light/90 text-ink-950 transition hover:border-rose-600/45 hover:bg-white hover:text-rose-800 xl:hidden"
                  >
                    <LogOut size={17} aria-hidden="true" />
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" className="btn btn-secondary px-3.5 text-sm">
                    <LogIn size={16} aria-hidden="true" />
                    {t('common.login')}
                  </Link>
                  <Link to="/signup" className="btn btn-primary px-4 text-sm">
                    <UserPlus size={16} aria-hidden="true" />
                    {t('common.signup')}
                  </Link>
                </>
              )}
            </div>

            {/* Mobile / tablet controls */}
            <div className="flex items-center gap-1.5 lg:hidden">
              <LanguageSwitcher />
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-expanded={menuOpen}
                aria-controls="mobile-navigation"
                aria-label={menuOpen ? t('nav.closeMenu') : t('nav.openMenu')}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-ink-950/15 bg-paper-light/90 text-ink-950 transition hover:border-brand-700/45 hover:bg-white hover:text-brand-700"
              >
                {menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile drawer + backdrop live outside the header so `fixed` is viewport-relative */}
      {menuOpen ? (
        <>
          <button
            type="button"
            aria-label={t('nav.closeMenu')}
            tabIndex={-1}
            onClick={closeMenu}
            className="fixed inset-x-0 bottom-0 top-[68px] z-40 cursor-default bg-ink-950/25 backdrop-blur-sm lg:hidden"
          />
          <div
            id="mobile-navigation"
            className="fixed inset-x-2 top-[68px] z-50 max-h-[calc(100dvh-76px)] overflow-y-auto rounded-2xl border border-ink-950/[0.12] bg-paper-light/95 shadow-card-deep backdrop-blur-xl lg:hidden"
          >
            <div className="px-3 py-4 sm:px-4">
              <nav aria-label={t('nav.mobileNavigation')} className="space-y-1">
                {user ? (
                  <>
                    {AUTH_LINKS.map((link) => (
                      <NavLink key={link.key} to={link.to} onClick={closeMenu} className={mobileLinkClass}>
                        {t(`nav.${link.key}`)}
                      </NavLink>
                    ))}
                    <div className="flex items-center gap-2 px-4 pb-1 pt-3 text-[10px] font-bold uppercase tracking-[0.16em] text-ink-600">
                      <span>{t('nav.moreMenuLabel')}</span>
                      <span className="h-px flex-1 bg-ink-950/[0.08]" aria-hidden="true" />
                    </div>
                    {MORE_LINKS.map((link) =>
                      link.planned ? (
                        <NavLink
                          key={link.key}
                          to={link.to}
                          onClick={closeMenu}
                          className={mobileLinkClass}
                        >
                          <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                            <span>{t(`nav.${link.key}`)}</span>
                            <span className="badge-pill shrink-0 text-ink-800">
                              {t('common.planned')}
                            </span>
                          </span>
                        </NavLink>
                      ) : (
                        <NavLink
                          key={link.key}
                          to={link.to}
                          onClick={closeMenu}
                          className={mobileLinkClass}
                        >
                          {t(`nav.${link.key}`)}
                        </NavLink>
                      ),
                    )}
                  </>
                ) : (
                  PUBLIC_LINKS.map((link) => {
                    // Hash links share the "/" pathname, so React Router's NavLink
                    // would mark all of them active on the home page. Match on the
                    // actual hash instead while keeping the same pill styling.
                    const active = link.hashLink
                      ? location.pathname === '/' && location.hash === `#${link.to.split('#')[1]}`
                      : location.pathname === link.to
                    return (
                      <Link
                        key={link.key}
                        to={link.to}
                        onClick={closeMenu}
                        aria-current={active ? 'page' : undefined}
                        className={mobileLinkClass({ isActive: active })}
                      >
                        {t(`nav.${link.key}`)}
                      </Link>
                    )
                  })
                )}
              </nav>

              <div className="my-4 h-px bg-ink-950/[0.08]" />

              {user ? (
                <>
                  <div className="flex items-center gap-3 rounded-2xl border border-ink-950/10 bg-white/90 p-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-brand-700/30 bg-brand-700/10 text-sm font-bold text-brand-900">
                      {initials}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink-950">{user.name}</p>
                      <p className="truncate text-xs text-ink-600">{user.email}</p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                        isAdmin
                          ? 'border-amber-700/35 bg-amber-50 text-amber-900'
                          : 'border-brand-700/30 bg-brand-50 text-brand-900'
                      }`}
                    >
                      {isAdmin ? t('common.admin') : t('common.user')}
                    </span>
                  </div>

                  {isAdmin ? (
                    <NavLink
                      to="/admin"
                      onClick={closeMenu}
                      className={({ isActive }) =>
                        `mt-3 inline-flex min-h-[48px] w-full items-center gap-2 rounded-xl border px-4 text-[15px] font-semibold transition ${
                          isActive
                            ? 'border-amber-600/40 bg-amber-600/15 text-amber-900'
                            : 'border-amber-600/25 bg-amber-600/[0.07] text-amber-900 hover:bg-amber-600/10'
                        }`
                      }
                    >
                      <ShieldCheck size={18} aria-hidden="true" />
                      {t('nav.admin')}
                    </NavLink>
                  ) : null}

                  <button type="button" onClick={handleLogout} className="btn btn-danger-soft mt-3 w-full">
                    <LogOut size={17} aria-hidden="true" />
                    {t('common.logout')}
                  </button>
                </>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2">
                  <Link to="/login" onClick={closeMenu} className="btn btn-secondary w-full">
                    <LogIn size={17} aria-hidden="true" />
                    {t('common.login')}
                  </Link>
                  <Link to="/signup" onClick={closeMenu} className="btn btn-primary w-full">
                    <UserPlus size={17} aria-hidden="true" />
                    {t('common.signup')}
                  </Link>
                </div>
              )}
            </div>
          </div>
        </>
      ) : null}
    </>
  )
}
