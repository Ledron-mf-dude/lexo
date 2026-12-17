import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { LogRow } from '../lib/exerciseLog'
import { fixCount } from '../lib/exercises'
import { CONTRAST_PAIRS, useGrammarReview } from '../lib/grammarReview'
import { articles, SHORTS } from '../lib/grammar'
import { BLOCK_SIZE, buildRoute, hasPlacementTest, loadPlacement, savePlacement, TEST_LEVELS, testIsPartial, type TopicProgress } from '../lib/learningPath'
import { grammarPanelPref } from '../lib/prefs'
import { ContrastPairs } from './GrammarReview'
import LearningPath from './LearningPath'
import { langConfig, lp } from '../lib/lang'
import { t } from '../i18n'

interface Props {
  log: LogRow[] | undefined
  progress: Map<string, TopicProgress>
  /** Level and topic filters of the list («B1 · Часи»), applied to mixed practice too. */
  filterLabel: string | null
  practiceQuery: (extra: Record<string, string>) => string
  mistakes: number
  /** The list shows only the short «X or Y» topics; the chip toggles that filter. */
  shortsOn: boolean
  onShorts: () => void
}

interface Action {
  title: string
  text: string
  label: string
  to: string
  /** A second, quieter link next to the main button. */
  aside?: { label: string; to: string }
  /** Instead of following `to`: a step done in place (starting the route from A1). */
  onClick?: () => void
}

const hasShorts = articles.some((a) => a.category === SHORTS)

/**
 * The top of the Grammar page: one «Сьогодні» card with the single next step, then a row of chips for the other tools.
 * Route and contrast pairs open as panels under the chips, so the article list starts right below on a phone.
 */
export default function GrammarHub({ log, progress, filterLabel, practiceQuery, mistakes, shortsOn, onShorts }: Props) {
  const navigate = useNavigate()
  const [placement, setPlacement] = useState(loadPlacement)
  const { due, next, pairs } = useGrammarReview(log)
  const panel = grammarPanelPref.use()
  const route = useMemo(() => (placement ? buildRoute(placement, progress) : null), [placement, progress])
  const nextTopic = route?.todo[0]?.article
  const mixedQuery = practiceQuery({})

  // The next step, most urgent first: due repetition, then the placement test, then the route, then free practice.
  const action: Action = (() => {
    if (due > 0)
      return {
        title: t('hub.review.title'),
        text: t('hub.review.text', { n: due }),
        label: t('hub.review.label', { n: due }),
        to: lp('/grammar/practice?review=1'),
      }
    // A language without its test yet (German A1 pilot) starts the route from A1; a level can be picked in «Маршрут».
    if (!placement && !hasPlacementTest)
      return {
        title: t('hub.basics.title'),
        text: t('hub.basics.text'),
        label: t('hub.basics.label'),
        to: lp('/grammar'),
        onClick: () => {
          const p = { passed: null, scores: {}, weak: [], date: new Date().toISOString() }
          savePlacement(p)
          setPlacement(p)
        },
      }
    if (!placement)
      return {
        title: t('hub.test.title'),
        text: !testIsPartial
          ? t('hub.test.textFull')
          : TEST_LEVELS.length === 1
            ? t('hub.test.textOne', { n: BLOCK_SIZE, level: TEST_LEVELS[0] })
            : t('hub.test.textRange', { from: TEST_LEVELS[0], to: TEST_LEVELS.at(-1) ?? '' }),
        label: t('hub.test.label'),
        to: lp('/grammar/placement'),
      }
    if (nextTopic && route) {
      const p = progress.get(nextTopic.slug)
      const unseen = p ? p.total - p.attempted : 0
      const text =
        !p || p.attempted === 0
          ? t('hub.next.notStarted', { level: route.level })
          : unseen > 0
            ? t('hub.next.progressNew', { level: route.level, n: p.mastered, total: p.total, unseen })
            : t('hub.next.progress', { level: route.level, n: p.mastered, total: p.total })
      return {
        title: nextTopic.title,
        text,
        label: p && p.attempted > 0 ? t('hub.next.continue') : t('hub.next.start'),
        to: lp(`/grammar/${nextTopic.slug}/exercises`),
        aside: { label: t('hub.next.read'), to: lp(`/grammar/${nextTopic.slug}`) },
      }
    }
    return {
      title: t('hub.done.title'),
      text: t('hub.done.text'),
      label: t('hub.done.label'),
      to: lp(`/grammar/practice?${mixedQuery}`),
    }
  })()

  const toggle = (p: 'route' | 'pairs') => grammarPanelPref.set(panel === p ? 'none' : p)

  return (
    <div className="space-y-3">
      <div className="glass space-y-3 rounded-2xl p-4">
        <div className="min-w-0">
          <p className="text-xs tracking-widest text-white/55 uppercase">{t('hub.today')}</p>
          <p className="mt-1 font-medium">{action.title}</p>
          <p className="text-sm text-white/60">{action.text}</p>
          {due === 0 && next && (
            <p className="mt-1 text-xs text-white/55">
              {next.count > 0 ? t('hub.nextReviewCount', { days: next.days, n: next.count }) : t('hub.nextReview', { days: next.days })}
            </p>
          )}
        </div>
        <div className="flex gap-2 *:flex-1 sm:*:flex-none">
          {action.aside && (
            <Link to={action.aside.to} className="btn-ghost text-center">
              {action.aside.label}
            </Link>
          )}
          {action.onClick ? (
            <button onClick={action.onClick} className="btn-primary text-center">
              {action.label}
            </button>
          ) : (
            <Link to={action.to} className="btn-primary text-center">
              {action.label}
            </Link>
          )}
        </div>
      </div>

      <div className="chip-row" role="group" aria-label={t('hub.tools')}>
        <button onClick={() => toggle('route')} data-on={panel === 'route'} aria-expanded={panel === 'route'} className="chip">
          {t('hub.chip.route')} {panel === 'route' ? '▴' : '▾'}
        </button>
        {CONTRAST_PAIRS.length > 0 && (
          <button onClick={() => toggle('pairs')} data-on={panel === 'pairs'} aria-expanded={panel === 'pairs'} className="chip">
            {t('hub.chip.pairs')} {panel === 'pairs' ? '▴' : '▾'}
          </button>
        )}
        <button onClick={() => navigate(lp(`/grammar/practice?${mixedQuery}`))} className="chip" title={t('hub.chip.mixedHint')}>
          {filterLabel ? t('hub.chip.mixedFiltered', { filter: filterLabel }) : t('hub.chip.mixed')}
        </button>
        {fixCount > 0 && (
          <button onClick={() => navigate(lp(`/grammar/practice?${practiceQuery({ type: 'fix' })}`))} className="chip" title={t('hub.chip.fixHint', { n: fixCount })}>
            {t('hub.chip.fix')}
          </button>
        )}
        {mistakes > 0 && (
          <button onClick={() => navigate(lp('/grammar/practice?mistakes=1'))} className="chip">
            {t('hub.chip.mistakes', { n: mistakes })}
          </button>
        )}
        {hasShorts && (
          <button onClick={onShorts} data-on={shortsOn} aria-pressed={shortsOn} className="chip" title={t('hub.chip.shortsHint', { examples: langConfig.shortsExamples.map(([a, b]) => t('hub.chip.shortsPair', { a, b })).join(', ') })}
          >
            {t('hub.chip.shorts')}
          </button>
        )}
        {/* Both have English-only rules for now (lib/lang.ts `features`). */}
        {langConfig.features.verbDrills && (
          <button onClick={() => navigate(lp('/grammar/practice?type=words'))} className="chip" title={t('hub.chip.myWordsHint')}>
            {t('hub.chip.myWords')}
          </button>
        )}
        {langConfig.features.writing && (
          <button onClick={() => navigate(lp('/grammar/writing'))} className="chip" title={t('hub.chip.writingHint')}>
            {t('hub.chip.writing')}
          </button>
        )}
      </div>

      {panel === 'route' && <LearningPath progress={progress} placement={placement} onChange={setPlacement} />}
      {panel === 'pairs' && CONTRAST_PAIRS.length > 0 && <ContrastPairs pairs={pairs} />}
    </div>
  )
}
