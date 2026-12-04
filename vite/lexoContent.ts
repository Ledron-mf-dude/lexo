import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Plugin } from 'vite'
import { parseArticles, type ArticleContent } from '../src/lib/content/articles.ts'
import { mistakeQuestions, validQuestions, type Question } from '../src/lib/content/questions.ts'
import { parseTexts, type TextContent } from '../src/lib/content/reading.ts'

/**
 * Content of each study language as virtual modules, prepared at build time. A language is a folder
 * `src/content/<lang>/` (two lowercase letters) with `grammar/`, `exercises/`, `reading/`, `placement.json`,
 * `route.json` and `pairs.json`; any of them may be missing while a language is being written.
 *
 *  - `virtual:lexo/packs`        the languages that have content, a loader per language and `contentSections` (how
 *                                many grammar articles and reading texts each has, so a vocabulary-only language
 *                                hides those sections without loading its pack; tiny, in the main bundle);
 *  - `virtual:lexo/<lang>/pack`  one language: article metadata, question ids per topic, reading-text metadata, the
 *                                placement list, the course order and the contrast pairs, with a loader per article,
 *                                bank and text and for full-text search (lib/langContent.ts loads it once per page);
 *  - `virtual:lexo/<lang>/article/<slug>`, `…/bank/<slug>`, `…/text/<slug>`, `…/search`: the lazily loaded parts.
 *
 * So a page loads the small index of its own language only, and a topic loads only its own text.
 */

const PREFIX = 'virtual:lexo/'
const RESOLVED = '\0' + PREFIX
const LANG_DIR = /^[a-z]{2}$/

interface Content {
  pack: string
  articles: Map<string, ArticleContent>
  banks: Map<string, Question[]>
  search: string
  texts: Map<string, TextContent>
}

/** A glossary term or one of its listed forms appears in the text (the first word may carry an ending). */
function appearsIn(text: string, term: string, forms: string[]): boolean {
  return [term, ...forms].some((t) => {
    const words = t.toLowerCase().replace(/\([^)]*\)/g, ' ').split(/\s+/).filter((w) => w && !/^(sth|sb|one's)$/.test(w))
    if (words.length === 0) return false
    const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const re = words.map((w, i) => (i === 0 && w.length > 3 ? `${esc(w.replace(/[ey]$/, ''))}\\w*` : esc(w))).join(String.raw`[\s\w'’-]*?\s`)
    return new RegExp(String.raw`\b` + re, 'i').test(text)
  })
}

export function lexoContent(root = process.cwd()): Plugin {
  const contentDir = resolve(root, 'src/content')
  const cache = new Map<string, Content>()

  const languages = () => readdirSync(contentDir).filter((d) => LANG_DIR.test(d) && statSync(join(contentDir, d)).isDirectory()).sort()

  function files(dir: string, ext: string): [string, string][] {
    if (!existsSync(dir)) return []
    return readdirSync(dir)
      .filter((f) => f.endsWith(ext))
      .map((f): [string, string] => [f.slice(0, -ext.length), readFileSync(join(dir, f), 'utf8')])
  }

  function json(file: string, fallback: unknown): unknown {
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fallback
  }

  function build(lang: string, warn: (msg: string) => void): Content {
    const dir = join(contentDir, lang)
    // English keeps its warnings as they were; other languages name themselves.
    const say = lang === 'en' ? warn : (msg: string) => warn(`[${lang}] ${msg}`)
    const { articles, contents, texts: searchTexts } = parseArticles(files(join(dir, 'grammar'), '.md'))

    const banks = new Map<string, Question[]>()
    for (const [slug, text] of files(join(dir, 'exercises'), '.json')) {
      const data = JSON.parse(text) as { questions?: unknown[] }
      const valid = validQuestions(data, (q) => say(`Invalid exercise skipped in ${slug}: ${JSON.stringify(q).slice(0, 200)}`))
      if (valid.length > 0) banks.set(slug, valid)
    }
    // «Знайди помилку» comes from the «Типові помилки» lines of each article.
    for (const [slug, { body }] of contents) {
      const fixes = mistakeQuestions(body, lang)
      if (fixes.length > 0) banks.set(slug, [...(banks.get(slug) ?? []), ...fixes])
    }

    const { metas, contents: texts } = parseTexts(files(join(dir, 'reading'), '.md'), say)
    const slugs = new Set(articles.map((a) => a.slug))
    for (const [slug, t] of texts) {
      const full = t.paragraphs.join(' ')
      for (const g of t.grammar) if (!slugs.has(g.slug)) say(`reading/${slug}: no grammar article «${g.slug}»`)
      for (const g of t.glossary) if (!appearsIn(full, g.term, g.forms)) say(`reading/${slug}: glossary term not in the text: ${g.term}`)
    }

    const loader = (kind: string, slug: string) => `${JSON.stringify(slug)}: () => import(${JSON.stringify(`${PREFIX}${lang}/${kind}/${slug}`)}).then((m) => m.default)`
    const ids = Object.fromEntries([...banks].map(([slug, qs]) => [slug, qs.map((q) => q.id)]))
    const types = Object.fromEntries([...banks].map(([slug, qs]) => [slug, qs.filter((q) => q.type === 'fix').length]))
    return {
      pack: [
        `export const grammar = {`,
        `articles: ${JSON.stringify(articles)},`,
        `contents: {${[...contents.keys()].map((s) => loader('article', s)).join(',\n')}},`,
        `loadSearch: () => import(${JSON.stringify(`${PREFIX}${lang}/search`)}).then((m) => m.default),`,
        `}`,
        `export const exercises = {`,
        `ids: ${JSON.stringify(ids)},`,
        `fixes: ${JSON.stringify(types)},`,
        `banks: {${[...banks.keys()].map((s) => loader('bank', s)).join(',\n')}},`,
        `}`,
        `export const reading = {`,
        `texts: ${JSON.stringify(metas)},`,
        `contents: {${metas.map((m) => loader('text', m.slug)).join(',\n')}},`,
        `}`,
        `export const placement = ${JSON.stringify(json(join(dir, 'placement.json'), {}))}`,
        `export const route = ${JSON.stringify(json(join(dir, 'route.json'), {}))}`,
        `export const pairs = ${JSON.stringify(json(join(dir, 'pairs.json'), []))}`,
      ].join('\n'),
      articles: contents,
      banks,
      search: `export default ${JSON.stringify([...searchTexts])}`,
      texts,
    }
  }

  return {
    name: 'lexo-content',
    resolveId(id) {
      if (id.startsWith(PREFIX)) return '\0' + id
    },
    load(id) {
      if (!id.startsWith(RESOLVED)) return
      const path = id.slice(RESOLVED.length)
      if (path === 'packs') {
        const langs = languages()
        // How many articles and texts each language has, so a language with vocabulary only can hide those sections
        // without loading its pack.
        const countMd = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md')).length : 0)
        const sections = Object.fromEntries(langs.map((l) => [l, { grammar: countMd(join(contentDir, l, 'grammar')), reading: countMd(join(contentDir, l, 'reading')) }]))
        return [
          `export const contentLangs = ${JSON.stringify(langs)}`,
          `export const contentSections = ${JSON.stringify(sections)}`,
          `export const packs = {${langs.map((l) => `${l}: () => import(${JSON.stringify(`${PREFIX}${l}/pack`)})`).join(',\n')}}`,
        ].join('\n')
      }
      const [lang, kind, ...rest] = path.split('/')
      if (!LANG_DIR.test(lang)) return
      let content = cache.get(lang)
      if (!content) cache.set(lang, (content = build(lang, (msg) => this.warn(msg))))
      const slug = rest.join('/')
      if (kind === 'pack') return content.pack
      if (kind === 'search') return content.search
      if (kind === 'text') return `export default ${JSON.stringify(content.texts.get(slug) ?? { paragraphs: [], glossary: [], grammar: [], questions: [] })}`
      if (kind === 'article') return `export default ${JSON.stringify(content.articles.get(slug) ?? { body: '', terms: [] })}`
      if (kind === 'bank') return `export default ${JSON.stringify(content.banks.get(slug) ?? [])}`
    },
    // Editing the content of a language in dev rebuilds it and reloads the page. The vocabulary dictionaries
    // (wordTopics.json and the like) are ordinary JSON imports and are left to Vite.
    handleHotUpdate({ file, server }) {
      const f = file.replace(/\\/g, '/')
      const m = f.match(/\/src\/content\/([a-z]{2})\/(grammar\/|exercises\/|reading\/|placement\.json|route\.json|pairs\.json)/)
      if (!m) return
      cache.delete(m[1])
      for (const mod of server.moduleGraph.idToModuleMap.values()) if (mod.id?.startsWith(RESOLVED)) server.moduleGraph.invalidateModule(mod)
      server.ws.send({ type: 'full-reload' })
      return []
    },
  }
}
