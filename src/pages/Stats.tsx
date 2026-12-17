import { useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { fmtDate, t } from '../i18n'
import { tr } from '../i18n/react'
import { BarChart, Card, Kpi, Meter, StackedBar, type Bar } from '../components/charts'
import { exerciseIds } from '../lib/exercises'
import { topicStats, useExerciseLog, type LogRow } from '../lib/exerciseLog'
import { articles, categories } from '../lib/grammar'
import { topicStatus } from '../lib/learningPath'
import { useProgress, useWords } from '../lib/queries'
import { useReviewLog } from '../lib/reviewLog'
import { tracks, unlocked } from '../lib/achievements'
import { activity, forecast, maturity, modeLabel, modeStats, percent, streak } from '../lib/stats'
import { demoExerciseLog, demoProgress, demoReviewLog } from '../lib/statsDemo'
import { useTitle } from '../lib/useTitle'
import { levelOf, useWordLevels, WORD_LEVELS } from '../lib/wordLevels'
import type { Progress } from '../types'
import { lp } from '../lib/lang'

const dateLabel = (d: Date) => fmtDate(d, { day: 'numeric', month: 'short' })
const weekday = (d: Date) => fmtDate(d, { weekday: 'short' })

/** Words the Practice screen offers for review right now. */
function dueCount(progress: Progress[]) {
  const now = Date.now()
  return progress.filter((p) => p.last_reviewed !== null && new Date(p.due_at).getTime() <= now).length
}

export default function Stats() {
  useTitle(t('stats.title'))
  const [params] = useSearchParams()
  const demo = params.get('demo') === '1'
  const navigate = useNavigate()

  const words = useWords()
  const realProgress = useProgress()
  const realLog = useReviewLog()
  const realExercises = useExerciseLog()

  const banks = exerciseIds
  const progress = useMemo(() => (demo ? demoProgress(words.data ?? []) : (realProgress.data ?? [])), [demo, words.data, realProgress.data])
  const log = useMemo(() => (demo ? demoReviewLog() : (realLog.data ?? [])), [demo, realLog.data])
  const exLog: LogRow[] | undefined = useMemo(() => (demo ? demoExerciseLog(banks) : realExercises.data), [demo, banks, realExercises.data])

  const loading = words.isLoading || (!demo && (realProgress.isLoading || realLog.isLoading))
  const failed = (!demo && (realProgress.error ?? realLog.error ?? words.error)) as Error | null

  const days30 = useMemo(() => activity(log, 30), [log])
  const stats = useMemo(() => {
    const week = days30.slice(-7)
    const weekTotal = week.reduce((s, d) => s + d.total, 0)
    const weekCorrect = week.reduce((s, d) => s + d.correct, 0)
    const m = maturity(progress)
    const next7 = forecast(progress, 7)
    // "Due now" is what the Practice screen offers; the rest of today's forecast comes due later in the day.
    const dueNow = dueCount(progress)
    return { weekTotal, weekAccuracy: percent(weekCorrect, weekTotal), m, next7, dueNow, streak: streak(log), monthTotal: days30.reduce((s, d) => s + d.total, 0) }
  }, [days30, progress, log])

  const wordById = useMemo(() => new Map((words.data ?? []).map((w) => [w.id, w])), [words.data])

  // Vocabulary by CEFR level: how many words of each level there are and how many are mature (21+ days, as above).
  const levels = useWordLevels()
  const byLevel = useMemo(() => {
    if (!levels) return null
    const rows = new Map(WORD_LEVELS.map((l) => [l, { total: 0, mature: 0 }]))
    let unlevelled = 0
    for (const p of progress) {
      const word = wordById.get(p.word_id)
      const level = word && levelOf(word.term, levels)
      if (!level) {
        unlevelled++
        continue
      }
      const row = rows.get(level)!
      row.total++
      if (p.last_reviewed !== null && p.interval_days >= 21) row.mature++
    }
    return { rows: [...rows].filter(([, r]) => r.total > 0), unlevelled }
  }, [levels, progress, wordById])
  const hardWords = useMemo(
    () =>
      progress
        .filter((p) => p.error_count >= 2)
        .sort((a, b) => b.error_count - a.error_count)
        .slice(0, 8)
        .map((p) => ({ word: wordById.get(p.word_id), errors: p.error_count }))
        .filter((h) => h.word),
    [progress, wordById],
  )
  const hardCount = progress.filter((p) => p.error_count >= 2).length
  const modes = useMemo(() => modeStats(log).filter((m) => m.total >= 3), [log])

  const topics = useMemo(
    () =>
      articles
        .filter((a) => banks.has(a.slug))
        .map((article) => {
          const ids = banks.get(article.slug)!
          const st = topicStats(exLog, article.slug, new Set(ids))
          return { article, total: ids.length, ...st }
        }),
    [banks, exLog],
  )
  const grammar = useMemo(() => {
    const total = topics.reduce((s, x) => s + x.total, 0)
    const mastered = topics.reduce((s, x) => s + x.mastered, 0)
    const started = topics.filter((x) => x.attempted > 0).length
    const weak = topics.filter((x) => x.mistakes.length > 0).sort((a, b) => b.mistakes.length - a.mistakes.length).slice(0, 6)
    return { total, mastered, started, weak }
  }, [topics])

  const achievements = useMemo(
    () =>
      tracks({
        wordCount: progress.length,
        progress,
        log,
        topicsStarted: grammar.started,
        topicsMastered: topics.filter((x) => x.total > 0 && x.mastered === x.total).length,
        // A language without grammar yet has no grammar achievements to chase.
      }).filter((a) => topics.length > 0 || !a.id.startsWith('grammar')),
    [progress, log, grammar.started, topics],
  )

  if (loading) return <p className="text-white/50">{t('app.loading')}</p>
  if (failed) return <p className="text-bad">{failed.message}</p>

  const activityBars: Bar[] = days30.map((d) => ({
    key: d.key,
    label: dateLabel(d.date),
    value: d.total,
    detail: d.total > 0 ? t('stats.activityDayCorrect', { date: dateLabel(d.date), n: d.total, p: percent(d.correct, d.total) }) : t('stats.activityDay', { date: dateLabel(d.date), n: d.total }),
  }))
  const forecastBars: Bar[] = stats.next7.map((d, i) => ({
    key: d.date.toISOString(),
    label: i === 0 ? t('stats.today') : weekday(d.date),
    value: d.due,
    detail: i === 0 ? t('stats.forecastToday', { n: d.due }) : t('stats.forecastDay', { date: dateLabel(d.date), n: d.due }),
  }))

  return (
    <section className="space-y-5">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-2xl font-light tracking-tight sm:text-3xl">{t('stats.title')}</h1>
        {demo && (
          <Link to="/stats" className="rounded-full bg-accent/15 px-3 py-1 text-xs text-accent">
            {t('stats.demoExit')}
          </Link>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label={t('stats.words')} value={progress.length} hint={t('stats.wordsHint', { mature: stats.m.mature, fresh: stats.m.fresh })} />
        <Kpi
          label={t('stats.due')}
          value={stats.dueNow}
          hint={
            stats.next7[0].due > stats.dueNow
              ? t('stats.dueLater', { n: stats.next7[0].due - stats.dueNow })
              : stats.dueNow > 0
                ? t('stats.dueOnPractice')
                : stats.m.fresh > 0
                  ? t('stats.dueNew')
                  : t('stats.dueNone')
          }
        />
        <Kpi label={t('stats.streak')} value={stats.streak} hint={t('stats.streakHint', { n: stats.streak })} />
        <Kpi label={t('stats.accuracy')} value={stats.weekTotal > 0 ? `${stats.weekAccuracy}%` : '—'} hint={t('stats.reviews', { n: stats.weekTotal })} />
      </div>

      {/* Desktop: the cards flow in two columns, like a dashboard. */}
      <div className="flex flex-col gap-5 xl:block xl:columns-2 xl:gap-5 xl:*:mb-5 xl:*:break-inside-avoid">
        <Card
          title={t('stats.achievements')}
          note={t('stats.achievementsNote', { got: achievements.reduce((n, a) => n + unlocked(a), 0), total: achievements.reduce((n, a) => n + a.tiers.length, 0) })}
        >
          <div className="grid gap-x-8 gap-y-4 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
            {achievements.map((a) => {
              const got = unlocked(a)
              const next = a.tiers[got]
              return (
                <div key={a.id} className="min-w-0 space-y-1.5">
                  <Meter
                    label={a.title}
                    value={next === undefined ? 1 : Math.min(a.value, next)}
                    max={next === undefined ? 1 : next}
                    right={next === undefined ? t('stats.allTiers') : `${a.value} / ${next}`}
                    color={next === undefined ? 'bg-good' : 'bg-accent'}
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    {a.tiers.map((n, i) => (
                      <span
                        key={n}
                        title={a.tierHint(n)}
                        className={`grid h-6 min-w-6 place-items-center rounded-full px-1 text-[0.625rem] tabular-nums ${i < got ? 'bg-accent text-on-accent' : 'border border-white/12 text-white/50'}`}
                      >
                        {n >= 1000 ? `${n / 1000}k` : n}
                      </span>
                    ))}
                    <span className="ml-1 text-xs text-white/55">{a.hint}</span>
                  </div>
                </div>
              )
            })}
          </div>
        </Card>

        <Card title={t('stats.activity')} note={t('stats.reviews', { n: stats.monthTotal })}>
          {stats.monthTotal === 0 ? (
            <p className="text-sm text-white/60">{t('stats.activityEmpty')}</p>
          ) : (
            <BarChart data={activityBars} ariaLabel={t('stats.activityAria')} unit={(n) => t('stats.activityUnit', { n })} />
          )}
        </Card>

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-1">
          <Card title={t('stats.maturity')}>
            <StackedBar
              ariaLabel={t('stats.maturityAria')}
              segments={[
                { key: 'fresh', label: t('stats.fresh'), value: stats.m.fresh, color: 'bg-white/25' },
                { key: 'learning', label: t('stats.learning'), value: stats.m.learning, color: 'bg-accent/40' },
                { key: 'young', label: t('stats.young'), value: stats.m.young, color: 'bg-accent/70' },
                { key: 'mature', label: t('stats.mature'), value: stats.m.mature, color: 'bg-accent' },
              ]}
            />
          </Card>

          <Card title={t('stats.forecast')} note={t('stats.days7')}>
            <BarChart data={forecastBars} color="bg-accent-alt" height={110} ariaLabel={t('stats.forecastAria')} unit={(n) => t('stats.forecastUnit', { n })} />
          </Card>
        </div>

        {byLevel && byLevel.rows.length > 0 && (
          <Card title={t('stats.byLevel')} note={byLevel.unlevelled > 0 ? t('stats.unlevelled', { n: byLevel.unlevelled }) : undefined}>
            <div className="space-y-3">
              {byLevel.rows.map(([level, r]) => (
                <Meter key={level} label={level} value={r.mature} max={r.total} right={t('stats.levelMature', { mature: r.mature, total: r.total })} />
              ))}
            </div>
            <p className="text-xs text-white/55">{t('stats.levelNote')}</p>
          </Card>
        )}

        {modes.length > 0 && (
          <Card title={t('stats.modes')} note={t('stats.days90')}>
            <div className="space-y-3">
              {modes.map((m) => (
                <Meter key={m.mode} label={modeLabel(m.mode)} value={m.correct} max={m.total} right={`${percent(m.correct, m.total)}% · ${m.total}`} />
              ))}
            </div>
          </Card>
        )}

        {hardCount > 0 && (
          <Card title={t('stats.hard')} note={t('stats.hardNote', { n: hardCount })}>
            <ul className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
              {hardWords.map(({ word, errors }) => (
                <li key={word!.id} className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate">
                    {word!.term} <span className="text-white/55">— {word!.translation}</span>
                  </span>
                  <span className="shrink-0 text-white/55 tabular-nums">{errors}×</span>
                </li>
              ))}
            </ul>
            {!demo && (
              <button onClick={() => navigate('/practice', { state: { source: 'hard' } })} className="btn-ghost">
                {t('stats.practiseHard')}
              </button>
            )}
          </Card>
        )}

        {/* A language with vocabulary only (no grammar yet) has no grammar card. */}
        {topics.length > 0 && (
          <Card
            title={t('stats.grammar')}
            note={t('stats.grammarNote', {
              mastered: grammar.mastered,
              total: grammar.total,
              done: topics.filter((x) => topicStatus(x) === 'done').length,
              started: grammar.started,
              topics: topics.length,
            })}
          >
            <Meter label={t('stats.overall')} value={grammar.mastered} max={grammar.total} right={`${percent(grammar.mastered, grammar.total)}%`} color="bg-accent-alt" />

            {grammar.weak.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm tracking-widest text-white/55 uppercase">{t('stats.toReview')}</h3>
                <ul className="space-y-1.5">
                  {grammar.weak.map((w) => (
                    <li key={w.article.slug} className="flex items-center justify-between gap-3 text-sm">
                      <Link to={lp(`/grammar/${w.article.slug}`)} className="min-w-0 truncate hover:text-accent">
                        {w.article.title}
                      </Link>
                      <span className="flex shrink-0 items-center gap-3">
                        <span className="text-white/55">{t('stats.mistakes', { n: w.mistakes.length })}</span>
                        <button onClick={() => navigate(lp(`/grammar/${w.article.slug}/exercises`), { state: { mistakes: true } })} className="text-accent hover:underline">
                          {t('stats.review')}
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-2">
              <h3 className="text-sm tracking-widest text-white/55 uppercase">{t('stats.byTopic')}</h3>
              {categories.map((c) => {
                const rows = topics.filter((x) => x.article.category === c.name)
                if (rows.length === 0) return null
                const total = rows.reduce((s, x) => s + x.total, 0)
                const mastered = rows.reduce((s, x) => s + x.mastered, 0)
                return (
                  <details key={c.name} className="group rounded-2xl bg-white/5 px-4 py-3">
                    <summary className="cursor-pointer list-none">
                      <Meter label={c.name} value={mastered} max={total} right={`${mastered} / ${total}`} color="bg-accent-alt" />
                    </summary>
                    <ul className="mt-3 space-y-2.5 border-t border-white/10 pt-3">
                      {rows.map((x) => (
                        <li key={x.article.slug}>
                          <Meter
                            label={
                              <Link to={lp(`/grammar/${x.article.slug}`)} className="hover:text-accent">
                                {x.article.title}
                              </Link>
                            }
                            value={x.mastered}
                            max={x.total}
                            right={x.attempted === 0 ? t('stats.notStarted') : topicStatus(x) === 'done' ? t('stats.learned') : `${x.mastered} / ${x.total}`}
                            color="bg-accent-alt"
                          />
                        </li>
                      ))}
                    </ul>
                  </details>
                )
              })}
            </div>
            <p className="text-xs text-white/50">{t('stats.grammarFootnote')}</p>
          </Card>
        )}
      </div>

      {!demo && stats.monthTotal === 0 && grammar.started === 0 && (
        <p className="text-center text-sm text-white/55">
          {tr('stats.demoPrompt', {
            link: (s) => (
              <Link to="/stats?demo=1" className="text-accent hover:underline">
                {s}
              </Link>
            ),
          })}
        </p>
      )}
    </section>
  )
}
