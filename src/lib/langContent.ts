import { explained, packs } from 'virtual:lexo/packs'
import { studyLang } from './lang'
import { nativeLang } from './native'

/**
 * The content of the study language (articles, question ids, reading texts, placement list, course order, contrast
 * pairs), loaded once per page: `main.tsx` starts the load, and `lazyPage` waits for it before a page chunk runs.
 * So lib/grammar.ts, lib/exercises.ts and lib/reading.ts read it at module level and keep their ready-made indexes.
 * A language without content in this build gets an empty pack.
 *
 * The explanations follow the reader's language (lib/native.ts): a Ukrainian reader gets the base pack; another reader
 * the pack of their own language's layer, else the English one, else the base (each item of such a pack falls back
 * the same way on its own: lib/content/layer.ts). Ids and answers are the same in every pack, so progress does not
 * depend on it.
 */
function packLoader(): (() => Promise<LangContent>) | undefined {
  const native = nativeLang()
  const layers = native === 'uk' ? undefined : explained[studyLang]
  return layers?.[native] ?? layers?.en ?? packs[studyLang]
}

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
  const load = packLoader()
  loading ??= (load ? load() : Promise.resolve(EMPTY)).then(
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
