import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Plugin } from 'vite'
import { draftOf, linkArticles, parseArticles, refName, type ArticleContent, type Draft } from '../src/lib/content/articles.ts'
import { mistakeQuestions, validQuestions, type Question } from '../src/lib/content/questions.ts'
import { appearsIn, parseTexts, type TextContent, type TextMeta } from '../src/lib/content/reading.ts'
import { NOUN_ARTICLES } from '../src/lib/content/folds.ts'
import { chainFor, EXPLAIN_LOCALES, fixNotesOf, overlayBank, overlayText, parseBankOverlay, parseReadingOverlay, REF_QUOTES } from '../src/lib/content/layer.ts'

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
 *  - `virtual:lexo/<lang>-<native>/…`: the same, explained for a reader of `<native>` from the translation layers in
 *                                `src/content/<lang>/i18n/` (lib/content/layer.ts); `packs` lists them as `explained`.
 *                                Parts no layer changes are imported from the Ukrainian pack's modules.
 *
 * So a page loads the small index of its own language only, and a topic loads only its own text.
 */

const PREFIX = 'virtual:lexo/'
const RESOLVED = '\0' + PREFIX
const LANG_DIR = /^[a-z]{2}$/
/** A pack key: the study language, or `<study>-<native>` for the explanations of a reader of another language. */
const PACK_KEY = /^[a-z]{2}(-[a-z]{2})?$/
/** The category of the short «X or Y» topics in the base (lib/grammar.ts SHORTS). */
const SHORTS_BASE = 'Короткі теми'

interface Content {
  pack: string
  /** Modules of this key only: a layered pack lists the articles, banks and texts a layer changed. */
  articles: Map<string, ArticleContent>
  banks: Map<string, Question[]>
  search: string
  texts: Map<string, TextContent>
  textMetas: TextMeta[]
  ids: Record<string, string[]>
  fixes: Record<string, number>
  /** The placement list, the course order and the pairs, as lines of the pack module. */
  shared: string[]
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

  /** The readers' languages with a translation layer of this study language (`src/content/<lang>/i18n/<native>/`). */
  const layersOf = (lang: string) => {
    const d = join(contentDir, lang, 'i18n')
    return existsSync(d) ? readdirSync(d).filter((n) => LANG_DIR.test(n) && n !== 'uk' && statSync(join(d, n)).isDirectory()).sort() : []
  }

  const contentOf = (key: string, warn: (msg: string) => void): Content => {
    let content = cache.get(key)
    if (!content) {
      const [lang, native] = key.split('-')
      cache.set(key, (content = native ? buildLayered(lang, native, warn) : build(lang, warn)))
    }
    return content
  }

  /**
   * The content of `lang` explained for a reader of `native` (lib/content/layer.ts): per article, bank question and text
   * the first layer of the chain that has it, else the Ukrainian base. What a layer does not change is served by the
   * base's own modules, so a reader downloads each untouched article, bank and text once, whatever their language.
   */
  function buildLayered(lang: string, native: string, warn: (msg: string) => void): Content {
    const base = contentOf(lang, warn)
    const chain = chainFor(native, layersOf(lang))
    const key = `${lang}-${native}`
    const say = (msg: string) => warn(`[${lang}→${native}] ${msg}`)
    const layerDir = (l: string, sub: string) => join(contentDir, lang, 'i18n', l, sub)

    // Articles: the layer's text, title, category, aliases and tags; levels, word tags and terms of the base.
    const baseDrafts = new Map(files(join(contentDir, lang, 'grammar'), '.md').map(([slug, raw]) => [slug, draftOf(slug, raw)]))
    const layerArticles = chain.map((l) => ({ lang: l, files: new Map(files(layerDir(l, 'grammar'), '.md')) }))
    const categories = new Map<string, string>()
    for (const l of [...chain].reverse()) {
      const names = json(join(contentDir, lang, 'i18n', l, 'names.json'), {}) as { categories?: Record<string, string> }
      for (const [from, to] of Object.entries(names.categories ?? {})) categories.set(from, to)
    }
    const drafts: Draft[] = []
    const translated = new Set<string>()
    for (const [slug, b] of baseDrafts) {
      const layer = layerArticles.find((x) => x.files.has(slug))
      if (!layer) {
        drafts.push(b)
        continue
      }
      const d = draftOf(slug, layer.files.get(slug)!)
      if (!categories.has(b.category) && d.category !== 'Інше') categories.set(b.category, d.category)
      translated.add(slug)
      drafts.push({ ...d, category: b.category, levels: b.levels, wordTags: b.wordTags, explain: layer.lang, terms: base.articles.get(slug)?.terms ?? [] })
    }
    for (const x of layerArticles) for (const slug of x.files.keys()) if (!baseDrafts.has(slug)) say(`i18n/${x.lang}/grammar/${slug}.md: no article ${slug} in the base`)
    for (const d of drafts) d.category = categories.get(d.category) ?? d.category
    // Base titles and aliases stay names of their articles, so a reference of an untranslated text still resolves.
    const names = new Map<string, string>()
    for (const b of baseDrafts.values()) for (const n of [b.title, ...b.aliases]) names.set(refName(n), b.slug)
    const { articles, contents, texts: searchTexts } = linkArticles(drafts, { quotes: REF_QUOTES, locale: EXPLAIN_LOCALES[native] ?? 'en', names })
    const articleContents = new Map([...contents].filter(([slug]) => translated.has(slug)))

    // Banks: the reader's `why` and `hint` by question id; fix questions take the notes of the layer article's lines.
    const fixNotes = new Map(chain.map((l) => [l, new Map<string, Map<string, string>>()]))
    for (const x of layerArticles) for (const [slug, raw] of x.files) fixNotes.get(x.lang)!.set(slug, fixNotesOf(draftOf(slug, raw).body))
    const overlays = chain.map((l) => ({
      lang: l,
      banks: new Map(files(layerDir(l, 'exercises'), '.json').map(([slug, text]) => [slug, parseBankOverlay(text, (msg) => say(`i18n/${l}/exercises/${slug}.json: ${msg}`))])),
    }))
    const banks = new Map<string, Question[]>()
    for (const [slug, qs] of base.banks) {
      const layers = chain.map((l, i) => ({ lang: l, overlay: overlays[i].banks.get(slug), fixNotes: fixNotes.get(l)!.get(slug) }))
      const { questions, changed } = overlayBank(qs, layers)
      if (changed) banks.set(slug, questions)
    }

    // Reading: summary, topic, glossary translations, grammar notes and explanations of the questions.
    const readingLayers = chain.map((l) => ({
      lang: l,
      texts: new Map(files(layerDir(l, 'reading'), '.md').map(([slug, raw]) => [slug, parseReadingOverlay(raw, (msg) => say(`i18n/${l}/reading/${slug}.md: ${msg}`))])),
    }))
    const texts = new Map<string, TextContent>()
    const metas = base.textMetas.map((m) => {
      const layers = readingLayers.filter((x) => x.texts.has(m.slug)).map((x) => ({ lang: x.lang, overlay: x.texts.get(m.slug)! }))
      const r = overlayText(m, base.texts.get(m.slug)!, layers)
      if (r.changed) texts.set(m.slug, r.content)
      return r.meta
    })

    const loader = (kind: string, slug: string, own: boolean) => `${JSON.stringify(slug)}: () => import(${JSON.stringify(`${PREFIX}${own ? key : lang}/${kind}/${slug}`)}).then((m) => m.default)`
    const shorts = categories.get(SHORTS_BASE)
    return {
      pack: [
        `export const grammar = {`,
        `articles: ${JSON.stringify(articles)},`,
        `contents: {${[...contents.keys()].map((s) => loader('article', s, translated.has(s))).join(',\n')}},`,
        `loadSearch: () => import(${JSON.stringify(`${PREFIX}${key}/search`)}).then((m) => m.default),`,
        shorts ? `shorts: ${JSON.stringify(shorts)},` : '',
        `}`,
        `export const exercises = {`,
        `ids: ${JSON.stringify(base.ids)},`,
        `fixes: ${JSON.stringify(base.fixes)},`,
        `banks: {${[...base.banks.keys()].map((s) => loader('bank', s, banks.has(s))).join(',\n')}},`,
        `}`,
        `export const reading = {`,
        `texts: ${JSON.stringify(metas)},`,
        `contents: {${metas.map((m) => loader('text', m.slug, texts.has(m.slug))).join(',\n')}},`,
        `}`,
        ...base.shared,
      ].join('\n'),
      articles: articleContents,
      banks,
      search: `export default ${JSON.stringify([...searchTexts])}`,
      texts,
      textMetas: metas,
      ids: base.ids,
      fixes: base.fixes,
      shared: base.shared,
    }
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

    const { metas, contents: texts } = parseTexts(files(join(dir, 'reading'), '.md'), say, { articles: NOUN_ARTICLES[lang], unicode: lang !== 'en' })
    const slugs = new Set(articles.map((a) => a.slug))
    for (const [slug, t] of texts) {
      const full = t.paragraphs.join(' ')
      for (const g of t.grammar) if (!slugs.has(g.slug)) say(`reading/${slug}: no grammar article «${g.slug}»`)
      for (const g of t.glossary) if (!appearsIn(full, g.term, g.forms, lang !== 'en')) say(`reading/${slug}: glossary term not in the text: ${g.term}`)
    }

    const loader = (kind: string, slug: string) => `${JSON.stringify(slug)}: () => import(${JSON.stringify(`${PREFIX}${lang}/${kind}/${slug}`)}).then((m) => m.default)`
    const ids = Object.fromEntries([...banks].map(([slug, qs]) => [slug, qs.map((q) => q.id)]))
    const types = Object.fromEntries([...banks].map(([slug, qs]) => [slug, qs.filter((q) => q.type === 'fix').length]))
    const shared = [
      `export const placement = ${JSON.stringify(json(join(dir, 'placement.json'), {}))}`,
      `export const route = ${JSON.stringify(json(join(dir, 'route.json'), {}))}`,
      `export const pairs = ${JSON.stringify(json(join(dir, 'pairs.json'), []))}`,
    ]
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
        ...shared,
      ].join('\n'),
      articles: contents,
      banks,
      search: `export default ${JSON.stringify([...searchTexts])}`,
      texts,
      textMetas: metas,
      ids,
      fixes: types,
      shared,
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
        // The packs explained in other readers' languages: one per reader language with a layer of its own (English
        // readers, and readers whose language has no layer, take the English one at run time: lib/langContent.ts).
        const explained = langs
          .map((l) => [l, layersOf(l)] as const)
          .filter(([, natives]) => natives.length > 0)
          .map(([l, natives]) => `${l}: {${natives.map((n) => `${n}: () => import(${JSON.stringify(`${PREFIX}${l}-${n}/pack`)})`).join(', ')}}`)
        return [
          `export const contentLangs = ${JSON.stringify(langs)}`,
          `export const contentSections = ${JSON.stringify(sections)}`,
          `export const packs = {${langs.map((l) => `${l}: () => import(${JSON.stringify(`${PREFIX}${l}/pack`)})`).join(',\n')}}`,
          `export const explained = {${explained.join(',\n')}}`,
        ].join('\n')
      }
      const [key, kind, ...rest] = path.split('/')
      if (!PACK_KEY.test(key)) return
      const content = contentOf(key, (msg) => this.warn(msg))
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
      const m = f.match(/\/src\/content\/([a-z]{2})\/(grammar\/|exercises\/|reading\/|i18n\/|placement\.json|route\.json|pairs\.json)/)
      if (!m) return
      // The language and every pack explained from it.
      for (const key of [...cache.keys()]) if (key === m[1] || key.startsWith(`${m[1]}-`)) cache.delete(key)
      for (const mod of server.moduleGraph.idToModuleMap.values()) if (mod.id?.startsWith(RESOLVED)) server.moduleGraph.invalidateModule(mod)
      server.ws.send({ type: 'full-reload' })
      return []
    },
  }
}
