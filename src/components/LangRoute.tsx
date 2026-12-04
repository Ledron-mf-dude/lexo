import { useEffect } from 'react'
import { Navigate, Outlet, useLocation, useParams } from 'react-router-dom'
import { availableLangs, LANGS, lp, studyLang, switchLang, type Lang } from '../lib/lang'

/**
 * The `/:lang` part of a content address. The study language's pages render as they are; an address of another
 * language that has content switches to it (one language per page load, so the page reloads); anything else goes to
 * the same page in the study language.
 */
export function LangRoute() {
  const { lang = '' } = useParams()
  const { pathname, search, state } = useLocation()
  const other = lang !== studyLang && availableLangs.includes(lang as Lang)

  useEffect(() => {
    if (other) switchLang(lang as Lang, pathname + search)
  }, [other, lang, pathname, search])

  if (lang === studyLang) return <Outlet />
  if (other) return <p className="animate-pulse text-white/55">Завантаження…</p>
  // `/grammar/…` matched as a language (`/grammar/reading`) is an old address; a language without content is shown
  // in the study language; any other first segment is not a page.
  const rest = pathname.slice(lang.length + 1)
  if (lang === 'grammar' || lang === 'reading') return <Navigate to={lp(pathname) + search} state={state} replace />
  if (Object.hasOwn(LANGS, lang) && rest) return <Navigate to={lp(rest) + search} state={state} replace />
  return <Navigate to="/practice" replace />
}

/** `/grammar/…` and `/reading/…` from before languages: the same page of the study language, router state kept. */
export function OldContentLink() {
  const { pathname, search, state } = useLocation()
  return <Navigate to={lp(pathname) + search} state={state} replace />
}
