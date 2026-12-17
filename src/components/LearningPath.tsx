import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { buildRoute, hasPlacementTest, PLACEMENT_LEVELS, resetPlacement, ROUTE_LEVELS, savePlacement, type Placement, type TopicProgress, type TopicStatus } from '../lib/learningPath'
import { lp } from '../lib/lang'
import { t } from '../i18n'
import { tr } from '../i18n/react'

const DOT: Record<TopicStatus, string> = {
  new: 'border border-white/30',
  progress: 'bg-accent',
  done: 'bg-good',
}

const PREVIEW = 4

/**
 * «Ваш маршрут» on the Grammar page: the topics of the level to study, or, before the placement test, a manual level choice.
 * The test itself is offered by the «Сьогодні» card above, so it is not repeated here.
 */
export default function LearningPath({ progress, placement, onChange }: { progress: Map<string, TopicProgress>; placement: Placement | null; onChange: (p: Placement | null) => void }) {
  const [expanded, setExpanded] = useState(false)
  const route = useMemo(() => (placement ? buildRoute(placement, progress) : null), [placement, progress])

  function reset() {
    if (!window.confirm(t('path.resetConfirm'))) return
    resetPlacement()
    onChange(null)
  }

  // A level picked by hand is stored like a test result that passed the level below it, with no scores.
  function chooseLevel(level: (typeof PLACEMENT_LEVELS)[number]) {
    const i = PLACEMENT_LEVELS.indexOf(level)
    const p: Placement = { passed: i === 0 ? null : PLACEMENT_LEVELS[i - 1], scores: {}, weak: [], date: new Date().toISOString() }
    savePlacement(p)
    onChange(p)
  }

  if (!placement || !route) {
    return (
      <div className="glass space-y-3 rounded-2xl p-4">
        <div>
          <p className="font-medium">{t('path.title')}</p>
          {ROUTE_LEVELS.length === 1 ? (
            // One level of topics (German A1): nothing to choose, only whether to take the test first.
            <p className="text-sm text-white/60">
              {hasPlacementTest
                ? tr('path.oneLevelTest', {
                    level: ROUTE_LEVELS[0],
                    link: (s) => (
                      <Link to={lp('/grammar/placement')} className="text-accent hover:underline">
                        {s}
                      </Link>
                    ),
                  })
                : t('path.oneLevel', { level: ROUTE_LEVELS[0] })}
            </p>
          ) : hasPlacementTest ? (
            <p className="text-sm text-white/60">
              {tr('path.chooseOrTest', {
                link: (s) => (
                  <Link to={lp('/grammar/placement')} className="text-accent hover:underline">
                    {s}
                  </Link>
                ),
              })}
            </p>
          ) : (
            <p className="text-sm text-white/60">{t('path.choose')}</p>
          )}
        </div>
        <div className="chip-row" role="group" aria-label={t('path.levelGroup')}>
          {ROUTE_LEVELS.map((l) => (
            <button key={l} onClick={() => chooseLevel(l)} className="chip">
              {ROUTE_LEVELS.length === 1 ? t('path.startFrom', { level: l }) : l}
            </button>
          ))}
        </div>
      </div>
    )
  }

  const [first, ...rest] = route.todo
  const shown = expanded ? rest : rest.slice(0, PREVIEW)
  return (
    <div className="glass space-y-3 rounded-2xl p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-medium">
          {tr('path.titleLevel', { level: route.level, span: (s) => <span className="text-white/60">{s}</span> })}
        </p>
        <div className="flex items-center gap-2 text-xs text-white/55">
          {hasPlacementTest ? (
            <Link to={lp('/grammar/placement')} className="hover:text-white">
              {Object.keys(placement.scores).length > 0 ? t('path.retake', { level: placement.passed ?? 'A1' }) : t('path.manualTakeTest')}
            </Link>
          ) : (
            <span>{t('path.manual')}</span>
          )}
          <span aria-hidden="true">·</span>
          <button onClick={reset} className="hover:text-white">
            {t('path.reset')}
          </button>
        </div>
      </div>

      <div className="space-y-1">
        <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full bg-good transition-all" style={{ width: `${(route.done.length / Math.max(1, route.total)) * 100}%` }} />
        </div>
        <p className="text-xs text-white/55">
          {t('path.learned', { done: route.done.length, total: route.total })}
        </p>
      </div>

      {first ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-white/5 p-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-white/55">{first.weak ? t('path.nextWeak') : t('path.next')}</p>
            <p className="truncate">{first.article.title}</p>
          </div>
          <div className="flex w-full gap-2 *:flex-1 sm:w-auto sm:*:flex-none">
            <Link to={lp(`/grammar/${first.article.slug}`)} className="btn-ghost text-center">
              {t('path.read')}
            </Link>
            <Link to={lp(`/grammar/${first.article.slug}/exercises`)} className="btn-primary text-center">
              {t('path.exercises')}
            </Link>
          </div>
        </div>
      ) : (
        <p className="text-sm text-good">{t('path.allLearned')}</p>
      )}

      {rest.length > 0 && (
        <ul className="divide-y divide-white/6 text-sm">
          {shown.map(({ article, status, weak }) => (
            <li key={article.slug}>
              <Link to={lp(`/grammar/${article.slug}`)} className="flex items-center gap-2.5 py-2 hover:text-accent">
                <span className={`size-2 shrink-0 rounded-full ${DOT[status]}`} aria-label={status === 'progress' ? t('path.status.progress') : t('path.status.new')} />
                <span className="min-w-0 flex-1 truncate">{article.title}</span>
                {weak && <span className="shrink-0 text-xs text-bad/80">{t('path.weak')}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {(rest.length > PREVIEW || route.done.length > 0) && (
        <button onClick={() => setExpanded((e) => !e)} className="text-sm text-accent hover:underline">
          {expanded ? t('path.collapse') : t('path.all', { n: route.total })}
        </button>
      )}
      {expanded && route.done.length > 0 && (
        <ul className="divide-y divide-white/6 text-sm text-white/50">
          {route.done.map((a) => (
            <li key={a.slug}>
              <Link to={lp(`/grammar/${a.slug}`)} className="flex items-center gap-2.5 py-2 hover:text-white">
                <span className={`size-2 shrink-0 rounded-full ${DOT.done}`} aria-label={t('path.status.done')} />
                <span className="min-w-0 flex-1 truncate">{a.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
