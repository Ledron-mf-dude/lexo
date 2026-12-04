import { readDevice, useDevice, writeDevice } from './deviceData'
import { langContent } from './langContent'
import type { ReadingLevel, TextContent, TextMeta } from './content/reading'
import { loadPlacement, studyLevelAfter } from './learningPath'

export { glossLabel, READING_LEVELS, type GlossEntry, type ReadingLevel, type ReadingQuestion, type TextContent, type TextMeta } from './content/reading'

// Graded texts are Markdown files in src/content/<lang>/reading, prepared by the content plugin (vite/lexoContent.ts):
// the list comes with the language's content (lib/langContent.ts), a text loads when it is opened.
const { contents, texts: indexTexts } = langContent().reading
export const texts = indexTexts as TextMeta[]
export const textBySlug = new Map(texts.map((t) => [t.slug, t]))

const cache = new Map<string, Promise<TextContent>>()

export function loadText(slug: string): Promise<TextContent> {
  let p = cache.get(slug)
  if (!p) {
    p = contents[slug] ? (contents[slug]() as Promise<TextContent>) : Promise.resolve({ paragraphs: [], glossary: [], grammar: [], questions: [] })
    p.catch(() => cache.delete(slug))
    cache.set(slug, p)
  }
  return p
}

/** Texts that practise a grammar topic, for the «У текстах» links on an article. */
export const textsForGrammar = (slug: string) => texts.filter((t) => t.grammar.includes(slug))

/** The reading level that matches the grammar route: the study level, with B1+ counted as B1; null before the test. */
export function studyReadingLevel(): ReadingLevel | null {
  const placement = loadPlacement()
  if (!placement) return null
  const level = studyLevelAfter(placement.passed)
  return (level === 'B1+' ? 'B1' : level) as ReadingLevel
}

// ---- What has been read (per language, like the placement result) --------------------------------------------

export interface ReadResult {
  /** Right answers to the comprehension questions, out of `total`. */
  score: number
  total: number
  at: string
}

const EMPTY: Record<string, ReadResult> = {}

// Kept per language with the other device data (lib/deviceData.ts), so the results sync between devices.
export function saveReadResult(slug: string, result: ReadResult) {
  const results = readDevice<Record<string, ReadResult>>('reading') ?? EMPTY
  // A better earlier score is kept: re-reading for practice should not lower it.
  const prev = results[slug]
  writeDevice('reading', { ...results, [slug]: prev && prev.score > result.score ? { ...prev, at: result.at } : result })
}

export function useReadResults(): Record<string, ReadResult> {
  return useDevice<Record<string, ReadResult>>('reading') ?? EMPTY
}
