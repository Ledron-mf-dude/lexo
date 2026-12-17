import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { t } from '../i18n'
import LevelBadge from '../components/LevelBadge'
import { createPref } from '../lib/prefs'
import { READING_LEVELS, studyReadingLevel, texts, useReadResults, type TextMeta } from '../lib/reading'
import { useTitle } from '../lib/useTitle'
import { lp } from '../lib/lang'

/** The level filter of the list, per device. */
const readingLevelPref = createPref('readingLevel', ['all', ...READING_LEVELS] as const, 'all', { perLang: true })

export default function Reading() {
  useTitle(t('reading.title'))
  const filter = readingLevelPref.use()
  const results = useReadResults()
  const studyLevel = studyReadingLevel()

  // The suggested text: the first unread one at the study level, else the first unread one overall.
  const next = useMemo(() => {
    const unread = texts.filter((x) => !results[x.slug])
    return unread.find((x) => x.level === studyLevel) ?? unread[0]
  }, [results, studyLevel])

  // Levels that have texts in the study language; a filter saved for a level without texts shows them all.
  const levels = READING_LEVELS.filter((l) => texts.some((x) => x.level === l))
  const shown = levels.filter((l) => filter === 'all' || l === filter || !(levels as string[]).includes(filter))

  return (
    <section className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-2xl font-light tracking-tight sm:text-3xl">{t('reading.title')}</h1>
        <p className="max-w-3xl text-sm text-white/55">
          {t('reading.intro')}
        </p>
      </header>

      {next && (
        <Link to={lp(`/reading/${next.slug}`)} className="glass block space-y-1.5 rounded-3xl p-5 transition-colors hover:border-accent/40">
          <p className="text-xs tracking-widest text-white/55 uppercase">{Object.keys(results).length === 0 ? t('reading.start') : t('reading.next')}</p>
          <p className="flex items-center gap-2 text-lg">
            <LevelBadge level={next.level} />
            {next.title}
          </p>
          <p className="text-sm text-white/60">{next.summary}</p>
          <p className="pt-1 text-sm text-accent">{t('reading.read', { minutes: next.minutes })}</p>
        </Link>
      )}

      {/* A filter only when there is something to choose (German has A1 texts only). */}
      {levels.length > 1 && (
        <div className="chip-row">
          <button className="chip" data-on={filter === 'all'} onClick={() => readingLevelPref.set('all')}>
            {t('reading.allLevels')}
          </button>
          {levels.map((l) => (
            <button key={l} className="chip" data-on={filter === l} onClick={() => readingLevelPref.set(l)}>
              {l}
              {l === studyLevel && <span className="ml-1 text-xs text-white/55">{t('reading.yours')}</span>}
            </button>
          ))}
        </div>
      )}

      {shown.map((level) => {
        const list = texts.filter((x) => x.level === level)
        if (list.length === 0) return null
        const done = list.filter((x) => results[x.slug]).length
        return (
          <div key={level} className="space-y-2">
            <h2 className="flex items-baseline justify-between gap-3 px-1">
              <span className="text-xs tracking-widest text-white/55 uppercase">
                {level} · {t(`reading.level.${level}`)}
              </span>
              <span className="text-xs text-white/55">
                {t('reading.done', { done, n: list.length })}
              </span>
            </h2>
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {list.map((x) => (
                <li key={x.slug}>
                  <TextCard text={x} result={results[x.slug]} />
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </section>
  )
}

function TextCard({ text, result }: { text: TextMeta; result?: { score: number; total: number } }) {
  return (
    <Link to={lp(`/reading/${text.slug}`)} className="glass flex h-full flex-col gap-1 rounded-2xl p-4 transition-colors hover:border-accent/40">
      <span className="flex items-start justify-between gap-2">
        <span className="font-medium">{text.title}</span>
        {result ? (
          <span className={`shrink-0 text-xs tabular-nums ${result.score === result.total ? 'text-good' : 'text-white/55'}`}>
            ✓ {result.score}/{result.total}
          </span>
        ) : (
          <span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-[0.6875rem] text-accent">{t('reading.new')}</span>
        )}
      </span>
      <span className="text-sm text-white/60">{text.summary}</span>
      <span className="mt-auto pt-1 text-xs text-white/55">
        {t('reading.cardMeta', { topic: text.topic, minutes: text.minutes, n: text.words })}
      </span>
    </Link>
  )
}
