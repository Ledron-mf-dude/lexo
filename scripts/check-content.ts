// Checks the content of one study language with the parsers the build uses (src/lib/content/*.ts): grammar articles
// and banks, and for the whole language also placement.json, pairs.json and the reading texts.
//
//   node scripts/check-content.ts de                 every topic of src/content/de
//   node scripts/check-content.ts de --batch 2       only the topics of batch 2 of src/content/de/syllabus.json
//   node scripts/check-content.ts de --only a,b      only these slugs
//   node scripts/check-content.ts en --quiet         problems only, no line per clean topic
//   node scripts/check-content.ts de --native en     the English layer of the explanations (scripts/check-layer.ts)
//
// A language with a syllabus.json (a plan of topics, see docs/CONTENT-de.md) is checked against it: titles,
// categories, levels and aliases must match, a planned topic without files is reported as missing, and the
// targets of a writer (22–26 questions, a mix of types) apply. A language without one (English) gets the
// structural checks only. Errors make the exit code 1; warnings («!») do not.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { LEVELS, parseArticles } from '../src/lib/content/articles.ts'
import { mistakeQuestions, validQuestions, type Question } from '../src/lib/content/questions.ts'
import { NOUN_ARTICLES } from '../src/lib/content/folds.ts'
import { appearsIn, parseTexts, type GlossEntry, type ReadingLevel } from '../src/lib/content/reading.ts'
import { baseFormsOf } from '../src/lib/langRules.ts'

const SHORTS = 'Короткі теми'
const REQUIRED = ['Як вибрати', 'Пастки перекладу', 'Типові помилки']
// Targets of a writer (docs/CONTENT-de.md).
const BANK_MIN = 22
const BANK_MAX = 26
const MIX_MIN: Record<string, number> = { choice: 8, fill: 5, order: 3 }
const WORDS_LEVELED: [number, number] = [650, 1600]
const WORDS_SHORT: [number, number] = [300, 700]
const MISTAKES_MIN_LEVELED = 7
const MISTAKES_MIN_SHORT = 4
// lib/learningPath.ts BLOCK_SIZE: the placement test asks this many questions per level, one per topic.
const PLACEMENT_BLOCK = 6
// Length of a reading text of a planned language, by level (docs/CONTENT-de.md).
const READING_WORDS: Partial<Record<ReadingLevel, [number, number]>> = { A1: [90, 160], A2: [140, 230], B1: [220, 320], B2: [300, 420], C1: [380, 520], C2: [480, 650] }

/**
 * Whether the reading page (src/pages/ReadingText.tsx `Sentence`) would underline some word of a glossary entry in a
 * text of a language other than English: a phrase (the term or a form with a space) as consecutive words, the first
 * one with any ending; a single word when its base forms (lib/langRules.ts `baseFormsOf`) give the term, or when it is
 * a listed form.
 */
function underlined(text: string, g: GlossEntry): boolean {
  const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const phrases = [g.term, ...g.forms].filter((f) => f.includes(' '))
  for (const p of phrases) {
    const words = p.toLowerCase().replace(/\([^)]*\)/g, ' ').split(/\s+/).filter(Boolean)
    const re = words.map((w, i) => (i === 0 && w.length > 3 ? `${esc(w.replace(/e$/, ''))}\\p{L}*` : esc(w))).join('\\s+')
    if (new RegExp(`(?<!\\p{L})${re}(?!\\p{L})`, 'iu').test(text)) return true
  }
  if (g.term.includes(' ')) return false
  const term = g.term.toLowerCase()
  const forms = g.forms.map((f) => f.toLowerCase())
  return (text.match(/\p{L}+(?:['’]\p{L}+)*(?:-\p{L}+)*/gu) ?? []).some((token) => {
    const lower = token.toLowerCase()
    return forms.includes(lower) || baseFormsOf(lower, lang!).includes(term)
  })
}

interface Topic {
  slug: string
  title: string
  category: string
  levels: string[]
  aliases: string[]
  tags: string[]
  scope?: string
  batch: number
}

const args = process.argv.slice(2)
const lang = args.find((a) => /^[a-z]{2}$/.test(a))
if (!lang) {
  console.error('Usage: node scripts/check-content.ts <lang> [--batch N] [--only slug,slug] [--quiet]')
  process.exit(2)
}
const flag = (name: string) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const quiet = args.includes('--quiet')
const batchArg = flag('--batch')
const onlyArg = flag('--only')?.split(',').map((s) => s.trim())

// A translation layer of the explanations (src/content/<lang>/i18n/<native>/) is checked against the base by
// scripts/check-layer.ts: `--native <lang> [--strict] [--level A1]` besides the flags above.
const nativeArg = flag('--native')
if (nativeArg) {
  const { checkLayer } = await import('./check-layer.ts')
  process.exit(checkLayer({ study: lang, native: nativeArg, strict: args.includes('--strict'), quiet, only: onlyArg, batch: batchArg, level: flag('--level') }))
}

const dir = resolve(import.meta.dirname, '..', 'src', 'content', lang)
if (!existsSync(dir)) {
  console.error(`No folder ${dir}`)
  process.exit(2)
}

const read = (file: string) => readFileSync(file, 'utf8')
const mdFiles = (sub: string, ext: string): [string, string][] => {
  const d = join(dir, sub)
  return existsSync(d)
    ? readdirSync(d)
        .filter((f) => f.endsWith(ext))
        .map((f): [string, string] => [f.slice(0, -ext.length), read(join(d, f))])
    : []
}

const problems = new Map<string, { errors: string[]; warnings: string[]; info: string[] }>()
const report = (slug: string) => {
  let p = problems.get(slug)
  if (!p) problems.set(slug, (p = { errors: [], warnings: [], info: [] }))
  return p
}
const general = '(language)'

/**
 * Lines that end in a bare LF where the checkout uses CRLF. Content files are CRLF in a Windows working copy (git
 * stores them with LF, `core.autocrlf`), so the English route file of this checkout says which form to expect.
 */
const bareLf = (text: string) => /(^|[^\r])\n/.test(text)
const reference = resolve(import.meta.dirname, '..', 'src', 'content', 'en', 'route.json')
const expectCrlf = existsSync(reference) && readFileSync(reference, 'utf8').includes('\r\n')
const hasLfOnly = (text: string) => expectCrlf && bareLf(text)

// ---- the plan ---------------------------------------------------------------------------------------------------

const syllabusFile = join(dir, 'syllabus.json')
const syllabus: Topic[] | null = existsSync(syllabusFile) ? (JSON.parse(read(syllabusFile)) as { topics: Topic[] }).topics : null
if (syllabus) {
  if (hasLfOnly(read(syllabusFile))) report(general).errors.push('syllabus.json: line endings are not CRLF')
  const seen = new Set<string>()
  const titles = new Set<string>()
  for (const t of syllabus) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t.slug)) report(general).errors.push(`syllabus: bad slug «${t.slug}»`)
    if (seen.has(t.slug)) report(general).errors.push(`syllabus: duplicate slug ${t.slug}`)
    if (titles.has(t.title)) report(general).errors.push(`syllabus: duplicate title «${t.title}»`)
    seen.add(t.slug)
    titles.add(t.title)
    for (const a of t.aliases) if (a.includes(',')) report(general).errors.push(`syllabus: alias with a comma in ${t.slug}: «${a}»`)
    if ((t.category === SHORTS) !== (t.levels.length === 0)) report(general).errors.push(`syllabus: ${t.slug}: «${SHORTS}» and empty levels go together`)
  }
}

const articleFiles = mdFiles('grammar', '.md')
const bankFiles = mdFiles('exercises', '.json')
const articleRaw = new Map(articleFiles)
const bankRaw = new Map(bankFiles)

// Planned topics that are not written yet take part in reference resolution as stubs, so «Title» of a planned article
// counts as a pending link, not as an unresolved one.
const stubs: [string, string][] = (syllabus ?? [])
  .filter((t) => !articleRaw.has(t.slug))
  .map((t) => [t.slug, `---\ntitle: ${t.title}\ncategory: ${t.category}\nlevels: [${t.levels.join(', ')}]\naliases: [${t.aliases.join(', ')}]\n---\n`])
const stubSlugs = new Set(stubs.map(([s]) => s))
const parsed = parseArticles([...articleFiles, ...stubs])
const meta = new Map(parsed.articles.map((a) => [a.slug, a]))

const routeFile = join(dir, 'route.json')
const route: Record<string, string[]> = existsSync(routeFile) ? JSON.parse(read(routeFile)) : {}
const routeSlugs = new Set(Object.values(route).flat())
if (existsSync(routeFile) && hasLfOnly(read(routeFile))) report(general).errors.push('route.json: line endings are not CRLF')
for (const level of Object.keys(route)) if (!(LEVELS as readonly string[]).includes(level)) report(general).errors.push(`route.json: unknown level ${level}`)
for (const slug of routeSlugs) {
  if (syllabus && !syllabus.some((t) => t.slug === slug)) report(general).errors.push(`route.json: ${slug} is not in the syllabus`)
  if (!syllabus && !articleRaw.has(slug)) report(general).errors.push(`route.json: no article ${slug}`)
}

// Which topics to check.
const allSlugs = [...new Set([...(syllabus ?? []).map((t) => t.slug), ...articleRaw.keys(), ...bankRaw.keys()])]
let selected = allSlugs
if (batchArg !== undefined) {
  if (!syllabus) {
    console.error('--batch needs a syllabus.json')
    process.exit(2)
  }
  selected = syllabus.filter((t) => String(t.batch) === batchArg).map((t) => t.slug)
}
if (onlyArg) selected = selected.filter((s) => onlyArg.includes(s))

// ---- one topic --------------------------------------------------------------------------------------------------

// A reference is written right after a cue: «Див. «Title»», «Детальніше — «Title»», «— у «Title»», «у статті «Title»»,
// or as the next one of a list after such a cue («Див. «A», «B» і «C»»). Other «…» are quotes of Ukrainian words.
const CUE = /(?<!\p{L})(див\.?|детальніше|докладніше|ширше|у статті|у статтях|статтю|статті)(?!\p{L})[\s.:—–-]*(?:також\s+|у\s+|в\s+)?$|—\s*[ув]\s$/iu
const PREVIOUS_REF = /(?:\[«[^»\n]*»\]\([^)\n]*\)|«[^»\n]*»)\s*(?:,|і|та|або|чи)\s*$/u

/** «…» spans of a body that are meant as references to an article (see CUE). */
function intendedRefs(body: string): string[] {
  const out: string[] = []
  for (const m of body.matchAll(/«([^»\n]+)»/g)) {
    if (body[m.index - 1] === '[') continue // already a link
    let before = body.slice(Math.max(0, body.lastIndexOf('\n', m.index) + 1), m.index)
    while (PREVIOUS_REF.test(before)) before = before.replace(PREVIOUS_REF, '')
    if (CUE.test(before)) out.push(m[1])
  }
  return out
}

const headings = (body: string) => [...body.matchAll(/^## (.+?)\s*$/gm)].map((m) => m[1])

function checkArticle(slug: string, raw: string, plan: Topic | undefined) {
  const p = report(slug)
  const a = meta.get(slug)!
  const body = raw.replace(/^﻿/, '').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
  const front = raw.match(/^﻿?---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? ''
  if (!front) p.errors.push('no front matter')
  for (const key of ['title', 'category', 'levels', 'tags']) if (!new RegExp(`^${key}:`, 'm').test(front)) p.errors.push(`front matter: no ${key}`)
  if (hasLfOnly(raw)) p.errors.push(`grammar/${slug}.md: line endings are not CRLF`)

  const short = a.category === SHORTS
  if (short && a.levels.length > 0) p.errors.push(`«${SHORTS}» must have levels: []`)
  if (!short && a.levels.length === 0) p.errors.push('levels: none (only «Короткі теми» have no level)')
  const declared = front.match(/^levels:\s*(.*)$/m)?.[1] ?? ''
  const listed = declared.replace(/^\[|\]$/g, '').split(',').map((s) => s.trim()).filter(Boolean)
  if (listed.length !== a.levels.length) p.errors.push(`levels: unknown level in «${declared}»`)

  if (plan) {
    if (a.title !== plan.title) p.errors.push(`title differs from the syllabus: «${a.title}» ≠ «${plan.title}»`)
    if (a.category !== plan.category) p.errors.push(`category differs from the syllabus: «${a.category}» ≠ «${plan.category}»`)
    if (a.levels.join(',') !== plan.levels.join(',')) p.errors.push(`levels differ from the syllabus: [${a.levels}] ≠ [${plan.levels}]`)
    const missing = plan.aliases.filter((x) => !a.aliases.includes(x))
    if (missing.length) p.errors.push(`aliases of the syllabus missing: ${missing.join('; ')}`)
  }

  const hs = headings(body)
  for (const h of REQUIRED) if (!hs.includes(h)) p.errors.push(`no section «## ${h}»`)
  if (hs.length && hs.at(-1) !== 'Типові помилки') p.errors.push('«## Типові помилки» must be the last section')
  const at = (h: string) => hs.indexOf(h)
  if (at('Як вибрати') > at('Пастки перекладу') && at('Пастки перекладу') >= 0) p.warnings.push('«Як вибрати» usually comes before «Пастки перекладу»')
  if (hs.length - REQUIRED.length < 2) p.warnings.push(`only ${hs.length - REQUIRED.length} body section(s) besides the three required ones`)

  if (/\p{L}\*\*'/u.test(body)) p.errors.push("bold markers between a letter and an apostrophe do not render (bold the whole word)")

  // Cross-references.
  const content = parsed.contents.get(slug)!
  for (const m of content.body.matchAll(/\[«([^»]+)»\]\(\/grammar\/([^)]+)\)/g))
    if (stubSlugs.has(m[2])) p.info.push(`link to a planned article: «${m[1]}» → ${m[2]}`)
  for (const ref of intendedRefs(content.body)) p.errors.push(`unresolved reference «${ref}» (match a title or alias exactly)`)

  // «Знайди помилку».
  const lines = body.split(/\r?\n/).filter((l) => l.startsWith('- ✗'))
  const fixes = mistakeQuestions(body, lang!)
  const generated = new Set(fixes.map((f) => (f.type === 'fix' ? f.wrong : '')))
  for (const l of lines) {
    // English also has a few ✗ lines that are not pairs (a struck-out example with a comment); a planned language keeps to pairs.
    if (!/^- ✗ \*[^*]+\*.*→ ✓ \*/.test(l)) (syllabus || l.includes('→') ? p.errors : p.info).push(`mistake line not in the form «- ✗ *wrong* → ✓ *right*»: ${l}`)
    else {
      const wrong = l.match(/^- ✗ \*([^*]+)\*/)![1].trim()
      // A skip can be on purpose (a BrE / AmE / розмовне note); a writer of a planned language should see it.
      if (!generated.has(wrong)) (syllabus ? p.warnings : p.info).push(`mistake line skipped by the generator (no «Знайди помилку» from it): ${l}`)
    }
  }
  const minMistakes = short ? MISTAKES_MIN_SHORT : MISTAKES_MIN_LEVELED
  if (syllabus && lines.length < minMistakes) p.warnings.push(`only ${lines.length} mistake lines (aim for ${minMistakes}+)`)

  const words = raw.split(/\s+/).length
  const [lo, hi] = short ? WORDS_SHORT : WORDS_LEVELED
  if (syllabus && (words < lo || words > hi)) p.warnings.push(`${words} words (aim for ${lo}–${hi})`)
  return { fixes: fixes.length, words, mistakes: lines.length }
}

const tokens = (s: string) =>
  s
    .split(/\s+/)
    .map((w) => w.replace(/^[«„"(¿¡]+|[.,!?;:»“")]+$/g, '').toLowerCase())
    .filter(Boolean)
    .sort()
    .join(' ')

function checkBank(slug: string, raw: string) {
  const p = report(slug)
  if (hasLfOnly(raw)) p.errors.push(`exercises/${slug}.json: line endings are not CRLF`)
  let data: { questions?: unknown[] }
  try {
    data = JSON.parse(raw)
  } catch (e) {
    p.errors.push(`exercises/${slug}.json: ${(e as Error).message}`)
    return null
  }
  const qs: Question[] = validQuestions(data, (q) => p.errors.push(`invalid question (the build skips it): ${JSON.stringify(q).slice(0, 160)}`))
  const ids = new Set<string>()
  const mix: Record<string, number> = { choice: 0, fill: 0, order: 0 }
  for (const q of qs) {
    const where = q.id
    mix[q.type] = (mix[q.type] ?? 0) + 1
    if (ids.has(q.id)) p.errors.push(`duplicate id ${q.id}`)
    ids.add(q.id)
    // The placement test finds a question's topic by cutting «-<number>» off its id.
    if (!new RegExp(`^${slug}-\\d+$`).test(q.id)) (syllabus ? p.errors : p.warnings).push(`id ${q.id} is not «${slug}-<number>»`)
    if (!q.why.trim()) p.errors.push(`${where}: empty why`)
    if (q.type === 'choice') {
      if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length) p.errors.push(`${where}: answer ${q.answer} is out of range`)
      if (new Set(q.options).size !== q.options.length) p.errors.push(`${where}: duplicate options`)
      if (q.options.length < 3) p.warnings.push(`${where}: only ${q.options.length} options`)
    }
    if (q.type === 'fill') {
      if (!/_{3}/.test(q.q)) p.errors.push(`${where}: fill without ___`)
      if (q.answer.some((x) => typeof x !== 'string' || !x.trim())) p.errors.push(`${where}: empty answer`)
    }
    if (q.type === 'order') {
      const tiles = tokens(q.words.join(' '))
      for (const a of q.answer) if (tokens(a) !== tiles) p.errors.push(`${where}: answer not built from the words: «${a}»`)
      if (syllabus && q.words.some((w) => /[.,!?;:]$|^[¿¡]/.test(w))) p.warnings.push(`${where}: punctuation on a tile (the answer is compared without it)`)
    }
  }
  if (syllabus) {
    if (qs.length < BANK_MIN || qs.length > BANK_MAX) p.errors.push(`${qs.length} questions (aim for ${BANK_MIN}–${BANK_MAX})`)
    for (const [type, min] of Object.entries(MIX_MIN)) if ((mix[type] ?? 0) < min) p.errors.push(`${mix[type] ?? 0} ${type} questions (at least ${min})`)
  }
  return { total: qs.length, mix }
}

// ---- run --------------------------------------------------------------------------------------------------------

const missing: string[] = []
const lines: string[] = []
for (const slug of selected) {
  const plan = syllabus?.find((t) => t.slug === slug)
  const p = report(slug)
  if (syllabus && !plan) p.errors.push('not in the syllabus')
  const hasArticle = articleRaw.has(slug)
  const hasBank = bankRaw.has(slug)
  if (!hasArticle && !hasBank) {
    missing.push(slug)
    continue
  }
  if (!hasArticle) p.errors.push(`no article grammar/${slug}.md`)
  if (!hasBank) p.errors.push(`no bank exercises/${slug}.json`)
  const art = hasArticle ? checkArticle(slug, articleRaw.get(slug)!, plan) : null
  const bank = hasBank ? checkBank(slug, bankRaw.get(slug)!) : null
  const a = meta.get(slug)
  if (a && a.levels.length > 0 && !routeSlugs.has(slug)) p.errors.push('not in route.json')
  if (a && a.levels.length === 0 && routeSlugs.has(slug)) p.errors.push('a short topic must stay out of route.json')
  const summary = [
    bank ? `${bank.total} q (choice ${bank.mix.choice ?? 0}, fill ${bank.mix.fill ?? 0}, order ${bank.mix.order ?? 0})` : null,
    art ? `${art.fixes} fix from ${art.mistakes} mistake lines` : null,
    art ? `${art.words} words` : null,
    plan ? `batch ${plan.batch}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const mark = p.errors.length ? '✗' : p.warnings.length ? '!' : '✓'
  if (!quiet || p.errors.length || p.warnings.length) {
    lines.push(`${mark} ${slug}  ${summary}`)
    for (const e of p.errors) lines.push(`    ✗ ${e}`)
    for (const w of p.warnings) lines.push(`    ! ${w}`)
    if (!quiet) for (const i of p.info) lines.push(`    · ${i}`)
  }
}

// The placement list, the contrast pairs and the reading texts, when the language has them (they come after the
// banks, so they are checked for the whole language only).
const whole = !onlyArg && batchArg === undefined
const placementFile = join(dir, 'placement.json')
if (existsSync(placementFile) && whole) {
  const g = report(general)
  const byId = new Map<string, Question>()
  for (const [slug, raw] of bankFiles) {
    try {
      for (const q of validQuestions(JSON.parse(raw), () => {})) byId.set(`${slug}/${q.id}`, q)
    } catch {
      // reported with the bank
    }
  }
  const text = read(placementFile)
  if (hasLfOnly(text)) g.errors.push('placement.json: line endings are not CRLF')
  const list = JSON.parse(text) as Record<string, string[]>
  const seen = new Set<string>()
  for (const [level, ids] of Object.entries(list)) {
    if (!(LEVELS as readonly string[]).includes(level)) g.errors.push(`placement.json: unknown level ${level}`)
    const topics = new Set<string>()
    for (const id of ids) {
      const slug = id.replace(/-\d+$/, '')
      const q = byId.get(`${slug}/${id}`)
      if (seen.has(id)) g.errors.push(`placement.json ${level}: ${id} is listed twice`)
      seen.add(id)
      topics.add(slug)
      if (!q) g.errors.push(`placement.json ${level}: no question ${id}`)
      else if ((q.type !== 'choice' && q.type !== 'fill') || !/_{3}/.test(q.q)) g.errors.push(`placement.json ${level}: ${id} is not a gap question`)
      // The test offers no «Мій варіант теж правильний», and a strict gap would count a spelling slip as not knowing the grammar.
      else if (q.type === 'fill' && q.strict) g.errors.push(`placement.json ${level}: ${id} is strict (spelling counts), not for the test`)
      else if (meta.get(slug) && !meta.get(slug)!.levels.includes(level as never)) g.warnings.push(`placement.json ${level}: ${id} is from a topic of another level`)
    }
    // A block asks one question per topic (lib/learningPath.ts `drawBlock`): fewer topics than a block makes it short.
    if (ids.length > 0 && topics.size < PLACEMENT_BLOCK) g.errors.push(`placement.json ${level}: ${topics.size} topics, a block needs ${PLACEMENT_BLOCK}`)
  }
}
const pairsFile = join(dir, 'pairs.json')
if (existsSync(pairsFile) && whole) {
  const g = report(general)
  const text = read(pairsFile)
  if (hasLfOnly(text)) g.errors.push('pairs.json: line endings are not CRLF')
  const seen = new Set<string>()
  for (const pair of JSON.parse(text) as string[][]) {
    if (pair.length !== 2 || pair[0] === pair[1]) g.errors.push(`pairs.json: a pair needs two different topics: ${JSON.stringify(pair)}`)
    const key = [...pair].sort().join(' + ')
    if (seen.has(key)) g.errors.push(`pairs.json: ${key} is listed twice`)
    seen.add(key)
    for (const slug of pair) {
      if (!articleRaw.has(slug)) g.errors.push(`pairs.json: no article ${slug}`)
      else if (!bankRaw.has(slug)) g.errors.push(`pairs.json: no exercises for ${slug}`)
    }
  }
}

// Reading texts (src/content/<lang>/reading, format at the top of src/lib/content/reading.ts). The build warns about
// what its parser skips and about glossary words it cannot find; here the same and more is an error.
const readingFiles = mdFiles('reading', '.md')
const readingLines: string[] = []
if (readingFiles.length > 0 && whole) {
  const unicode = lang !== 'en'
  const textWarnings: string[] = []
  const { metas, contents } = parseTexts(readingFiles, (msg) => textWarnings.push(msg), { articles: NOUN_ARTICLES[lang], unicode })
  const bySlug = new Map(readingFiles)
  const titles = new Set<string>()
  for (const m of metas) {
    const errors = textWarnings.filter((w) => w.startsWith(`reading/${m.slug}:`)).map((w) => w.replace(`reading/${m.slug}: `, ''))
    const warnings: string[] = []
    const t = contents.get(m.slug)!
    const raw = bySlug.get(m.slug)!
    const full = t.paragraphs.join(' ')
    const flat = full.replace(/\s+/g, ' ')
    if (hasLfOnly(raw)) errors.push('line endings are not CRLF')
    if (titles.has(m.title)) errors.push(`duplicate title «${m.title}»`)
    titles.add(m.title)
    if (!m.topic || !m.summary) errors.push('front matter: needs topic and summary')
    for (const g of t.grammar) {
      if (!articleRaw.has(g.slug)) errors.push(`grammar: no article «${g.slug}»`)
      // The example is a sentence of the text with the form in *italics*; «…» may join two pieces of it. A piece may
      // be the start of a longer sentence closed with its own full stop or quote mark, or start with a capital of its own.
      for (const piece of g.example.replace(/\*/g, '').split('…')) {
        const p = piece.replace(/\s+/g, ' ').trim()
        if (!p || flat.includes(p)) continue
        const cut = p.replace(/[.!?,;:"“”„'’]+$/, '')
        const lower = cut.charAt(0).toLowerCase() + cut.slice(1)
        const upper = cut.charAt(0).toUpperCase() + cut.slice(1)
        if (!cut || !(flat.includes(cut) || flat.includes(lower) || flat.includes(upper))) errors.push(`grammar: example not found in the text: ${p}`)
      }
    }
    for (const g of t.glossary) {
      if (!appearsIn(full, g.term, g.forms, unicode)) errors.push(`glossary: not in the text: ${g.term}`)
      // English tokens go through the English endings of lib/textWords.ts, which need the app's language: only the
      // other languages are checked for the underline here.
      else if (unicode && !underlined(full, g)) (syllabus ? errors : warnings).push(`glossary: «${g.term}» is in the text but no word of it would be underlined (list the form in [brackets])`)
    }
    for (const q of t.questions) {
      if (new Set(q.options).size !== q.options.length) errors.push(`question «${q.q}»: duplicate options`)
      // Options are shuffled on screen.
      if (/(перш|друг|трет|останн)(ий|ій|ого|ому) (варіант|відповід)|варіант [абвгabc]\b/iu.test(q.why)) errors.push(`question «${q.q}»: the explanation refers to a position`)
    }
    if (syllabus) {
      const [lo, hi] = READING_WORDS[m.level] ?? [0, Infinity]
      if (m.words < lo || m.words > hi) warnings.push(`${m.words} words (aim for ${lo}–${hi} at ${m.level})`)
      if (t.questions.length < 4 || t.questions.length > 5) warnings.push(`${t.questions.length} questions (aim for 4–5)`)
      if (t.grammar.length < 3 || t.grammar.length > 4) warnings.push(`${t.grammar.length} grammar notes (aim for 3–4)`)
    }
    const mark = errors.length ? '✗' : warnings.length ? '!' : '✓'
    if (errors.length) report(general).errors.push(`reading/${m.slug} has errors`)
    if (!quiet || errors.length || warnings.length) {
      readingLines.push(`${mark} reading/${m.slug}  ${m.level} · ${m.words} words · ${t.glossary.length} words glossed · ${t.grammar.length} grammar · ${t.questions.length} q`)
      for (const e of errors) readingLines.push(`    ✗ ${e}`)
      for (const w of warnings) readingLines.push(`    ! ${w}`)
    }
  }
  // A file the parser skipped altogether (no title or level) has no meta.
  for (const w of textWarnings) if (/: skipped:/.test(w)) report(general).errors.push(w)
}

const g = report(general)
console.log(`Content check: ${lang}${batchArg ? `, batch ${batchArg}` : ''}${onlyArg ? `, ${onlyArg.join(', ')}` : ''}`)
for (const e of g.errors) console.log(`✗ ${e}`)
for (const w of g.warnings) console.log(`! ${w}`)
for (const l of lines) console.log(l)
for (const l of readingLines) console.log(l)
if (missing.length) console.log(`✗ missing (no article and no bank), ${missing.length}: ${missing.join(', ')}`)

const checked = selected.filter((s) => !missing.includes(s))
const withErrors = checked.filter((s) => report(s).errors.length > 0)
const withWarnings = checked.filter((s) => report(s).errors.length === 0 && report(s).warnings.length > 0)
console.log(
  `\n${checked.length} topic(s) checked: ${checked.length - withErrors.length - withWarnings.length} clean, ${withWarnings.length} with warnings, ${withErrors.length} with errors; ${missing.length} missing.`,
)
if (readingFiles.length > 0 && whole) console.log(`${readingFiles.length} reading text(s) checked.`)
process.exit(withErrors.length > 0 || missing.length > 0 || g.errors.length > 0 ? 1 : 0)
