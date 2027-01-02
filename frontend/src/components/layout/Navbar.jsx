import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  BellRing,
  Building2,
  ChevronDown,
  House,
  LogIn,
  LogOut,
  Map as MapIcon,
  Menu,
  Route,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react'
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

// Primary desktop links (always visible). Kept to six so the inset track
// still fits at 1024px alongside the More menu, admin link, language switcher
// and logout.
const AUTH_LINKS = [
  { key: 'dashboard', to: '/dashboard' },
  { key: 'map', to: '/map' },
  { key: 'shelters', to: '/shelters' },
  { key: 'report', to: '/report' },
  { key: 'routes', to: '/routes' },
  { key: 'timeline', to: '/timeline' },
]

// Secondary modules live behind the desktop "More" menu and are listed directly
// in the mobile drawer. Profile is the only planned module left.
const MORE_LINKS = [
  { key: 'alerts', to: '/alerts' },
  { key: 'family', to: '/family' },
  { key: 'assistance', to: '/assistance' },
  { key: 'guide', to: '/guide' },
  { key: 'profile', to: '/profile', planned: true },
]

// Mobile/tablet quick navigation: five single-word destinations in one row.
const QUICK_LINKS = [
  { key: 'home', to: '/dashboard', icon: House },
  { key: 'map', to: '/map', icon: MapIcon },
  { key: 'routes', to: '/routes', icon: Route },
  { key: 'shelters', to: '/shelters', icon: Building2 },
  { key: 'alerts', to: '/alerts', icon: BellRing },
]

// Active desktop pill: raised soft-UI pill inside the inset navigation track.
const DESKTOP_ACTIVE = 'neu-raised-sm relative rounded-full text-brand-800'
const DESKTOP_IDLE = 'rounded-full text-ink-700 neu-hover-raised hover:text-ink-950'

// Compact horizontal padding at 1024px so six links + More + admin + language
// + logout fit without overlap inside the navigation bar.
function desktopLinkClass({ isActive }) {
  return `inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-full px-2 text-[13px] font-semibold transition duration-200 xl:px-3 xl:text-sm ${
    isActive ? DESKTOP_ACTIVE : DESKTOP_IDLE
  }`
}

function mobileLinkClass({ isActive }) {
  return `flex min-h-[48px] items-center rounded-2xl px-4 text-[15px] font-semibold transition duration-200 ${
    isActive ? 'neu-inset-sm text-brand-800' : 'text-ink-800 hover:text-ink-950'
  }`
}

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'JS'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export default function Navbar({ quickNav = false }) {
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
  const showQuickNav = quickNav && Boolean(user)
  const moreActive = MORE_LINKS.some(
    (link) => link.to === location.pathname,
  )

  return (
    <>
      {/* Sticky soft-UI navigation: the header keeps the 72px rhythm (8px top
          inset + 56px bar + 8px bottom inset) so page content clears it. */}
      <header className="sticky top-0 z-50 bg-[#e6ebf2]/90 pb-2 pt-2 backdrop-blur-md">
        <div className="mx-auto w-full max-w-7xl px-3 sm:px-6 lg:px-8">
          <div className="relative flex h-14 flex-nowrap items-center justify-between gap-2 px-1 sm:px-0">
            <Logo to={user ? '/dashboard' : '/'} onClick={closeMenu} />

            {/* Desktop navigation — links sit inside a soft inset track with the
                active route on a raised pill. */}
            <nav
              aria-label={t('nav.primaryNavigation')}
              className="neu-inset-sm hidden items-center gap-0.5 rounded-full p-1 lg:flex"
            >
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
                        className="neu-hover-raised inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-[13px] font-semibold text-ink-700 transition duration-200 hover:text-ink-950 xl:px-3 xl:text-sm"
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
                    className={`inline-flex min-h-[44px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[13px] font-semibold transition duration-200 xl:px-3 xl:text-sm ${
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
                      className="neu-raised absolute right-0 top-[calc(100%+14px)] z-50 w-64 rounded-3xl bg-[#e6ebf2] p-2.5"
                    >
                      <p
                        role="presentation"
                        className="px-3 pb-1.5 pt-1 text-[10px] font-bold uppercase tracking-[0.16em] text-ink-500"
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
                            `flex min-h-[44px] items-center justify-between gap-2 rounded-2xl px-3 text-sm font-semibold transition duration-200 ${
                              isActive
                                ? 'neu-inset-sm text-brand-800'
                                : 'text-ink-800 hover:text-ink-950'
                            }`
                          }
                        >
                          <span>{t(`nav.${link.key}`)}</span>
                          {link.planned ? (
                            <span className="badge-pill shrink-0 text-ink-700">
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
                    `ml-0.5 inline-flex min-h-[44px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[13px] font-semibold text-amber-800 transition duration-200 xl:ml-1 xl:gap-1.5 xl:px-3 xl:text-sm ${
                      isActive ? 'neu-inset-sm text-amber-900' : 'neu-hover-raised hover:text-amber-900'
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
                    className="neu-raised-sm ml-1 hidden max-w-[168px] items-center gap-2 rounded-full py-1 pl-1 pr-3 xl:inline-flex"
                    title={user.email}
                  >
                    <span className="neu-inset-sm grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold text-brand-800">
                      {initials}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[9px] font-semibold uppercase leading-tight tracking-wider text-ink-500">
                        {t('nav.signedInAs')}
                      </span>
                      <span className="block truncate text-xs font-semibold leading-tight text-ink-950">
                        {user.name}
                      </span>
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="btn btn-ghost hidden min-h-[44px] px-3 text-sm xl:inline-flex"
                  >
                    <LogOut size={16} aria-hidden="true" />
                    {t('common.logout')}
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    aria-label={t('common.logout')}
                    title={t('common.logout')}
                    className="neu-raised-sm neu-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-800 transition hover:text-rose-700 xl:hidden"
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
            <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
              <LanguageSwitcher />
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-expanded={menuOpen}
                aria-controls="mobile-navigation"
                aria-label={menuOpen ? t('nav.closeMenu') : t('nav.openMenu')}
                className="neu-raised-sm neu-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-900 transition"
              >
                {menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
              </button>
            </div>
          </div>

          {showQuickNav ? (
            <nav
              aria-label={t('nav.quickNav.label')}
              data-role="quick-nav"
              className="quick-nav-track mt-1.5 grid h-14 grid-cols-5 items-stretch gap-1 rounded-[22px] p-1 sm:-mx-1 lg:hidden"
            >
              {QUICK_LINKS.map((link) => {
                const Icon = link.icon
                return (
                  <NavLink
                    key={link.key}
                    to={link.to}
                    end
                    className={({ isActive }) =>
                      `quick-nav-tab flex h-12 w-full min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-1 py-0 text-[11px] font-bold leading-none ${
                        isActive ? 'is-active' : ''
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          className="flex h-4 w-4 shrink-0 items-center justify-center"
                          aria-hidden="true"
                        >
                          <Icon
                            size={16}
                            strokeWidth={isActive ? 2.35 : 2}
                            className="h-4 w-4"
                          />
                        </span>
                        <span className="block w-full max-w-full truncate whitespace-nowrap text-center text-[11px] font-bold leading-none">
                          {t(`nav.quickNav.${link.key}`)}
                        </span>
                      </>
                    )}
                  </NavLink>
                )
              })}
            </nav>
          ) : null}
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
            className={`fixed inset-x-0 bottom-0 z-40 cursor-default bg-ink-950/25 backdrop-blur-sm lg:hidden ${
              showQuickNav ? 'top-[134px]' : 'top-[68px]'
            }`}
          />
          <div
            id="mobile-navigation"
            className={`neu-raised fixed left-1/2 z-50 w-[calc(100%-1rem)] max-w-md -translate-x-1/2 overflow-y-auto rounded-3xl bg-[#e6ebf2] lg:hidden ${
              showQuickNav
                ? 'top-[134px] max-h-[calc(100dvh-142px)]'
                : 'top-[68px] max-h-[calc(100dvh-76px)]'
            }`}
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
                    <div className="flex items-center gap-2 px-4 pb-1 pt-3 text-[10px] font-bold uppercase tracking-[0.16em] text-ink-500">
                      <span>{t('nav.moreMenuLabel')}</span>
                      <span className="neu-divider flex-1" aria-hidden="true" />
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
                            <span className="badge-pill shrink-0 text-ink-700">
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

              <div className="neu-divider my-4" />

              {user ? (
                <>
                  <div className="neu-inset flex items-center gap-3 rounded-2xl p-3">
                    <span className="neu-raised-sm grid h-11 w-11 shrink-0 place-items-center rounded-full text-sm font-bold text-brand-800">
                      {initials}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink-950">{user.name}</p>
                      <p className="truncate text-xs text-ink-600">{user.email}</p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                        isAdmin ? 'neu-inset-sm text-amber-800' : 'neu-inset-sm text-brand-800'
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
                        `mt-3 inline-flex min-h-[48px] w-full items-center gap-2 rounded-2xl px-4 text-[15px] font-semibold text-amber-800 transition ${
                          isActive ? 'neu-inset-sm text-amber-900' : 'neu-raised-sm'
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
