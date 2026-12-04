import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { buildRoute, hasPlacementTest, PLACEMENT_LEVELS, resetPlacement, ROUTE_LEVELS, savePlacement, type Placement, type TopicProgress, type TopicStatus } from '../lib/learningPath'
import { lp } from '../lib/lang'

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
    if (!window.confirm('Скинути маршрут і результат тесту рівня? Рівень можна буде обрати знову або пройти тест.')) return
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
          <p className="font-medium">Ваш маршрут</p>
          {ROUTE_LEVELS.length === 1 ? (
            // One level of topics (German A1): nothing to choose, only whether to take the test first.
            <p className="text-sm text-white/60">
              Маршрут веде темами {ROUTE_LEVELS[0]} по порядку.{' '}
              {hasPlacementTest && (
                <>
                  <Link to={lp('/grammar/placement')} className="text-accent hover:underline">Тест рівня</Link> перевірить {ROUTE_LEVELS[0]} і поставить першими теми, де будуть помилки; можна й почати одразу.
                </>
              )}
            </p>
          ) : hasPlacementTest ? (
            <p className="text-sm text-white/60">
              Найточніше маршрут складе <Link to={lp('/grammar/placement')} className="text-accent hover:underline">тест рівня</Link>. Якщо рівень ви знаєте, оберіть його самі: маршрут
              почнеться з тем цього рівня.
            </p>
          ) : (
            <p className="text-sm text-white/60">Оберіть рівень: маршрут почнеться з тем цього рівня по порядку.</p>
          )}
        </div>
        <div className="chip-row" role="group" aria-label="Рівень маршруту">
          {ROUTE_LEVELS.map((l) => (
            <button key={l} onClick={() => chooseLevel(l)} className="chip">
              {ROUTE_LEVELS.length === 1 ? `Почати з ${l}` : l}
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
          Ваш маршрут <span className="text-white/60">· {route.level}</span>
        </p>
        <div className="flex items-center gap-2 text-xs text-white/55">
          {hasPlacementTest ? (
            <Link to={lp('/grammar/placement')} className="hover:text-white">
              {Object.keys(placement.scores).length > 0 ? `тест: ${placement.passed ?? 'A1'} · пройти ще раз` : 'рівень обрано вручну · пройти тест'}
            </Link>
          ) : (
            <span>рівень обрано вручну</span>
          )}
          <span aria-hidden="true">·</span>
          <button onClick={reset} className="hover:text-white">
            скинути маршрут
          </button>
        </div>
      </div>

      <div className="space-y-1">
        <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full bg-good transition-all" style={{ width: `${(route.done.length / Math.max(1, route.total)) * 100}%` }} />
        </div>
        <p className="text-xs text-white/55">
          Засвоєно тем: {route.done.length} / {route.total}. Тема засвоєна, коли останні відповіді правильні щонайменше на 80% її запитань.
        </p>
      </div>

      {first ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-white/5 p-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-white/55">Наступна тема{first.weak ? ' · була помилка в тесті' : ''}</p>
            <p className="truncate">{first.article.title}</p>
          </div>
          <div className="flex w-full gap-2 *:flex-1 sm:w-auto sm:*:flex-none">
            <Link to={lp(`/grammar/${first.article.slug}`)} className="btn-ghost text-center">
              Читати
            </Link>
            <Link to={lp(`/grammar/${first.article.slug}/exercises`)} className="btn-primary text-center">
              Вправи
            </Link>
          </div>
        </div>
      ) : (
        <p className="text-sm text-good">Усі теми маршруту засвоєно.</p>
      )}

      {rest.length > 0 && (
        <ul className="divide-y divide-white/6 text-sm">
          {shown.map(({ article, status, weak }) => (
            <li key={article.slug}>
              <Link to={lp(`/grammar/${article.slug}`)} className="flex items-center gap-2.5 py-2 hover:text-accent">
                <span className={`size-2 shrink-0 rounded-full ${DOT[status]}`} aria-label={status === 'progress' ? 'в процесі' : 'не почато'} />
                <span className="min-w-0 flex-1 truncate">{article.title}</span>
                {weak && <span className="shrink-0 text-xs text-bad/80">помилка в тесті</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {(rest.length > PREVIEW || route.done.length > 0) && (
        <button onClick={() => setExpanded((e) => !e)} className="text-sm text-accent hover:underline">
          {expanded ? 'Згорнути' : `Усі теми маршруту · ${route.total}`}
        </button>
      )}
      {expanded && route.done.length > 0 && (
        <ul className="divide-y divide-white/6 text-sm text-white/50">
          {route.done.map((a) => (
            <li key={a.slug}>
              <Link to={lp(`/grammar/${a.slug}`)} className="flex items-center gap-2.5 py-2 hover:text-white">
                <span className={`size-2 shrink-0 rounded-full ${DOT.done}`} aria-label="засвоєно" />
                <span className="min-w-0 flex-1 truncate">{a.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
