import { useEffect } from 'react'
import { Link, Navigate, Outlet, useLocation, useParams } from 'react-router-dom'
import { availableLangs, hasGrammar, hasReading, langConfig, LANGS, lp, studyLang, switchLang, type Lang } from '../lib/lang'
import { useTitle } from '../lib/useTitle'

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

  if (lang === studyLang) {
    const section = pathname.split('/')[2]
    if ((section === 'grammar' && !hasGrammar) || (section === 'reading' && !hasReading)) return <ComingSoon section={section} />
    return <Outlet />
  }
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

/** A grammar or reading address of a language that has vocabulary only so far: said honestly, with the way back. */
function ComingSoon({ section }: { section: 'grammar' | 'reading' }) {
  const name = section === 'grammar' ? 'Граматика' : 'Читання'
  useTitle(name)
  return (
    <section className="page-text space-y-5">
      <h1 className="text-2xl font-light tracking-tight sm:text-3xl">{name}</h1>
      <div className="glass space-y-3 rounded-3xl p-6">
        <p className="text-lg font-light">Скоро</p>
        <p className="text-sm text-white/65">
          {section === 'grammar' ? 'Статті й вправи з граматики' : 'Тексти для читання'} {langConfig.forms.instr} ще пишуться. Поки що доступні словник і практика
          слів: додавайте слова, тренуйте їх і стежте за статистикою.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link to="/practice" className="btn-primary">
            До практики
          </Link>
          <Link to="/words" className="btn-ghost">
            Мої слова
          </Link>
        </div>
      </div>
    </section>
  )
}
