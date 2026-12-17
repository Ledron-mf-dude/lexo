// Translation layers of the explanations (docs/TRANSLATOR-BRIEF.md, plan stage 9). Pure functions with no browser or
// Vite APIs: the content plugin (vite/lexoContent.ts) and scripts/check-content.ts run them in Node.
//
// The Ukrainian base of a study language (`src/content/<study>/grammar`, `exercises`, `reading`) stays the source of
// slugs, levels, question ids, answers, the route, the placement list and the pairs. A layer for the reader's language
// `<native>` lives in `src/content/<study>/i18n/<native>/`:
//
//   grammar/<slug>.md      the whole article in that language; front matter title, category, aliases, tags (levels,
//                          wordTags and the slug come from the base); the three role sections under the headings of
//                          SECTION_TITLES; the same `- ✗ *wrong* → ✓ *right*` sentences as the base, notes translated
//   exercises/<slug>.json  { "<question id>": { "why": "…", "hint"?: "…", "q"?: "…", "options"?: […] } }: only the
//                          parts in the reader's language; `q` and `options` only where the base has Ukrainian in them
//   reading/<slug>.md      front matter topic and summary; `## Words` (the base's glossary lines, translation
//                          replaced), `## Grammar` (the base's lines, note replaced), `## Questions` (`? question` as in
//                          the base, `= explanation`)
//   names.json             { "categories": { "<base category>": "<translated>" } }: categories of articles not yet
//                          translated, so the list of topics is in one language
//
// A reader gets, per item, their own language, else English, else the Ukrainian base (`chainFor`).

import type { Question } from './questions.ts'
import { mistakePairs } from './questions.ts'
import type { GlossEntry, GrammarNote, ReadingQuestion, TextContent, TextMeta } from './reading.ts'
import type { Quotes } from './articles.ts'

/** What a section of an article is for: the summary block, the weights of «Правило», the generator of fix questions. */
export type SectionRole = 'choose' | 'traps' | 'mistakes'

/**
 * The headings of the role sections in each reader's language. `same` is the traps section for a reader whose own
 * language is the study language (an English reader of the English course): there is no translation to trip over, so
 * the section lists what is easy to confuse inside the language itself.
 */
export const SECTION_TITLES: Record<string, Record<SectionRole, string> & { same: string }> = {
  // No Ukrainian course: the base headings stay as they always were.
  uk: { choose: 'Як вибрати', traps: 'Пастки перекладу', mistakes: 'Типові помилки', same: 'Пастки перекладу' },
  en: { choose: 'How to choose', traps: 'Translation traps', mistakes: 'Common mistakes', same: 'Easily confused' },
  de: { choose: 'Wie wähle ich?', traps: 'Übersetzungsfallen', mistakes: 'Typische Fehler', same: 'Leicht verwechselt' },
  es: { choose: 'Cómo elegir', traps: 'Trampas de traducción', mistakes: 'Errores frecuentes', same: 'Fácil de confundir' },
}

/** The three role headings an article for this reader must have, in order. */
export function roleTitles(native: string, study: string): Record<SectionRole, string> {
  const t = SECTION_TITLES[native] ?? SECTION_TITLES.en
  return { choose: t.choose, traps: native === study ? t.same : t.traps, mistakes: t.mistakes }
}

const ROLE_BY_TITLE = new Map<string, SectionRole>()
for (const t of Object.values(SECTION_TITLES))
  for (const [role, title] of Object.entries(t)) ROLE_BY_TITLE.set(title.toLowerCase(), role === 'same' ? 'traps' : (role as SectionRole))

/**
 * The role of a section by its heading, in any language; null for a section of the topic itself. With `prefix`, a
 * heading that only starts with a role title («Типові помилки з артиклями») counts too.
 */
export function sectionRole(title: string, prefix = false): SectionRole | null {
  const plain = title.replace(/[*`]/g, '').trim().toLowerCase()
  const exact = ROLE_BY_TITLE.get(plain)
  if (exact || !prefix) return exact ?? null
  for (const [t, role] of ROLE_BY_TITLE) if (plain.startsWith(t)) return role
  return null
}

/** Quotes a «Title» reference may be written in, per language of the text. */
export const REF_QUOTES: Record<string, Quotes> = {
  uk: [['«', '»']],
  en: [['“', '”'], ['«', '»']],
  de: [['„', '“'], ['«', '»']],
  es: [['«', '»'], ['“', '”']],
}

/** Locale of each reader's language, for the order of categories and titles. */
export const EXPLAIN_LOCALES: Record<string, string> = { uk: 'uk', en: 'en', de: 'de', es: 'es' }

/**
 * The layers a reader of `native` reads, in order of preference, from the layers that exist: their own, then English.
 * Ukrainian is the base and has no layer; an empty chain means the base.
 */
export function chainFor(native: string, layers: string[]): string[] {
  if (native === 'uk') return []
  return [native, 'en'].filter((l, i, all) => layers.includes(l) && all.indexOf(l) === i)
}

/** Cyrillic letters: what must not be left in a layer of another language. */
export const CYRILLIC = /\p{Script=Cyrillic}/u

// ---- exercises -------------------------------------------------------------------------------------------------

export interface QuestionOverlay {
  why: string
  hint?: string
  q?: string
  options?: string[]
}

export type BankOverlay = Record<string, QuestionOverlay>

/** The overlay file as data; anything that is not an object of objects is reported and left out. */
export function parseBankOverlay(text: string, warn: (msg: string) => void): BankOverlay {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch (e) {
    warn(`not JSON: ${(e as Error).message}`)
    return {}
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    warn('an overlay is an object { "<question id>": { "why": … } }')
    return {}
  }
  const out: BankOverlay = {}
  for (const [id, v] of Object.entries(data as Record<string, unknown>)) {
    const o = v as Partial<QuestionOverlay> | null
    if (!o || typeof o !== 'object' || typeof o.why !== 'string' || (o.hint !== undefined && typeof o.hint !== 'string') || (o.q !== undefined && typeof o.q !== 'string') || (o.options !== undefined && !(Array.isArray(o.options) && o.options.every((x) => typeof x === 'string')))) {
      warn(`${id}: skipped (needs "why", optional "hint", "q", "options")`)
      continue
    }
    out[id] = o as QuestionOverlay
  }
  return out
}

/**
 * The questions of a bank with the reader's parts from the layers (first layer that has the question wins), and the
 * fix-question explanations from the layer articles' mistake lines. Ids, answers and the order never change.
 * `changed` says whether anything came from a layer, so an untouched bank can share the base's module.
 */
export function overlayBank(
  questions: Question[],
  layers: { lang: string; overlay?: BankOverlay; fixNotes?: Map<string, string> }[],
): { questions: Question[]; changed: boolean } {
  let changed = false
  const out = questions.map((q): Question => {
    for (const { lang, overlay, fixNotes } of layers) {
      if (q.type === 'fix') {
        const why = fixNotes?.get(q.id)
        if (why === undefined) continue
        changed = true
        return { ...q, why, lang }
      }
      const o = overlay?.[q.id]
      if (!o) continue
      changed = true
      const next = { ...q, why: o.why, lang } as Question
      if (o.hint !== undefined) next.hint = o.hint
      if (o.q !== undefined && (next.type === 'choice' || next.type === 'fill')) next.q = o.q
      if (o.options !== undefined && next.type === 'choice' && o.options.length === next.options.length) next.options = o.options
      return next
    }
    return q
  })
  return { questions: out, changed }
}

/** The explanations of the fix questions in a layer article: id (from the wrong sentence) → the translated notes. */
export function fixNotesOf(body: string): Map<string, string> {
  return new Map(mistakePairs(body).map((p) => [p.id, p.why]))
}

// ---- reading ---------------------------------------------------------------------------------------------------

export interface ReadingOverlay {
  topic?: string
  summary?: string
  /** Glossary label as the base writes it («der Bahnhof», «move in») → translation. */
  glossary: Map<string, string>
  /** `<slug>|<example>` → note. */
  grammar: Map<string, string>
  /** Question text → explanation. */
  questions: Map<string, string>
}

const DASH = /\s+[—–]\s+/

/** The label a glossary line is matched by: the left side without the [forms]. */
export const glossKey = (left: string) => left.replace(/\[[^\]]*\]/, '').replace(/\s+/g, ' ').trim()

export const noteKey = (slug: string, example: string) => `${slug.trim()}|${example.replace(/\s+/g, ' ').trim()}`

/** A reading overlay file (format at the top of this module); lines it cannot read are reported through `warn`. */
export function parseReadingOverlay(raw: string, warn: (msg: string) => void): ReadingOverlay {
  const text = raw.replace(/^﻿/, '').replace(/\r\n/g, '\n')
  const fm = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)
  const meta: Record<string, string> = {}
  for (const line of (fm?.[1] ?? '').split('\n')) {
    const i = line.indexOf(':')
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
  const out: ReadingOverlay = { topic: meta.topic, summary: meta.summary, glossary: new Map(), grammar: new Map(), questions: new Map() }
  let section = ''
  let question: string | null = null
  for (const l of (fm ? fm[2] : text).split('\n').map((s) => s.trim())) {
    if (!l) continue
    if (l.startsWith('## ')) {
      section = l.slice(3).trim().toLowerCase()
      question = null
      continue
    }
    if (section === 'words') {
      const [left, ...right] = l.replace(/^- /, '').split(DASH)
      if (!l.startsWith('- ') || right.length === 0) warn(`words: line skipped: ${l}`)
      else out.glossary.set(glossKey(left), right.join(' — ').trim())
    } else if (section === 'grammar') {
      const parts = l.replace(/^- /, '').split(DASH)
      if (!l.startsWith('- ') || parts.length < 3) warn(`grammar: line skipped: ${l}`)
      else out.grammar.set(noteKey(parts[0], parts[1]), parts.slice(2).join(' — ').trim())
    } else if (section === 'questions') {
      if (l.startsWith('?')) question = l.slice(1).trim()
      else if (l.startsWith('=') && question !== null) out.questions.set(question, [out.questions.get(question), l.slice(1).trim()].filter(Boolean).join(' '))
      else warn(`questions: line skipped (only «? question» and «= explanation»): ${l}`)
    } else warn(`line outside «## Words», «## Grammar», «## Questions»: ${l}`)
  }
  return out
}

/** What of a text a layer does not cover (for the checker); empty when everything is translated. */
export function readingGaps(content: TextContent, o: ReadingOverlay): string[] {
  const gaps: string[] = []
  if (!o.topic) gaps.push('front matter: no topic')
  if (!o.summary) gaps.push('front matter: no summary')
  const label = (g: GlossEntry) => (g.article ? `${g.article} ${g.term}` : g.term)
  for (const g of content.glossary) if (!o.glossary.has(label(g))) gaps.push(`words: no line for «${label(g)}»`)
  for (const g of content.grammar) if (!o.grammar.has(noteKey(g.slug, g.example))) gaps.push(`grammar: no line for ${g.slug} — ${g.example}`)
  for (const q of content.questions) if (!o.questions.has(q.q)) gaps.push(`questions: no explanation for «${q.q}»`)
  const glossLabels = new Set(content.glossary.map(label))
  for (const k of o.glossary.keys()) if (!glossLabels.has(k)) gaps.push(`words: «${k}» is not in the base glossary`)
  const notes = new Set(content.grammar.map((g) => noteKey(g.slug, g.example)))
  for (const k of o.grammar.keys()) if (!notes.has(k)) gaps.push(`grammar: «${k.replace('|', ' — ')}» is not a line of the base`)
  const qs = new Set(content.questions.map((q) => q.q))
  for (const k of o.questions.keys()) if (!qs.has(k)) gaps.push(`questions: «${k}» is not a question of the base`)
  return gaps
}

/** A text with the reader's parts of the first layer that has them; the text and its questions stay as they are. */
export function overlayText(meta: TextMeta, content: TextContent, layers: { lang: string; overlay: ReadingOverlay }[]): { meta: TextMeta; content: TextContent; changed: boolean } {
  if (layers.length === 0) return { meta, content, changed: false }
  const [{ lang }] = layers
  const pick = <T>(get: (o: ReadingOverlay) => T | undefined): T | undefined => {
    for (const { overlay } of layers) {
      const v = get(overlay)
      if (v !== undefined) return v
    }
    return undefined
  }
  const label = (g: GlossEntry) => (g.article ? `${g.article} ${g.term}` : g.term)
  const glossary = content.glossary.map((g): GlossEntry => ({ ...g, uk: pick((o) => o.glossary.get(label(g))) ?? g.uk }))
  const grammar = content.grammar.map((g): GrammarNote => ({ ...g, note: pick((o) => o.grammar.get(noteKey(g.slug, g.example))) ?? g.note }))
  const questions = content.questions.map((q): ReadingQuestion => ({ ...q, why: pick((o) => o.questions.get(q.q)) ?? q.why }))
  return {
    meta: { ...meta, topic: pick((o) => o.topic) ?? meta.topic, summary: pick((o) => o.summary) ?? meta.summary, explain: lang },
    content: { ...content, glossary, grammar, questions },
    changed: true,
  }
}
