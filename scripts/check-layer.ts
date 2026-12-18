// Checks a translation layer of the explanations (src/content/<study>/i18n/<native>/, lib/content/layer.ts) against
// the Ukrainian base, with the parsers the build uses. Run through scripts/check-content.ts:
//
//   node scripts/check-content.ts de --native en                  every topic and text of the German course
//   node scripts/check-content.ts de --native en --batch 2        the topics of batch 2 of syllabus.json
//   node scripts/check-content.ts en --native en --batch A1-1     the topics and texts of a batch of i18n/batches.json
//   node scripts/check-content.ts en --native de --level A1       the English topics of a level (no syllabus there)
//   node scripts/check-content.ts de --native en --only a,b       only these slugs (articles, banks and texts)
//   … --strict                                                    a missing translation is an error, not a list
//
// A topic or text without a translation is listed as missing (it falls back to English, then Ukrainian); only
// --strict fails on it. Errors exit with 1; warnings («!») do not.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { draftOf, linkArticles, parseArticles, refName, LEVELS } from '../src/lib/content/articles.ts'
import { mistakePairs, validQuestions, type Question } from '../src/lib/content/questions.ts'
import { NOUN_ARTICLES } from '../src/lib/content/folds.ts'
import { parseTexts } from '../src/lib/content/reading.ts'
import { CYRILLIC, parseBankOverlay, parseReadingOverlay, readingGaps, REF_QUOTES, roleTitles, sectionRole, SECTION_TITLES } from '../src/lib/content/layer.ts'

export interface LayerArgs {
  study: string
  native: string
  strict: boolean
  quiet: boolean
  only?: string[]
  batch?: string
  level?: string
}

// An explanation that names an option by its place (the options are shuffled on screen).
const POSITION: Record<string, RegExp> = {
  en: /\b(first|second|third|last) (option|answer)\b|\boption [abc]\b/i,
  de: /\b(erste|zweite|dritte|letzte)n? (Option|Antwort|Möglichkeit)\b/i,
  es: /\b(primera|segunda|tercera|última) (opción|respuesta)\b/i,
}

export function checkLayer({ study, native, strict, quiet, only, batch, level }: LayerArgs): number {
  if (native === 'uk' || !SECTION_TITLES[native]) {
    console.error(`--native: one of ${Object.keys(SECTION_TITLES).filter((l) => l !== 'uk').join(', ')} (Ukrainian is the base)`)
    return 2
  }
  const root = resolve(import.meta.dirname, '..', 'src', 'content', study)
  const layer = join(root, 'i18n', native)
  const read = (file: string) => readFileSync(file, 'utf8')
  const filesOf = (d: string, ext: string): Map<string, string> =>
    new Map(existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(ext)).map((f): [string, string] => [f.slice(0, -ext.length), read(join(d, f))]) : [])

  const reference = resolve(import.meta.dirname, '..', 'src', 'content', 'en', 'route.json')
  const expectCrlf = existsSync(reference) && read(reference).includes('\r\n')
  const lfOnly = (text: string) => expectCrlf && /(^|[^\r])\n/.test(text)
  const cyrillicLines = (text: string) =>
    text
      .split(/\r?\n/)
      .filter((l) => CYRILLIC.test(l))
      .map((l) => l.trim().slice(0, 100))

  const problems = new Map<string, { errors: string[]; warnings: string[] }>()
  const report = (key: string) => {
    let p = problems.get(key)
    if (!p) problems.set(key, (p = { errors: [], warnings: [] }))
    return p
  }
  const general = report('(layer)')

  // ---- what to check -------------------------------------------------------------------------------------------
  const baseArticles = filesOf(join(root, 'grammar'), '.md')
  const baseBanks = filesOf(join(root, 'exercises'), '.json')
  const baseTexts = filesOf(join(root, 'reading'), '.md')
  const parsed = parseArticles([...baseArticles])
  const baseMeta = new Map(parsed.articles.map((a) => [a.slug, a]))
  let slugs = [...new Set([...baseArticles.keys(), ...baseBanks.keys()])].sort()
  // The texts of a batch of i18n/batches.json (the English course's work plan); a syllabus batch has none.
  let batchTexts: string[] | undefined
  if (batch !== undefined) {
    const file = join(root, 'syllabus.json')
    const workPlan = join(root, 'i18n', 'batches.json')
    if (existsSync(file)) {
      const plan = (JSON.parse(read(file)) as { topics: { slug: string; batch: number }[] }).topics
      slugs = plan.filter((t) => String(t.batch) === batch).map((t) => t.slug)
    } else if (existsSync(workPlan)) {
      const plan = (JSON.parse(read(workPlan)) as { batches: { id: string; topics: string[]; texts: string[] }[] }).batches
      const b = plan.find((x) => x.id === batch)
      if (!b) {
        console.error(`--batch: one of ${plan.map((x) => x.id).join(', ')} (i18n/batches.json)`)
        return 2
      }
      slugs = b.topics
      batchTexts = b.texts
    } else {
      console.error('--batch needs a syllabus.json or i18n/batches.json; otherwise use --level')
      return 2
    }
  }
  if (level) {
    if (!(LEVELS as readonly string[]).includes(level) && level !== 'short') {
      console.error(`--level: one of ${LEVELS.join(', ')} or short`)
      return 2
    }
    slugs = slugs.filter((s) => {
      const levels = baseMeta.get(s)?.levels ?? []
      return level === 'short' ? levels.length === 0 : (levels as string[]).includes(level)
    })
  }
  if (only) slugs = slugs.filter((s) => only.includes(s))
  const textSlugs = [...baseTexts.keys()].filter((s) => (only ? only.includes(s) : batchTexts ? batchTexts.includes(s) : batch === undefined && !level))

  const layerArticles = filesOf(join(layer, 'grammar'), '.md')
  const layerBanks = filesOf(join(layer, 'exercises'), '.json')
  const layerTexts = filesOf(join(layer, 'reading'), '.md')
  for (const [kind, files, base] of [['grammar', layerArticles, baseArticles], ['exercises', layerBanks, baseBanks], ['reading', layerTexts, baseTexts]] as const)
    for (const slug of files.keys()) if (!base.has(slug)) general.errors.push(`i18n/${native}/${kind}/${slug}: nothing of that name in the base`)

  // The layer's articles linked as the build links them (lib/content/layer.ts, vite/lexoContent.ts).
  const names = new Map<string, string>()
  for (const a of parsed.articles) for (const n of [a.title, ...a.aliases]) names.set(refName(n), a.slug)
  const drafts = [...baseArticles].map(([slug, raw]) => {
    const own = layerArticles.get(slug)
    return own ? { ...draftOf(slug, own), explain: native } : draftOf(slug, raw)
  })
  const linked = linkArticles(drafts, { quotes: REF_QUOTES, names })
  const layerMeta = new Map(linked.articles.map((a) => [a.slug, a]))

  // ---- category names ------------------------------------------------------------------------------------------
  const namesFile = join(layer, 'names.json')
  const categoryNames = new Map<string, string>()
  if (existsSync(namesFile)) {
    const text = read(namesFile)
    if (lfOnly(text)) general.errors.push('names.json: line endings are not CRLF')
    try {
      const data = JSON.parse(text) as { categories?: Record<string, string> }
      for (const [from, to] of Object.entries(data.categories ?? {})) {
        if (![...baseMeta.values()].some((a) => a.category === from)) general.warnings.push(`names.json: «${from}» is not a category of the base`)
        if (CYRILLIC.test(to)) general.errors.push(`names.json: «${to}» has Cyrillic letters`)
        categoryNames.set(from, to)
      }
    } catch (e) {
      general.errors.push(`names.json: ${(e as Error).message}`)
    }
  }
  for (const [slug, raw] of layerArticles) {
    const b = baseMeta.get(slug)
    if (!b) continue
    const cat = draftOf(slug, raw).category
    const known = categoryNames.get(b.category)
    if (known && known !== cat) report(slug).errors.push(`category «${cat}»: «${b.category}» is «${known}» elsewhere in this layer (names.json or another article)`)
    if (!known) categoryNames.set(b.category, cat)
  }
  const untranslated = [...new Set([...baseMeta.values()].map((a) => a.category))].filter((c) => !categoryNames.has(c))
  if (untranslated.length) general.warnings.push(`categories without a name in this language (add them to names.json): ${untranslated.join(', ')}`)

  // ---- one article ---------------------------------------------------------------------------------------------
  const roles = roleTitles(native, study)
  const headings = (body: string) => [...body.matchAll(/^## (.+?)\s*$/gm)].map((m) => m[1])

  function checkArticle(slug: string, raw: string) {
    const p = report(slug)
    const baseRaw = baseArticles.get(slug)
    if (!baseRaw) return
    const front = raw.match(/^﻿?---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? ''
    if (!front) p.errors.push('no front matter')
    for (const key of ['title', 'category', 'tags']) if (!new RegExp(`^${key}:`, 'm').test(front)) p.errors.push(`front matter: no ${key}`)
    for (const key of ['levels', 'wordTags']) if (new RegExp(`^${key}:`, 'm').test(front)) p.warnings.push(`front matter: ${key} comes from the base and is ignored here`)
    if (lfOnly(raw)) p.errors.push(`grammar/${slug}.md: line endings are not CRLF`)
    for (const l of cyrillicLines(raw)) p.errors.push(`Cyrillic left: ${l}`)

    const d = draftOf(slug, raw)
    const base = draftOf(slug, baseRaw)
    const hs = headings(d.body)
    for (const [role, title] of Object.entries(roles)) if (!hs.includes(title)) p.errors.push(`no section «## ${title}» (the ${role} section)`)
    if (hs.length && hs.at(-1) !== roles.mistakes) p.errors.push(`«## ${roles.mistakes}» must be the last section`)
    // A heading of another language's role (copied from a template) would take that role on screen.
    for (const h of hs) {
      const role = sectionRole(h)
      if (role && roles[role] !== h) p.errors.push(`«## ${h}» is the ${role} heading of another language; here it is «${roles[role]}»`)
    }
    const baseHs = headings(base.body)
    if (hs.length !== baseHs.length) p.warnings.push(`${hs.length} sections, the base has ${baseHs.length}`)
    if (/\p{L}\*\*'/u.test(d.body)) p.errors.push("bold markers between a letter and an apostrophe do not render (bold the whole word)")
    for (const a of d.aliases) if (a.includes(',')) p.errors.push(`alias with a comma: «${a}»`)

    // The mistake lines: the same wrong sentences (so the same fix-question ids) and the same corrections.
    const mine = new Map(mistakePairs(d.body).map((m) => [m.id, m]))
    const theirs = mistakePairs(base.body)
    for (const m of theirs) {
      const own = mine.get(m.id)
      if (!own) p.errors.push(`mistake line missing (the wrong sentence must stay as in the base): ✗ ${m.wrong}`)
      else if (own.answer.join(' / ') !== m.answer.join(' / ')) p.errors.push(`mistake line ✗ ${m.wrong}: corrections «${own.answer.join(' / ')}» ≠ base «${m.answer.join(' / ')}»`)
    }
    const baseIds = new Set(theirs.map((m) => m.id))
    for (const m of mine.values()) if (!baseIds.has(m.id)) p.errors.push(`mistake line not in the base (no new pairs in a translation): ✗ ${m.wrong}`)
    const malformed = d.body.split(/\r?\n/).filter((l) => l.startsWith('- ✗') && !/^- ✗ \*[^*]+\*.*→ ✓ \*/.test(l))
    for (const l of malformed) p.errors.push(`mistake line not in the form «- ✗ *wrong* → ✓ *right*»: ${l}`)

    // References: every article the base links to is linked here too, and every link has a target.
    const own = layerMeta.get(slug)!
    const lost = (baseMeta.get(slug)?.links ?? []).filter((s) => !own.links.includes(s))
    for (const s of lost) p.errors.push(`no reference to «${s}» (the base links it): write its title as in this layer in quotes (${REF_QUOTES[native].map(([o, c]) => `${o}…${c}`).join(' ')}) or [text](/grammar/${s})`)
    const body = linked.contents.get(slug)!.body
    for (const m of body.matchAll(/\]\(\/grammar\/([^)]+)\)/g)) if (!baseMeta.has(m[1])) p.errors.push(`link to a missing article: /grammar/${m[1]}`)

    const words = raw.split(/\s+/).length
    const baseWords = baseRaw.split(/\s+/).length
    if (words < baseWords * 0.6 || words > baseWords * 1.7) p.warnings.push(`${words} words, the base has ${baseWords}: check nothing is missing or padded`)
    return { words, mistakes: mine.size }
  }

  // ---- one bank overlay ----------------------------------------------------------------------------------------
  function checkBank(slug: string, raw: string) {
    const p = report(slug)
    const baseRaw = baseBanks.get(slug)
    if (!baseRaw) return
    if (lfOnly(raw)) p.errors.push(`exercises/${slug}.json: line endings are not CRLF`)
    const overlay = parseBankOverlay(raw, (msg) => p.errors.push(`exercises/${slug}.json: ${msg}`))
    const base: Question[] = validQuestions(JSON.parse(baseRaw), () => {})
    const byId = new Map(base.map((q) => [q.id, q]))
    for (const id of Object.keys(overlay)) if (!byId.has(id)) p.errors.push(`${id}: no such question in the base`)
    let done = 0
    for (const q of base) {
      const o = overlay[q.id]
      if (!o) {
        p.errors.push(`${q.id}: no translation`)
        continue
      }
      done++
      const strings = [o.why, o.hint, o.q, ...(o.options ?? [])].filter((s): s is string => typeof s === 'string')
      if (strings.some((s) => CYRILLIC.test(s))) p.errors.push(`${q.id}: Cyrillic left`)
      if (!o.why.trim()) p.errors.push(`${q.id}: empty why`)
      if (q.hint && CYRILLIC.test(q.hint) && o.hint === undefined) p.errors.push(`${q.id}: the base hint is Ukrainian, give "hint"`)
      if (q.hint && !CYRILLIC.test(q.hint) && o.hint !== undefined && o.hint !== q.hint) p.warnings.push(`${q.id}: the base hint has no Ukrainian («${q.hint}»); a different "hint" replaces it`)
      if (q.type === 'choice' || q.type === 'fill') {
        if (CYRILLIC.test(q.q) && o.q === undefined) p.errors.push(`${q.id}: the base question has Ukrainian in it, give "q"`)
        if (!CYRILLIC.test(q.q) && o.q !== undefined) p.errors.push(`${q.id}: "q" only where the base question has Ukrainian in it`)
        if (o.q !== undefined) {
          const gaps = (s: string) => (s.match(/_{3,}/g) ?? []).length
          if (gaps(o.q) !== gaps(q.q)) p.errors.push(`${q.id}: "q" has ${gaps(o.q)} gap(s), the base ${gaps(q.q)}`)
          // Outside brackets (the cue) the sentence is the study language's and stays as it is.
          const bare = (s: string) => s.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim()
          // A question that is an instruction in Ukrainian («Оберіть правильне речення.») is translated whole.
          if (!CYRILLIC.test(bare(q.q)) && bare(o.q) !== bare(q.q)) p.warnings.push(`${q.id}: "q" differs from the base outside brackets: «${bare(o.q)}» / «${bare(q.q)}»`)
        }
      } else if (o.q !== undefined) p.errors.push(`${q.id}: a ${q.type} question has no "q"`)
      if (o.options !== undefined) {
        if (q.type !== 'choice') p.errors.push(`${q.id}: "options" only for a choice question`)
        else if (o.options.length !== q.options.length) p.errors.push(`${q.id}: ${o.options.length} options, the base ${q.options.length}`)
        else if (!q.options.some((x) => CYRILLIC.test(x))) p.errors.push(`${q.id}: "options" only where the base options have Ukrainian in them`)
        else q.options.forEach((x, i) => !CYRILLIC.test(x) && o.options![i] !== x && p.errors.push(`${q.id}: option ${i + 1} has no Ukrainian and must stay «${x}»`))
      } else if (q.type === 'choice' && q.options.some((x) => CYRILLIC.test(x))) p.errors.push(`${q.id}: the base options have Ukrainian in them, give "options"`)
      if (q.type === 'choice' && POSITION[native]?.test(o.why)) p.errors.push(`${q.id}: the explanation names an option by its place (options are shuffled)`)
    }
    return { done, total: base.length }
  }

  // ---- run -----------------------------------------------------------------------------------------------------
  const missing: string[] = []
  const lines: string[] = []
  let translated = 0
  for (const slug of slugs) {
    const p = report(slug)
    const hasArticle = baseArticles.has(slug)
    const hasBank = baseBanks.has(slug)
    const art = hasArticle && layerArticles.has(slug) ? checkArticle(slug, layerArticles.get(slug)!) : null
    const bank = hasBank && layerBanks.has(slug) ? checkBank(slug, layerBanks.get(slug)!) : null
    const lacks = [hasArticle && !art && 'article', hasBank && !bank && 'bank'].filter(Boolean)
    if (!art && !bank) {
      missing.push(slug)
      continue
    }
    translated++
    if (lacks.length) p.errors.push(`no ${lacks.join(' and ')} in i18n/${native}/ (a topic is translated whole)`)
    const mark = p.errors.length ? '✗' : p.warnings.length ? '!' : '✓'
    const summary = [art && `${art.words} words, ${art.mistakes} mistake lines`, bank && `${bank.done}/${bank.total} questions`].filter(Boolean).join(' · ')
    if (!quiet || p.errors.length || p.warnings.length) {
      lines.push(`${mark} ${slug}  ${summary}`)
      for (const e of p.errors) lines.push(`    ✗ ${e}`)
      for (const w of p.warnings) lines.push(`    ! ${w}`)
    }
  }

  // Reading texts.
  const textLines: string[] = []
  const missingTexts: string[] = []
  if (textSlugs.length) {
    const { contents } = parseTexts([...baseTexts].filter(([s]) => textSlugs.includes(s)), () => {}, { articles: NOUN_ARTICLES[study], unicode: study !== 'en' })
    for (const slug of textSlugs) {
      const raw = layerTexts.get(slug)
      const content = contents.get(slug)
      if (!content) continue
      if (!raw) {
        missingTexts.push(slug)
        continue
      }
      translated++
      const p = report(`reading/${slug}`)
      if (lfOnly(raw)) p.errors.push('line endings are not CRLF')
      for (const l of cyrillicLines(raw)) p.errors.push(`Cyrillic left: ${l}`)
      const overlay = parseReadingOverlay(raw, (msg) => p.errors.push(msg))
      for (const gap of readingGaps(content, overlay)) p.errors.push(gap)
      for (const [q, why] of overlay.questions) if (POSITION[native]?.test(why)) p.errors.push(`question «${q}»: the explanation names an option by its place`)
      const mark = p.errors.length ? '✗' : p.warnings.length ? '!' : '✓'
      if (!quiet || p.errors.length || p.warnings.length) {
        textLines.push(`${mark} reading/${slug}  ${overlay.glossary.size} words · ${overlay.grammar.size} grammar · ${overlay.questions.size} q`)
        for (const e of p.errors) textLines.push(`    ✗ ${e}`)
        for (const w of p.warnings) textLines.push(`    ! ${w}`)
      }
    }
  }

  console.log(`Layer check: ${study} explained in ${native}${batch ? `, batch ${batch}` : ''}${level ? `, level ${level}` : ''}${only ? `, ${only.join(', ')}` : ''}`)
  for (const e of general.errors) console.log(`✗ ${e}`)
  for (const w of general.warnings) console.log(`! ${w}`)
  for (const l of lines) console.log(l)
  for (const l of textLines) console.log(l)
  const missMark = strict ? '✗' : '·'
  if (missing.length) console.log(`${missMark} not translated yet (shown in English, else Ukrainian), ${missing.length}: ${missing.join(', ')}`)
  if (missingTexts.length) console.log(`${missMark} texts not translated yet, ${missingTexts.length}: ${missingTexts.join(', ')}`)
  const withErrors = [...problems].filter(([k, p]) => k !== '(layer)' && p.errors.length > 0).length
  console.log(`\n${translated} translated item(s) checked, ${withErrors} with errors; ${missing.length + missingTexts.length} not translated.`)
  return withErrors > 0 || general.errors.length > 0 || (strict && missing.length + missingTexts.length > 0) ? 1 : 0
}
