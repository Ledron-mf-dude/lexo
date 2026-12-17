import { useMutation, useQuery } from '@tanstack/react-query'
import type { PracticeMode, Progress, Tag, Word } from '../types'
import { setRecordings } from './speech'
import { all, get, newId, patch, put, ready, remove, type WordRec } from './store/local'
import { addWords, deleteWords, ensureTags, langWords, liveWordIds, toProgress, toTag, toWord, type WordWithTags } from './store/model'
import { splitTerm } from './study'
import { builtInColor, canonicalTag, tagLabel } from './tagTaxonomy'
import { compareText, t } from '../i18n'

/**
 * React hooks over the local store (lib/store). Queries read the device; mutations write to it, and the store's
 * change events refresh the affected queries (lib/queryClient.ts), so no hook needs to invalidate by hand.
 */

export type { WordWithTags }

export interface WordInput {
  id?: string
  term: string
  translation: string
  definition: string
  example: string
  tagNames: string[]
  /** Pronunciation from Wiktionary; undefined leaves the stored value as it is. */
  ipa?: string
  pos?: string
  audio_url?: string
  /** Personal hint; undefined leaves it as it is. */
  note?: string
  /**
   * German and Spanish nouns: the article (gender) and the plural; undefined leaves them as they are, '' clears them.
   * A term typed with its article («der Tisch, -e») is split into these when no article is given.
   */
  article?: string
  plural?: string
}

/** The term, article and plural to store: a noun typed with its article is split (lib/study.ts `splitTerm`). */
function nounFields(input: Pick<WordInput, 'term' | 'article' | 'plural'>): { term: string; article?: string; plural?: string } {
  const split = input.article ? null : splitTerm(input.term)
  if (!split) return { term: input.term, article: input.article, plural: input.plural }
  return { term: split.term, article: split.article ?? '', plural: input.plural?.trim() || split.plural || '' }
}

/** Newest first; words of one import share their creation time, so term and id keep the order stable. */
function byNewest(a: WordWithTags, b: WordWithTags) {
  return b.created_at.localeCompare(a.created_at) || a.term.localeCompare(b.term) || a.id.localeCompare(b.id)
}

async function readWords(): Promise<WordWithTags[]> {
  await ready()
  const liveTags = new Set(all('tags').map((t) => t.id))
  const rows = langWords()
    .map((w) => toWord(w, liveTags))
    .sort(byNewest)
  setRecordings(rows)
  return rows
}

export function useWords() {
  return useQuery({ queryKey: ['words'], queryFn: readWords })
}

export function useTags() {
  return useQuery({
    queryKey: ['tags'],
    queryFn: async (): Promise<Tag[]> => {
      await ready()
      return all('tags')
        .map(toTag)
        .sort((a, b) => compareText(tagLabel(a.name), tagLabel(b.name)))
    },
  })
}

const orNull = (s: string) => s.trim() || null

export function useSaveWord() {
  return useMutation({
    mutationFn: async (input: WordInput) => {
      const noun = nounFields(input)
      const fields = {
        term: noun.term.trim(),
        translation: input.translation.trim(),
        definition: orNull(input.definition),
        example: orNull(input.example),
        ...(input.ipa !== undefined && { ipa: orNull(input.ipa) }),
        ...(input.pos !== undefined && { pos: orNull(input.pos) }),
        ...(input.audio_url !== undefined && { audio_url: orNull(input.audio_url) }),
        ...(input.note !== undefined && { note: orNull(input.note) }),
        ...(noun.article !== undefined && { article: orNull(noun.article) }),
        ...(noun.plural !== undefined && { plural: orNull(noun.plural) }),
      }
      const tagIds = [...new Set(ensureTags(input.tagNames.map(canonicalTag)))]
      if (input.id) patch('words', [{ id: input.id, ...fields, tagIds }])
      else addWords([{ ...fields, tagIds }])
    },
  })
}

/** «Відкласти»: leaves a word out of practice until `until` (null brings it back). */
export function useSuspendWord() {
  return useMutation({
    mutationFn: async ({ wordId, until }: { wordId: string; until: Date | null }) => {
      patch('progress', [{ id: wordId, suspended_until: until?.toISOString() ?? null }])
    },
  })
}

export function useDeleteWord() {
  return useMutation({
    mutationFn: async (id: string) => deleteWords([id]),
  })
}

export interface ImportResult {
  added: number
  skipped: number
}

const CHUNK = 200

/** Adds parsed words, skipping terms that already exist. Each new word gets its schedule. */
export function useImportWords() {
  return useMutation({
    mutationFn: async (args: {
      words: WordInput[]
      extraTag: string
      onProgress?: (done: number, total: number) => void
    }): Promise<ImportResult> => {
      await ready()
      const existing = new Set(langWords().map((w) => w.term.toLowerCase()))
      const fresh: WordInput[] = []
      for (const input of args.words) {
        // «der Tisch, -e» in a list is the noun Tisch with its article and plural.
        const w = { ...input, ...nounFields(input) }
        const key = w.term.toLowerCase()
        if (existing.has(key)) continue
        existing.add(key)
        fresh.push(w)
      }
      // Tag names typed by the user or read from a file: a built-in tag's shown name («travel») is that tag.
      const extra = canonicalTag(args.extraTag)
      const withTags = fresh.map((w) => {
        const names = w.tagNames.map(canonicalTag)
        return { ...w, tagNames: extra ? [...new Set([...names, extra])] : [...new Set(names)] }
      })

      const tagNames = [...new Set(withTags.flatMap((w) => w.tagNames))]
      const tagIds = ensureTags(tagNames)
      const tagIdByName = new Map(tagNames.map((n, i) => [n, tagIds[i]]))

      // One creation time for the whole import, as the database gave one transaction.
      const created = Date.now()
      let done = 0
      for (let i = 0; i < withTags.length; i += CHUNK) {
        const batch = withTags.slice(i, i + CHUNK)
        addWords(
          batch.map((w) => ({
            term: w.term,
            translation: w.translation,
            definition: w.definition || null,
            example: w.example || null,
            ipa: w.ipa || null,
            pos: w.pos || null,
            audio_url: w.audio_url || null,
            article: w.article || null,
            plural: w.plural || null,
            tagIds: [...new Set(w.tagNames.map((n) => tagIdByName.get(n)!))],
          })),
          created,
        )
        done += batch.length
        args.onProgress?.(done, withTags.length)
      }
      return { added: withTags.length, skipped: args.words.length - withTags.length }
    },
  })
}

async function readProgress(): Promise<Progress[]> {
  await ready()
  // A schedule's id is its word's id: only the study language's words are practised.
  const words = liveWordIds()
  return all('progress')
    .filter((p) => words.has(p.id))
    .map(toProgress)
}

export function useProgress() {
  return useQuery({ queryKey: ['progress'], queryFn: readProgress })
}

export interface ReviewInput {
  wordId: string
  mode: PracticeMode
  correct: boolean
  errorCount: number
  /** Omitted for the early exercises of a complex: those are only logged, the schedule changes once, at the end. */
  next?: { ease_factor: number; interval_days: number; repetitions: number; due_at: Date }
  /** Recall schedule (translation -> word), set when the word was practised in a recall exercise. */
  recall?: { ease_factor: number; interval_days: number; repetitions: number; due_at: Date }
  /** The wrong option picked, for finding words that get confused. */
  given?: string
  /** false: only the schedule changes, nothing is logged (a skipped exercise was not an answer). */
  log?: boolean
}

/** Writes one answer: updates the word's schedule (unless `next` and `recall` are omitted) and appends a review row. */
function saveReview(r: ReviewInput) {
  const at = Date.now()
  const iso = new Date(at).toISOString()
  if (r.next || r.recall)
    patch('progress', [
      {
        id: r.wordId,
        ...(r.next && {
          ease_factor: r.next.ease_factor,
          interval_days: r.next.interval_days,
          repetitions: r.next.repetitions,
          due_at: r.next.due_at.toISOString(),
        }),
        ...(r.recall && {
          recall_ease_factor: r.recall.ease_factor,
          recall_interval_days: r.recall.interval_days,
          recall_repetitions: r.recall.repetitions,
          recall_due_at: r.recall.due_at.toISOString(),
          recall_last_reviewed: iso,
        }),
        // last_reviewed marks the word as started, whichever direction was practised.
        last_reviewed: iso,
        error_count: r.errorCount,
      },
    ])
  if (r.log === false) return
  put('reviews', [{ id: newId(), wordId: r.wordId, mode: r.mode, correct: r.correct, at, ...(r.given && { given: r.given }) }])
}

/** Saves answers of vocabulary practice on the device. */
export function useReviewWord() {
  return { mutate: saveReview }
}

export const TAG_COLORS = ['#7c9bff', '#5eead4', '#6ee7b7', '#fbbf24', '#fb7185', '#c4b5fd', '#f9a8d4', '#94a3b8']

/** Create / rename / recolour / delete / merge tags. */
export function useTagActions() {
  const create = useMutation({
    mutationFn: async (typed: string) => {
      // A built-in tag typed under its shown name («travel») is stored by its own name (lib/tagTaxonomy.ts).
      const name = canonicalTag(typed)
      if (all('tags').some((tag) => tag.name === name)) throw new Error(t('queries.tagExists'))
      put('tags', [{ id: newId(), name, color: builtInColor(name) ?? null }])
    },
  })
  const rename = useMutation({
    mutationFn: async ({ id, name: typed }: { id: string; name: string }) => {
      const name = canonicalTag(typed)
      if (all('tags').some((tag) => tag.name === name && tag.id !== id)) throw new Error(t('queries.tagExists'))
      patch('tags', [{ id, name }])
    },
  })
  const recolor = useMutation({
    mutationFn: async ({ id, color }: { id: string; color: string | null }) => patch('tags', [{ id, color }]),
  })
  const drop = useMutation({
    // The words keep their other tags; a deleted tag id is left out when words are read.
    mutationFn: async (ids: string[]) => remove('tags', ids),
  })
  /** Moves every word of `from` to `into` (skipping words that already have it), then deletes `from`. */
  const merge = useMutation({
    mutationFn: async ({ from, into }: { from: string; into: string }) => {
      const moved = all('words').filter((w) => w.tagIds.includes(from))
      patch(
        'words',
        moved.map((w) => ({ id: w.id, tagIds: [...new Set(w.tagIds.map((t) => (t === from ? into : t)))] })),
      )
      remove('tags', [from])
    },
  })

  return { create, rename, recolor, remove: drop, merge }
}

/** Fields to write into a word (only the empty ones are filled by callers). */
export type WordFill = { id: string } & Partial<Pick<Word, 'definition' | 'example' | 'audio_url' | 'ipa' | 'pos' | 'article' | 'plural'>>

/** Updates the given fields of several words. */
export async function updateWords(fills: WordFill[]) {
  await ready()
  patch('words', fills as (Partial<WordRec> & { id: string })[])
}

export function useFillDetails() {
  return useMutation({
    mutationFn: async ({ fills, onProgress }: { fills: WordFill[]; onProgress?: (done: number, total: number) => void }) => {
      await updateWords(fills)
      onProgress?.(fills.length, fills.length)
      return fills.length
    },
  })
}

export interface AutoTagPlan {
  /** Tags to add to each word (existing links are kept). */
  links: { wordId: string; tagNames: string[] }[]
  /** Tags to delete afterwards (their links go with them). */
  removeTagIds: string[]
}

/** Applies suggested tags to many words at once: creates missing tags, adds links, optionally removes old tags. */
export function useAutoTag() {
  return useMutation({
    mutationFn: async ({ plan, onProgress }: { plan: AutoTagPlan; onProgress?: (done: number, total: number) => void }) => {
      const names = [...new Set(plan.links.flatMap((l) => l.tagNames))]
      const ids = ensureTags(names)
      const idByName = new Map(names.map((n, i) => [n, ids[i]]))
      let links = 0
      const changes: { id: string; tagIds: string[] }[] = []
      for (const l of plan.links) {
        const word = get('words', l.wordId)
        if (!word) continue
        // A word may already carry the tag: it is not added twice.
        const tagIds = [...new Set([...word.tagIds, ...l.tagNames.map((n) => idByName.get(n)!)])]
        links += l.tagNames.length
        changes.push({ id: word.id, tagIds })
      }
      patch('words', changes)
      onProgress?.(links, links)
      if (plan.removeTagIds.length > 0) remove('tags', plan.removeTagIds)
      return { tagged: plan.links.length, links, removed: plan.removeTagIds.length }
    },
  })
}
