import { useEffect, useLayoutEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation, useNavigationType } from 'react-router-dom'
import ErrorBoundary from './ErrorBoundary'
import GuestDataHint from './GuestDataHint'
import OfflineBanner from './OfflineBanner'
import LangSwitcher from './LangSwitcher'
import { hasGrammar, hasReading, lp } from '../lib/lang'
import { t, type MessageKey } from '../i18n'

/** Pages that show the guest's «keep your data» hint: the start pages, not quizzes or articles. */
const HINT_PAGES = new Set(['/practice', '/words', lp('/grammar')])

const navItems = ([
  { to: '/practice', label: 'nav.practice', icon: '◐' },
  { to: '/words', label: 'nav.words', icon: '☰' },
  { to: lp('/grammar'), label: 'nav.grammar', icon: '§', show: hasGrammar },
  { to: lp('/reading'), label: 'nav.reading', icon: '¶', show: hasReading },
  { to: '/stats', label: 'nav.stats', icon: '▤' },
  // A language with vocabulary only (German and Spanish for now) has no grammar or reading tab.
] as const satisfies { to: string; label: MessageKey; icon: string; show?: boolean }[]).filter((item) => !('show' in item) || item.show !== false)

/** A new page opens at the top; Back returns to where the previous page was scrolled (e.g. the grammar list). */
function ScrollRestoration() {
  const { key, pathname } = useLocation()
  const type = useNavigationType()
  const saved = useRef(new Map<string, number>())
  const prevPath = useRef(pathname)
  // The key the scroll position belongs to. It switches before this page scrolls, so the scroll events caused by
  // navigating are recorded for the new page and the previous page keeps the position the user left it at.
  const current = useRef(key)

  useEffect(() => {
    const onScroll = () => saved.current.set(current.current, window.scrollY)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useLayoutEffect(() => {
    current.current = key
    const changed = prevPath.current !== pathname
    prevPath.current = pathname
    const y = type === 'POP' ? saved.current.get(key) : undefined
    if (y !== undefined) {
      // A lazily loaded page may not be tall enough yet: retry for a few frames.
      let tries = 0
      const go = () => {
        window.scrollTo(0, y)
        if (Math.abs(window.scrollY - y) > 2 && tries++ < 20) requestAnimationFrame(go)
      }
      go()
    } else if (changed) {
      window.scrollTo(0, 0)
    }
  }, [key, pathname, type])

  return null
}

export default function Layout() {
  const { pathname } = useLocation()
  return (
    // Phones: a bottom tab bar. Tablets: a narrow rail of icons with small labels. From lg: a side nav with labels.
    <div className="mx-auto flex min-h-dvh max-w-[90rem] flex-col md:flex-row md:gap-6 md:p-6 xl:gap-8 xl:px-8">
      <ScrollRestoration />
      <nav className="app-nav glass max-md:bg-panel! fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-10 flex justify-around rounded-3xl p-1.5 md:sticky md:top-6 md:w-20 md:flex-col lg:w-48 md:justify-start md:gap-1 md:self-start">
        <span className="hidden bg-gradient-to-r from-accent to-accent-alt bg-clip-text pt-2 pb-3 text-center text-lg font-light text-transparent md:block lg:px-3 lg:text-left lg:text-2xl">Lexo</span>
        <LangSwitcher align="left" className="mb-2 hidden justify-center md:flex lg:justify-start lg:px-3" />
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-2xl px-0.5 py-2 text-[0.6875rem] font-light transition-colors md:flex-none md:py-2.5 lg:flex-row lg:gap-3 lg:px-3 lg:py-2 lg:text-sm ${
                isActive ? 'bg-white/10 text-accent' : 'text-white/60 hover:bg-white/5 hover:text-white'
              }`
            }
          >
            <span className="text-base leading-none lg:w-4 lg:text-center">{item.icon}</span>
            {t(item.label)}
          </NavLink>
        ))}
        <NavLink
          to="/account"
          className={({ isActive }) =>
            `hidden flex-col items-center gap-0.5 rounded-2xl px-0.5 py-2.5 text-[0.6875rem] font-light transition-colors md:mt-3 md:flex md:border-t md:border-white/8 lg:flex-row lg:gap-3 lg:px-3 lg:py-2 lg:text-sm ${isActive ? 'bg-white/10 text-accent' : 'text-white/50 hover:bg-white/5 hover:text-white'}`
          }
        >
          <span className="text-base leading-none lg:w-4 lg:text-center">⚙</span>
          {t('nav.account')}
        </NavLink>
      </nav>

      <header className="app-header flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))] md:hidden">
        <span className="bg-gradient-to-r from-accent to-accent-alt bg-clip-text text-xl font-light text-transparent">Lexo</span>
        <span className="flex items-center gap-2">
          <LangSwitcher />
          <NavLink to="/account" aria-label={t('nav.account')} className="-mr-2 grid size-10 place-items-center text-lg text-white/50 hover:text-white">
            ⚙
          </NavLink>
        </span>
      </header>

      <main className="app-main min-w-0 flex-1 px-4 pt-4 pb-28 md:p-0">
        {/* Keyed by page: a crash in one page does not stay on screen after navigating to another. */}
        <ErrorBoundary key={pathname}>
          <OfflineBanner />
          {HINT_PAGES.has(pathname) && <GuestDataHint />}
          <Outlet />
        </ErrorBoundary>
      </main>
    </div>
  )
}
