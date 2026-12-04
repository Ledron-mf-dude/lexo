import type { Progress, Tag, Word } from '../../types'
import { builtInColor } from '../tagTaxonomy'
import { studyLang } from '../lang'
import { all, newId, put, remove, type ProgressRec, type TagRec, type WordRec } from './local'

/**
 * Word, tag and progress operations on the local store, and the row shapes the UI has always seen
 * (snake_case fields such as `due_at` and `created_at`, as the Supabase tables had them).
 */

export type WordWithTags = Word & { tagIds: string[] }

/** Fields of a new word; everything else gets a default. */
export type NewWord = Pick<WordRec, 'term' | 'translation'> & Partial<Pick<WordRec, 'definition' | 'example' | 'ipa' | 'pos' | 'audio_url' | 'note' | 'tagIds' | 'lang' | 'article' | 'plural'>>

export function toWord(r: WordRec, liveTags: Set<string>): WordWithTags {
  return {
    id: r.id,
    lang: r.lang,
    term: r.term,
    translation: r.translation,
    definition: r.definition,
    example: r.example,
    audio_url: r.audio_url,
    ipa: r.ipa,
    pos: r.pos,
    note: r.note,
    // Only nouns of languages with articles have these (schema 2); other words, and every older record, lack them.
    ...(r.article && { article: r.article }),
    ...(r.plural && { plural: r.plural }),
    created_at: new Date(r.created).toISOString(),
    // A deleted tag disappears from its words here, so deleting it does not rewrite every word.
    tagIds: r.tagIds.filter((id) => liveTags.has(id)),
  }
}

export function toTag(r: TagRec): Tag {
  return { id: r.id, name: r.name, color: r.color }
}

export function toProgress(r: ProgressRec): Progress {
  return { ...r, word_id: r.id }
}

/** The schedule of a word never practised: due now, both directions at the start. */
export function freshProgress(wordId: string, at = new Date()): Omit<ProgressRec, 'u' | 'd'> {
  return {
    id: wordId,
    ease_factor: 2.5,
    interval_days: 0,
    repetitions: 0,
    due_at: at.toISOString(),
    last_reviewed: null,
    error_count: 0,
    suspended_until: null,
    recall_ease_factor: 2.5,
    recall_interval_days: 0,
    recall_repetitions: 0,
    recall_due_at: null,
    recall_last_reviewed: null,
  }
}

/** Live tags as a name -> id map. */
function tagIdsByName() {
  return new Map(all('tags').map((t) => [t.name, t.id]))
}

/** Ids for the given tag names, creating the missing tags. */
export function ensureTags(names: string[]): string[] {
  if (names.length === 0) return []
  const byName = tagIdsByName()
  const missing = [...new Set(names.filter((n) => !byName.has(n)))]
  if (missing.length > 0) {
    const created = missing.map((name) => ({ id: newId(), name, color: builtInColor(name) ?? null }))
    put('tags', created)
    for (const t of created) byName.set(t.name, t.id)
  }
  return names.map((n) => byName.get(n)!)
}

/** Adds words, each with a fresh schedule (what the `create_progress_for_word` trigger did). Returns their ids. */
export function addWords(words: NewWord[], created = Date.now()): string[] {
  const recs = words.map((w) => ({
    id: newId(),
    lang: w.lang ?? studyLang,
    term: w.term,
    translation: w.translation,
    definition: w.definition ?? null,
    example: w.example ?? null,
    ipa: w.ipa ?? null,
    pos: w.pos ?? null,
    audio_url: w.audio_url ?? null,
    note: w.note ?? null,
    // Written only when there is a value, so an English word is stored exactly as before.
    ...(w.article && { article: w.article }),
    ...(w.plural && { plural: w.plural }),
    tagIds: w.tagIds ?? [],
    created,
  }))
  put('words', recs)
  const at = new Date(created)
  put('progress', recs.map((r) => freshProgress(r.id, at)))
  return recs.map((r) => r.id)
}

/** Deletes words with their schedules; their review rows drop out of view (see the review log readers). */
export function deleteWords(ids: string[]) {
  remove('words', ids)
  remove('progress', ids)
}

/** Language of a word record; words stored before languages existed are English. */
export const langOf = (w: { lang?: string }) => w.lang ?? 'en'

/**
 * Live words of the study language. Each language has its own dictionary, schedules and practice log; tags are
 * shared (docs/PLAN-guest-and-languages.md, §3.2).
 */
export function langWords(): WordRec[] {
  return all('words').filter((w) => langOf(w) === studyLang)
}

/** Ids of the study language's words that are not deleted. */
export function liveWordIds(): Set<string> {
  return new Set(langWords().map((w) => w.id))
}
