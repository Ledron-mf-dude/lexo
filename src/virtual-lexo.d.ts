// Virtual modules of the content plugin (vite/lexoContent.ts). The data is typed where it is used
// (lib/langContent.ts, lib/grammar.ts, lib/exercises.ts, lib/reading.ts): an ambient declaration cannot import the
// types by a relative path.

declare module 'virtual:lexo/packs' {
  /** Languages with a content folder (`src/content/<lang>/`), sorted. */
  export const contentLangs: string[]
  /** Articles and reading texts per language: a language may have vocabulary before it has either. */
  export const contentSections: Record<string, { grammar: number; reading: number }>
  /** The content pack of each of those languages (`virtual:lexo/<lang>/pack`), explained in Ukrainian. */
  export const packs: Record<string, () => Promise<Pack>>
  /**
   * The same packs explained for readers of other languages (`virtual:lexo/<lang>-<native>/pack`), per study language
   * and reader language with a translation layer (`src/content/<lang>/i18n/<native>/`).
   */
  export const explained: Record<string, Record<string, () => Promise<Pack>>>

  export interface Pack {
    grammar: {
      articles: unknown[]
      contents: Record<string, () => Promise<{ body: string; terms: string[] }>>
      loadSearch: () => Promise<[slug: string, text: string][]>
      /** The name of the «Короткі теми» category in the reader's language, when a layer gives it. */
      shorts?: string
    }
    exercises: {
      ids: Record<string, string[]>
      fixes: Record<string, number>
      banks: Record<string, () => Promise<unknown[]>>
    }
    reading: {
      texts: unknown[]
      contents: Record<string, () => Promise<unknown>>
    }
    placement: Record<string, string[]>
    route: Record<string, string[]>
    pairs: [string, string][]
  }
}
