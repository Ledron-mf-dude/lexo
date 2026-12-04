import { useQuery } from '@tanstack/react-query'
import { studyLang } from './lang'
import { all, newId, put, ready } from './store/local'

export interface LogRow {
  article_slug: string
  question_id: string
  correct: boolean
  answered_at: string
}

async function readLog(): Promise<LogRow[]> {
  await ready()
  // Slugs may repeat across languages, so the log of each language is read apart.
  return all('answers')
    .filter((a) => (a.lang ?? 'en') === studyLang)
    .sort((a, b) => b.at - a.at || b.u - a.u)
    .map((a) => ({ article_slug: a.slug, question_id: a.questionId, correct: a.correct, answered_at: new Date(a.at).toISOString() }))
}

/** All grammar answers, newest first. */
export function useExerciseLog() {
  return useQuery({ queryKey: ['exercise_log'], queryFn: readLog })
}

function logAnswer(a: { slug: string; questionId: string; correct: boolean }) {
  put('answers', [{ id: newId(), lang: studyLang, slug: a.slug, questionId: a.questionId, correct: a.correct, at: Date.now() }])
}

/** Logs grammar answers on the device. */
export function useLogAnswer() {
  return { mutate: logAnswer }
}

export interface TopicStats {
  /** Questions whose latest answer is correct. */
  mastered: number
  /** Questions answered at least once. */
  attempted: number
  /** Ids of questions whose latest answer is wrong. */
  mistakes: string[]
}

/** Latest answer per question decides: a question is "mastered" once its most recent attempt was right. */
export function topicStats(log: LogRow[] | undefined, slug: string, validIds: Set<string>): TopicStats {
  const latest = new Map<string, boolean>()
  for (const row of log ?? []) {
    if (row.article_slug === slug && validIds.has(row.question_id) && !latest.has(row.question_id)) latest.set(row.question_id, row.correct)
  }
  const mistakes = [...latest].filter(([, ok]) => !ok).map(([id]) => id)
  return { mastered: latest.size - mistakes.length, attempted: latest.size, mistakes }
}

export interface LastAnswer {
  at: number
  correct: boolean
}

/** The latest answer to every question ever answered, keyed `slug/id`; a question missing from it was never shown. */
export function answerHistory(log: LogRow[] | undefined): Map<string, LastAnswer> {
  const out = new Map<string, LastAnswer>()
  for (const row of log ?? []) {
    const key = `${row.article_slug}/${row.question_id}`
    if (!out.has(key)) out.set(key, { at: Date.parse(row.answered_at), correct: row.correct })
  }
  return out
}

/** Every question, across all topics, whose latest answer is wrong (newest mistakes first). */
export function allMistakes(log: LogRow[] | undefined, ids: Map<string, string[]>): { slug: string; id: string }[] {
  const seen = new Set<string>()
  const out: { slug: string; id: string }[] = []
  for (const row of log ?? []) {
    const key = `${row.article_slug}/${row.question_id}`
    if (seen.has(key)) continue
    seen.add(key)
    if (!row.correct && ids.get(row.article_slug)?.includes(row.question_id)) out.push({ slug: row.article_slug, id: row.question_id })
  }
  return out
}
