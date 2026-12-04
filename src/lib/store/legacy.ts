import type { AnswerRec, Collection, ProgressRec, Rec, Records, ReviewRec, TagRec, WordRec } from './local'

/**
 * Rows of the old Supabase account (supabase/migrations) turned into records of the local store
 * (docs/PLAN-guest-and-languages.md, §3.7). Pure: no browser APIs, so it can be checked in Node.
 *
 * Running the import again, or on a second device, must create no duplicates and must not undo a later change, so:
 * - every record keeps its Supabase id;
 * - its `u` (change time) comes from the rows, not from the clock: a word's creation time, a schedule's last review,
 *   a log row's answer time, and 1 for a tag (the tables had no change time). A device copy with the same or a later
 *   `u` (edited, practised or deleted after the import) is kept;
 * - a tag whose name is already on the device under another id, and a word whose term is (a guest who added the same
 *   word before importing), are not added twice: the old rows point to the device's tag or word instead. The old
 *   schedule of such a word is dropped, its log rows are kept.
 */

export interface LegacyWord {
  id: string
  term: string
  translation: string
  definition?: string | null
  example?: string | null
  created_at: string
  audio_url?: string | null
  ipa?: string | null
  pos?: string | null
  note?: string | null
}

export interface LegacyTag {
  id: string
  name: string
  color?: string | null
}

export interface LegacyWordTag {
  word_id: string
  tag_id: string
}

export interface LegacyProgress {
  word_id: string
  ease_factor?: number | null
  interval_days?: number | null
  repetitions?: number | null
  due_at?: string | null
  last_reviewed?: string | null
  error_count?: number | null
  suspended_until?: string | null
  recall_ease_factor?: number | null
  recall_interval_days?: number | null
  recall_repetitions?: number | null
  recall_due_at?: string | null
  recall_last_reviewed?: string | null
}

export interface LegacyReview {
  id: string
  word_id: string
  mode: string
  correct: boolean
  reviewed_at: string
  given?: string | null
}

export interface LegacyAnswer {
  id: string
  article_slug: string
  question_id: string
  correct: boolean
  answered_at: string
}

/** Every table of the old account, as read. */
export interface LegacyData {
  words: LegacyWord[]
  tags: LegacyTag[]
  word_tags: LegacyWordTag[]
  progress: LegacyProgress[]
  review_log: LegacyReview[]
  exercise_log: LegacyAnswer[]
}

export type LegacyTable = keyof LegacyData

/** In the order they are read (and shown while reading). */
export const LEGACY_TABLES: LegacyTable[] = ['words', 'tags', 'word_tags', 'progress', 'review_log', 'exercise_log']

/** The device's records by collection, tombstones included (`raw`). */
export type DeviceRecords = { [C in LegacyCollection]: Records[C][] }

/** What the old account had: everything but the per-device results, which never left the browser. */
type LegacyCollection = Exclude<Collection, 'device'>

export interface LegacyPlan {
  /** Records to merge into the store: only the ones the device lacks or has an older copy of. */
  recs: { [C in LegacyCollection]: Records[C][] }
  /** Words and tags matched to ones already on the device (by term or name) instead of being added. */
  matched: { words: number; tags: number }
}

/** `u` of an imported tag: older than any change made on a device. */
const TAG_U = 1

function ms(iso: string | null | undefined): number | null {
  if (!iso) return null
  const t = Date.parse(iso)
  return Number.isFinite(t) ? t : null
}

function iso(v: string | null | undefined): string | null {
  const t = ms(v)
  return t === null ? null : new Date(t).toISOString()
}

const termKey = (t: string) => t.trim().toLowerCase().replace(/\s+/g, ' ')

/** Keeps the records the device lacks or holds an older copy of. */
function newer<R extends Rec>(device: Rec[], recs: R[]): R[] {
  const have = new Map(device.map((r) => [r.id, r.u]))
  return recs.filter((r) => {
    const u = have.get(r.id)
    return u === undefined || u < r.u
  })
}

export function planLegacyImport(data: LegacyData, device: DeviceRecords): LegacyPlan {
  // Tags: the device's tag of the same name wins over an old one with another id.
  const tagByName = new Map(device.tags.filter((t) => !t.d).map((t) => [t.name.trim(), t.id]))
  const deviceTagIds = new Set(device.tags.map((t) => t.id))
  const tagId = new Map<string, string>()
  const tags: TagRec[] = []
  let matchedTags = 0
  for (const t of data.tags) {
    const name = t.name.trim()
    const same = tagByName.get(name)
    if (same && same !== t.id && !deviceTagIds.has(t.id)) {
      tagId.set(t.id, same)
      matchedTags++
      continue
    }
    tagId.set(t.id, t.id)
    tags.push({ id: t.id, u: TAG_U, name, color: t.color ?? null })
  }

  const tagsOfWord = new Map<string, string[]>()
  for (const wt of data.word_tags) {
    const id = tagId.get(wt.tag_id)
    if (!id) continue
    const list = tagsOfWord.get(wt.word_id) ?? []
    if (!list.includes(id)) list.push(id)
    tagsOfWord.set(wt.word_id, list)
  }

  // Words: a live device word with the same term (and another id) takes the old word's place.
  // The old account was English only: a German word spelled the same is not the same word.
  const wordByTerm = new Map(device.words.filter((w) => !w.d && (w.lang ?? 'en') === 'en').map((w) => [termKey(w.term), w.id]))
  const deviceWordIds = new Set(device.words.map((w) => w.id))
  const wordId = new Map<string, string>()
  const words: WordRec[] = []
  const imported = new Set<string>()
  let matchedWords = 0
  for (const w of data.words) {
    const created = ms(w.created_at) ?? TAG_U
    const same = wordByTerm.get(termKey(w.term))
    if (same && same !== w.id && !deviceWordIds.has(w.id)) {
      wordId.set(w.id, same)
      matchedWords++
      continue
    }
    wordId.set(w.id, w.id)
    imported.add(w.id)
    words.push({
      id: w.id,
      u: created,
      lang: 'en',
      term: w.term,
      translation: w.translation,
      definition: w.definition ?? null,
      example: w.example ?? null,
      ipa: w.ipa ?? null,
      pos: w.pos ?? null,
      audio_url: w.audio_url ?? null,
      note: w.note ?? null,
      tagIds: tagsOfWord.get(w.id) ?? [],
      created,
    })
  }
  const createdOf = new Map(words.map((w) => [w.id, w.created]))

  const progress: ProgressRec[] = []
  for (const p of data.progress) {
    if (!imported.has(p.word_id)) continue
    const created = createdOf.get(p.word_id)!
    const lastReviewed = iso(p.last_reviewed)
    const recallLast = iso(p.recall_last_reviewed)
    progress.push({
      id: p.word_id,
      u: Math.max(created, ms(lastReviewed) ?? 0, ms(recallLast) ?? 0),
      ease_factor: p.ease_factor ?? 2.5,
      interval_days: p.interval_days ?? 0,
      repetitions: p.repetitions ?? 0,
      due_at: iso(p.due_at) ?? new Date(created).toISOString(),
      last_reviewed: lastReviewed,
      error_count: p.error_count ?? 0,
      suspended_until: iso(p.suspended_until),
      recall_ease_factor: p.recall_ease_factor ?? 2.5,
      recall_interval_days: p.recall_interval_days ?? 0,
      recall_repetitions: p.recall_repetitions ?? 0,
      recall_due_at: iso(p.recall_due_at),
      recall_last_reviewed: recallLast,
    })
  }

  const reviews: ReviewRec[] = []
  for (const r of data.review_log) {
    const at = ms(r.reviewed_at)
    const word = wordId.get(r.word_id)
    if (at === null || !word) continue
    reviews.push({ id: r.id, u: at, wordId: word, mode: r.mode, correct: Boolean(r.correct), ...(r.given ? { given: r.given } : {}), at })
  }

  const answers: AnswerRec[] = []
  for (const a of data.exercise_log) {
    const at = ms(a.answered_at)
    if (at === null) continue
    answers.push({ id: a.id, u: at, lang: 'en', slug: a.article_slug, questionId: a.question_id, correct: Boolean(a.correct), at })
  }

  return {
    recs: {
      words: newer(device.words, words),
      tags: newer(device.tags, tags),
      progress: newer(device.progress, progress),
      reviews: newer(device.reviews, reviews),
      answers: newer(device.answers, answers),
    },
    matched: { words: matchedWords, tags: matchedTags },
  }
}
