// Parsing of grammar articles. Pure functions with no browser or Vite APIs: the content plugin
// (vite/lexoContent.ts) runs them at build time, so the app ships ready metadata and loads bodies lazily.

export const LEVELS = ['A1', 'A2', 'B1', 'B1+', 'B2', 'C1', 'C2'] as const
export type Level = (typeof LEVELS)[number]

/** Article metadata, always in the bundle. The body is loaded on demand (`loadArticleBody` in lib/grammar.ts). */
export interface Article {
  slug: string
  title: string
  category: string
  tags: string[]
  /** CEFR levels the topic is taught at (a topic often spans several). Empty for «Короткі теми», which belong to no level. */
  levels: Level[]
  /** Other names the topic can be referred to by, used to resolve «Title» references. */
  aliases: string[]
  /** Slugs of the articles this one links to. */
  links: string[]
  /** Linked in either direction, for the "related" list. */
  related: string[]
  /** Vocabulary tags that belong to the topic (front matter `wordTags`). */
  wordTags: string[]
  /** The language the article is shown in when a translation layer gave it (lib/content/layer.ts); absent: Ukrainian. */
  explain?: string
}

/** The part of an article that loads with it. */
export interface ArticleContent {
  /** Markdown without the front matter; «Title» references to other articles are turned into links. */
  body: string
  /** Expressions the article teaches (bold / code / table cells), used to find matching words in the user's vocabulary. */
  terms: string[]
}

export interface ParsedArticles {
  articles: Article[]
  contents: Map<string, ArticleContent>
  /** Plain text for full-text search and snippets. */
  texts: Map<string, string>
}

function parseFrontMatter(raw: string): { meta: Record<string, string>; body: string } {
  const match = raw.replace(/^﻿/, '').match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!match) return { meta: {}, body: raw }
  const meta: Record<string, string> = {}
  for (const line of match[1].split(/\r?\n/)) {
    const i = line.indexOf(':')
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
  return { meta, body: match[2].trim() }
}

const parseList = (value = '') =>
  value
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

/** Strips Markdown syntax so search and snippets see readable text. */
function toPlainText(md: string): string {
  return md
    .replace(/&nbsp;/g, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+>]\s+/gm, '')
    .replace(/^\s*\|?[\s:|-]{3,}\|?\s*$/gm, ' ')
    .replace(/[*_|~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// ---- Cross-references: «Title» -> link ------------------------------------------------------

const normalizeRef = (s: string) =>
  s
    .toLowerCase()
    .replace(/[«»"“”]/g, '')
    .replace(/[’‘`]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/…+$/, '')
    .trim()

/** Shorter names a title can be referred to by: without brackets, before ":" / " — ", and the bracketed part. */
function titleVariants(title: string): string[] {
  const inBrackets = title.match(/\(([^)]+)\)/)?.[1]
  return [title, title.replace(/\s*\([^)]*\)/g, ''), title.split(':')[0], title.split(' — ')[0], inBrackets ?? '']
    .map(normalizeRef)
    .filter(Boolean)
}

/** Lower-case, unified apostrophes, no punctuation: the form in which vocabulary terms are compared with article terms. */
export const normalizeTerm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[.,;:!?()"“”]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Bold spans, code spans and table cells (split on , / ;) of an article body. */
function extractTerms(body: string): string[] {
  const found = new Set<string>()
  for (const m of body.matchAll(/\*\*([^*\n]+)\*\*/g)) found.add(normalizeTerm(m[1]))
  for (const m of body.matchAll(/`([^`\n]+)`/g)) found.add(normalizeTerm(m[1]))
  for (const row of body.matchAll(/^\|[^\n]*\|$/gm))
    for (const cell of row[0].split('|')) for (const part of cell.replace(/\*\*/g, '').split(/[,/;]/)) found.add(normalizeTerm(part))
  return [...found].filter((t) => t.length >= 3)
}

/** One article as written, before its references are linked. */
export interface Draft {
  slug: string
  title: string
  category: string
  tags: string[]
  levels: Level[]
  aliases: string[]
  wordTags: string[]
  body: string
  /** Set for an article of a translation layer (lib/content/layer.ts): the language its text is in. */
  explain?: string
  /** Terms to keep instead of the ones of `body` (a translated article keeps the study-language terms of the base). */
  terms?: string[]
}

/** The front matter and body of one article file. */
export function draftOf(slug: string, raw: string): Draft {
  const { meta, body } = parseFrontMatter(raw)
  const levels = parseList(meta['levels']).filter((l): l is Level => (LEVELS as readonly string[]).includes(l))
  return {
    slug,
    title: meta['title'] || slug,
    category: meta['category'] || 'Інше',
    tags: parseList(meta['tags']),
    levels,
    aliases: parseList(meta['aliases']),
    wordTags: parseList(meta['wordTags']),
    body,
  }
}

/** Quote pairs a body may write a «Title» reference in; the Ukrainian base uses «» only. */
export type Quotes = [open: string, close: string][]

export interface LinkOptions {
  /** Quotes of references per article language (`Draft.explain`, `uk` when absent). Default: «» for every article. */
  quotes?: Record<string, Quotes>
  /** Locale of the category and title order. */
  locale?: string
  /** More names an article can be referred to by (normalized as `refName`), below titles, aliases and derived names. */
  names?: Map<string, string>
}

export const refName = (s: string) => normalizeRef(s)

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Parses all articles (`slug` -> raw Markdown with front matter) and links their «Title» references. */
export function parseArticles(files: [slug: string, raw: string][]): ParsedArticles {
  return linkArticles(files.map(([slug, raw]) => draftOf(slug, raw)))
}

/** Links the «Title» references of the drafts and splits them into metadata, contents and search texts. */
export function linkArticles(drafts: Draft[], { quotes = {}, locale = 'uk', names }: LinkOptions = {}): ParsedArticles {
  // Exact titles and explicit aliases always win; shorter derived names are used only when unambiguous.
  const refTargets = new Map<string, string>(names ?? [])
  const derived = new Map<string, Set<string>>()
  for (const d of drafts) for (const v of titleVariants(d.title)) (derived.get(v) ?? derived.set(v, new Set()).get(v)!).add(d.slug)
  for (const [name, slugs] of derived) if (slugs.size === 1) refTargets.set(name, [...slugs][0])
  for (const d of drafts) {
    refTargets.set(normalizeRef(d.title), d.slug)
    for (const a of d.aliases) refTargets.set(normalizeRef(a), d.slug)
  }

  const resolveRef = (ref: string, self: string): string | null => {
    if (ref.length > 120 || /[*_]/.test(ref)) return null
    const slug = refTargets.get(normalizeRef(ref))
    return slug && slug !== self ? slug : null
  }

  const patterns = new Map<string, RegExp>()
  const patternOf = (lang: string): RegExp => {
    let re = patterns.get(lang)
    if (!re) {
      const pairs = quotes[lang] ?? [['«', '»']]
      re = new RegExp(pairs.map(([o, c]) => `${escapeRe(o)}([^${escapeRe(c)}\\n]+)${escapeRe(c)}`).join('|'), 'g')
      patterns.set(lang, re)
    }
    return re
  }

  const linked = drafts.map((d) => {
    const links = new Set<string>()
    const re = patternOf(d.explain ?? 'uk')
    // Leave code blocks untouched.
    const body = d.body
      .split(/(```[\s\S]*?```)/)
      .map((part, i) =>
        i % 2 === 1
          ? part
          : part.replace(re, (whole, ...groups: unknown[]) => {
              const ref = groups.find((g) => typeof g === 'string') as string
              // Already the text of a Markdown link (`[“Title”](/grammar/…)`, written so in a translation).
              const at = groups.find((g) => typeof g === 'number') as number
              if (part[at - 1] === '[' && part[at + whole.length] === ']') return whole
              const slug = resolveRef(ref, d.slug)
              if (!slug) return whole
              links.add(slug)
              return `[${whole}](/grammar/${slug})`
            }),
      )
      .join('')
    // A translated article may also link with Markdown directly: `[text](/grammar/<slug>)`.
    if (d.explain) for (const m of d.body.matchAll(/\]\(\/grammar\/([a-z0-9-]+)\)/g)) if (m[1] !== d.slug) links.add(m[1])
    return { d, body, links: [...links] }
  })
  const incoming = new Map<string, Set<string>>()
  for (const { d, links } of linked) for (const to of links) (incoming.get(to) ?? incoming.set(to, new Set()).get(to)!).add(d.slug)

  const categoryOrder = (a: Article, b: Article) => a.category.localeCompare(b.category, locale) || a.title.localeCompare(b.title, locale)
  const contents = new Map<string, ArticleContent>()
  const texts = new Map<string, string>()
  const articles: Article[] = linked
    .map(({ d, body, links }) => {
      contents.set(d.slug, { body, terms: d.terms ?? extractTerms(d.body) })
      texts.set(d.slug, toPlainText(body))
      const { body: _raw, terms: _terms, ...meta } = d
      void _raw
      void _terms
      return { ...meta, links, related: [...new Set([...links, ...(incoming.get(d.slug) ?? [])])] }
    })
    .sort(categoryOrder)
  return { articles, contents, texts }
}
