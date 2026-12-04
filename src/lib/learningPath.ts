import { topicStats, type LogRow } from './exerciseLog'
import { exerciseIds, shuffle, itemsOf, type Item } from './exercises'
import { articles, courseStep, LEVELS, startLevel, type Article, type Level } from './grammar'
import { clearDevice, readDevice, writeDevice } from './deviceData'
import { langContent } from './langContent'

const placementIds = langContent().placement as Partial<Record<Level, string[]>>

/**
 * Placement test and learning path. The test walks up the levels in blocks of a few questions.
 * A single failed block no longer ends the test: it keeps going so a careless slip on an easy level
 * does not hide what the learner actually knows higher up. It stops only when a block is a complete
 * miss (too high a level to be worth continuing) or the learner ends it themselves.
 * The path then offers the topics of the first level not yet passed, with weak topics first regardless
 * of which level they belong to.
 * The result is kept per browser (no database table needed).
 */

// The test ends at C2, the highest level of the knowledge base.
export const PLACEMENT_LEVELS: Level[] = ['A1', 'A2', 'B1', 'B1+', 'B2', 'C1', 'C2']
export const BLOCK_SIZE = 6
/** Correct answers out of BLOCK_SIZE needed to pass a level. */
export const PASS_MARK = 5

export interface Placement {
  /** Highest level whose score met PASS_MARK; null if none did. Earlier levels may have failed silently. */
  passed: Level | null
  /** Correct answers per level tried. */
  scores: Partial<Record<Level, number>>
  /** Topics answered wrongly during the test: they come first on the path. */
  weak: string[]
  date: string
}

/** Levels that have topics in the study language: a language being written (German A1 first) offers only these by hand. */
export const ROUTE_LEVELS: Level[] = PLACEMENT_LEVELS.filter((l) => articles.some((a) => startLevel(a) === l))

/**
 * The test exists once the language has its hand-picked list (src/content/<lang>/placement.json). Without it the
 * Grammar page offers the route from A1 or a level picked by hand, and no test: whole banks hold harder questions and
 * questions with several right answers, which a test without «Мій варіант теж правильний» must not ask.
 */
export const hasPlacementTest = PLACEMENT_LEVELS.some((l) => (placementIds[l]?.length ?? 0) > 0)

/** The levels the test walks through: those with a list (English: all of them), so it ends where the content ends. */
export const TEST_LEVELS: Level[] = PLACEMENT_LEVELS.filter((l) => (placementIds[l]?.length ?? 0) > 0)

/**
 * The test stops below C2 because the language has no higher topics yet (German: A1 only). Its result then says
 * «passed up to here», not «everything passed», and the texts say that the test checks only these levels.
 */
export const testIsPartial = TEST_LEVELS.length > 0 && TEST_LEVELS.at(-1) !== PLACEMENT_LEVELS.at(-1)

/** The highest level the language has topics of: the route stays there once it is passed (English: C2). */
const TOP_LEVEL: Level = ROUTE_LEVELS.at(-1) ?? PLACEMENT_LEVELS[0]

/** The highest level with a passing score, scanning from A1 up. A weaker level in between does not cap it. */
export function passedLevel(scores: Partial<Record<Level, number>>): Level | null {
  let passed: Level | null = null
  for (const l of PLACEMENT_LEVELS) if ((scores[l] ?? 0) >= PASS_MARK) passed = l
  return passed
}

// The result belongs to the study language and syncs with the other device data (lib/deviceData.ts).
export function loadPlacement(): Placement | null {
  return readDevice<Placement>('placement') ?? null
}

export function savePlacement(p: Placement) {
  writeDevice('placement', p)
}

/** Clears the saved placement result, so the route offers the test again instead of picking up where it left off. */
export function resetPlacement() {
  clearDevice('placement')
}

/**
 * The level to study after the test: the first one not passed, but no higher than the language's topics go
 * (English: C2 once everything is passed; German: A1, to consolidate, until A2 is written).
 */
export function studyLevelAfter(passed: Level | null): Level {
  if (passed === null) return PLACEMENT_LEVELS[0]
  const i = PLACEMENT_LEVELS.indexOf(passed)
  return PLACEMENT_LEVELS[Math.min(i + 1, PLACEMENT_LEVELS.indexOf(TOP_LEVEL))]
}

/** Topics the placement test draws from (their banks must be loaded first): those of the listed questions, or a level's starting topics. */
export const placementSlugs: string[] = [
  ...new Set(
    PLACEMENT_LEVELS.flatMap((level) => {
      const ids = placementIds[level] ?? []
      return ids.length > 0 ? ids.map((id) => id.replace(/-\d+$/, '')) : articles.filter((a) => startLevel(a) === level).map((a) => a.slug)
    }),
  ),
]

/** Questions for one level: from different topics that start at that level, quick types only (choice and fill). */
export function drawBlock(level: Level): Item[] {
  // One question per topic, so a block samples several areas of the level.
  const byTopic = new Map<string, Item[]>()
  for (const item of placementPool(level)) byTopic.set(item.slug, [...(byTopic.get(item.slug) ?? []), item])
  return shuffle([...byTopic.values()])
    .slice(0, BLOCK_SIZE)
    .map((items) => shuffle(items)[0])
}

/**
 * The questions the test may ask at a level: a hand-picked list (src/content/<lang>/placement.json) of gap questions
 * of that level with one clear answer. A topic's bank also holds harder and theory questions, and the test
 * offers no «my answer is right too», so it does not draw from whole banks.
 */
function placementPool(level: Level): Item[] {
  const items: Item[] = []
  for (const id of placementIds[level] ?? []) {
    const slug = id.replace(/-\d+$/, '')
    const item = itemsOf(slug).find((i) => i.q.id === id)
    if (item) items.push(item)
    else console.warn(`placement.json: no question ${id}`)
  }
  if (items.length > 0) return items
  // A level without a list falls back to the quick questions of the topics that start there.
  return articles
    .filter((a) => startLevel(a) === level)
    .flatMap((a) => itemsOf(a.slug).filter((i) => i.q.type === 'choice' || i.q.type === 'fill'))
}

export type TopicStatus = 'new' | 'progress' | 'done'

export interface TopicProgress {
  mastered: number
  total: number
  attempted: number
}

/** Share of a topic's questions whose latest answer must be right for the topic to count as learned. */
export const MASTERY = 0.8

/**
 * The one definition of «засвоєно» used everywhere (topic list, article, route): the latest answer is right
 * for at least 80% of all the topic's questions. Unseen questions come first in a round, so this is reached by going on.
 */
export function topicStatus(p: TopicProgress | undefined): TopicStatus {
  if (!p || p.attempted === 0) return 'new'
  return p.total > 0 && p.mastered / p.total >= MASTERY ? 'done' : 'progress'
}

/** Progress of every topic with exercises, from the answer log. */
export function topicProgress(log: LogRow[] | undefined): Map<string, TopicProgress> {
  const map = new Map<string, TopicProgress>()
  for (const [slug, ids] of exerciseIds) {
    const st = topicStats(log, slug, new Set(ids))
    map.set(slug, { mastered: st.mastered, total: ids.length, attempted: st.attempted })
  }
  return map
}

/** Right answers still needed for the topic to count as learned. */
export const toMastery = (p: TopicProgress) => Math.max(0, Math.ceil(p.total * MASTERY) - p.mastered)

export interface Route {
  level: Level
  /** Topics to work on, in order: weak ones from the test, then started, then new. */
  todo: { article: Article; status: TopicStatus; weak: boolean }[]
  done: Article[]
  total: number
}

const levelRank = (l: Level | undefined) => (l ? LEVELS.indexOf(l) : Infinity)

/**
 * The path for a placement result. The study level moves up by itself once 80% of its topics are learned,
 * so the path keeps going after the test without retaking it.
 */
export function buildRoute(placement: Placement, progress: Map<string, TopicProgress>): Route {
  const withBank = articles.filter((a) => progress.has(a.slug))
  let level = studyLevelAfter(placement.passed)
  for (;;) {
    const topics = withBank.filter((a) => startLevel(a) === level)
    const learned = topics.filter((a) => topicStatus(progress.get(a.slug)) === 'done').length
    const next = PLACEMENT_LEVELS[PLACEMENT_LEVELS.indexOf(level) + 1]
    if (!next || topics.length === 0 || learned / topics.length < 0.8) break
    level = next
  }
  // Weak topics from the test count only up to the study level (a harder one will come with its own level).
  const weak = new Set(placement.weak)
  const inRoute = withBank.filter((a) => startLevel(a) === level || (weak.has(a.slug) && levelRank(startLevel(a)) <= levelRank(level)))
  const rank = (a: Article) => {
    const st = topicStatus(progress.get(a.slug))
    return (weak.has(a.slug) ? 0 : 3) + (st === 'progress' ? 0 : 1)
  }
  const todo = inRoute
    .filter((a) => topicStatus(progress.get(a.slug)) !== 'done')
    .sort((a, b) => rank(a) - rank(b) || courseStep(a.slug) - courseStep(b.slug))
    .map((article) => ({ article, status: topicStatus(progress.get(article.slug)), weak: weak.has(article.slug) }))
  const done = inRoute.filter((a) => topicStatus(progress.get(a.slug)) === 'done')
  return { level, todo, done, total: inRoute.length }
}
