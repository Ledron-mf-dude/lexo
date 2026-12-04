import { packs } from 'virtual:lexo/packs'
import { studyLang } from './lang'

/**
 * The content of the study language (articles, question ids, reading texts, placement list, course order, contrast
 * pairs), loaded once per page: `main.tsx` starts the load, and `lazyPage` waits for it before a page chunk runs.
 * So lib/grammar.ts, lib/exercises.ts and lib/reading.ts read it at module level and keep their ready-made indexes.
 * A language without content in this build gets an empty pack.
 */

type Packs = typeof packs
export type LangContent = Awaited<ReturnType<Packs[string]>>

const EMPTY: LangContent = {
  grammar: { articles: [], contents: {}, loadSearch: async () => [] },
  exercises: { ids: {}, fixes: {}, banks: {} },
  reading: { texts: [], contents: {} },
  placement: {},
  route: {},
  pairs: [],
}

let content: LangContent | null = null
let loading: Promise<LangContent> | null = null

/** Loads the content of the study language; a failed load (offline before the chunk was cached) is tried again next call. */
export function loadLangContent(): Promise<LangContent> {
  loading ??= (packs[studyLang] ? packs[studyLang]() : Promise.resolve(EMPTY)).then(
    (c) => (content = c),
    (e: unknown) => {
      loading = null
      throw e
    },
  )
  return loading
}

/** The loaded content; modules that read it are only imported by pages, which wait for `loadLangContent`. */
export function langContent(): LangContent {
  if (!content) throw new Error('Lexo: language content used before it was loaded (import the page through lazyPage).')
  return content
}
