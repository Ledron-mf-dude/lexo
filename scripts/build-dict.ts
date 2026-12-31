/**
 * Builds the built-in word dictionaries of a language from scripts/dict/<lang>-<level>.json (format: scripts/dict/README.md):
 * src/content/<lang>/wordTopics.json, wordDetails.json and wordLevels.json, keyed by the lowercased term.
 *
 *   node scripts/build-dict.ts de          check and write
 *   node scripts/build-dict.ts de --check  check only
 *
 * Errors (exit 1, nothing written): invalid JSON, a missing field, an unknown tag code, the word inside its own
 * definition. Warnings: a word listed twice (the lower level wins), an example where the word was not found.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
const TOPIC_CODES = 'EM CH AP RE HE SP FO HO CI TR NA GE WO MO ED IT ME AR SO TH CO TI QU LE DE BV'.split(' ')
const KIND_CODES = 'EX PH LI MD PR CM'.split(' ')
const CODES = new Set([...TOPIC_CODES, ...KIND_CODES])

interface Entry {
  t: string
  tags: string
  d: string
  e: string
}

const lang = process.argv[2]
const checkOnly = process.argv.includes('--check')
if (!lang || !/^[a-z]{2}$/.test(lang)) {
  console.error('Usage: node scripts/build-dict.ts <lang> [--check]')
  process.exit(1)
}

/** Lowercase, without diacritics: «Bäume» and «Baum», «canción» and «canciones» share a stem. */
const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

const SKIP = new Set(['sich', 'se', 'etw', 'jdn', 'jdm', 'algo', 'alguien', 'a', 'de', 'en', 'con', 'por', 'para', 'auf', 'an', 'in', 'mit', 'von', 'zu', 'um', 'für', 'fur', 'uber', 'nach', 'vor', 'aus', 'bei', 'el', 'la', 'los', 'las', 'un', 'una', 'der', 'die', 'das', 'ein', 'eine', 'que', 'lo', 'no', 'y', 'o', 'und', 'oder', 'nicht', 'es', 'al', 'del'])

/** The content words of a term, folded. */
function contentWords(term: string): string[] {
  const words = fold(term)
    .replace(/[^a-zñ\s'-]/g, ' ')
    .split(/[\s-]+/)
    .filter(Boolean)
  const content = words.filter((w) => !SKIP.has(w) && w.length > 1)
  return content.length ? content : words
}

/** A stem that survives regular inflection: the word without its ending, at least four letters when it has them. */
function stem(word: string): string {
  let w = word
  if (lang === 'es') {
    w = w.replace(/(arse|erse|irse)$/, '').replace(/(ar|er|ir)$/, '')
    if (w === word) w = w.replace(/(os|as|es|o|a|e|s)$/, '')
    if (w === word && /ion$/.test(w)) w = w.slice(0, -2)
  } else {
    w = w.replace(/(en|ern|eln|n)$/, '')
    if (w === word) w = w.replace(/(e|er|es|em)$/, '')
  }
  if (w.length < 3) w = word.slice(0, Math.max(3, Math.min(word.length, 4)))
  return w
}

const wordsOf = (text: string) =>
  fold(text)
    .replace(/[^a-zñ\s'-]/g, ' ')
    .split(/[\s-]+/)
    .filter(Boolean)

const errors: string[] = []
const warnings: string[] = []
const topics: Record<string, string> = {}
const details: Record<string, [string, string]> = {}
const levels: Record<string, string> = {}
const counts: Record<string, number> = {}

for (const level of LEVELS) {
  const file = join(ROOT, 'scripts', 'dict', `${lang}-${level}.json`)
  if (!existsSync(file)) continue
  let list: Entry[]
  try {
    list = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  } catch (e) {
    errors.push(`${lang}-${level}.json: ${(e as Error).message}`)
    continue
  }
  if (!Array.isArray(list)) {
    errors.push(`${lang}-${level}.json: not an array`)
    continue
  }
  counts[level] = 0
  list.forEach((entry, i) => {
    const at = `${lang}-${level}.json #${i + 1} «${entry?.t ?? '?'}»`
    const fields = ['t', 'tags', 'd', 'e'] as const
    for (const f of fields) {
      if (typeof entry?.[f] !== 'string' || !entry[f].trim()) errors.push(`${at}: no «${f}»`)
    }
    if (errors.length && fields.some((f) => typeof entry?.[f] !== 'string')) return
    const term = entry.t.trim()
    const key = term.toLowerCase()
    const codes = entry.tags.trim().split(/\s+/)
    if (codes.length > 2) errors.push(`${at}: more than two tags`)
    for (const c of codes) if (!CODES.has(c)) errors.push(`${at}: unknown tag «${c}»`)
    if (new Set(codes).size !== codes.length) errors.push(`${at}: a tag twice`)
    if (/^(der|die|das|el|la|los|las|un|una|ein|eine)\s+\S+$/.test(term)) errors.push(`${at}: the term starts with an article`)
    if (/[.]$/.test(entry.d.trim())) warnings.push(`${at}: the definition ends with a full stop`)
    if (/[\u0400-\u04ff]/.test(entry.d + entry.e + term)) errors.push(`${at}: Cyrillic`)

    const content = contentWords(term)
    const defWords = wordsOf(entry.d)
    const exWords = wordsOf(entry.e)
    for (const w of content) {
      if (w.length < 3) continue
      const s = stem(w)
      if (defWords.some((d) => d === w || (s.length >= 4 && d.startsWith(s)))) errors.push(`${at}: the definition contains the word (${w})`)
    }
    const main = content.reduce((a, b) => (b.length > a.length ? b : a), content[0] ?? '')
    if (main) {
      const s = stem(main)
      const short = s.slice(0, Math.max(2, s.length - 1))
      if (!exWords.some((x) => x.startsWith(s) || x.includes(s) || (s.length >= 4 && x.includes(short)))) warnings.push(`${at}: the word was not found in the example`)
    }
    const n = entry.e.trim().split(/\s+/).length
    if (n < 2 || n > 16) warnings.push(`${at}: example of ${n} words`)

    if (key in levels) {
      warnings.push(`${at}: already listed at ${levels[key]} (kept there)`)
      return
    }
    topics[key] = codes.join(' ')
    details[key] = [entry.d.trim(), entry.e.trim()]
    levels[key] = level
    counts[level]++
  })
}

// A verb is also found without its pronoun or its fixed preposition («freuen», «sich freuen» for «sich freuen auf»),
// unless that is a word of its own.
const PREPOSITIONS = /\s(auf|an|um|für|über|von|mit|nach|vor|zu|aus|bei|in|unter|gegen|de|a|en|con|por|para)$/
for (const key of Object.keys(levels)) {
  const noPrep = key.replace(PREPOSITIONS, '')
  for (const alias of [noPrep, noPrep.replace(/^sich /, ''), key.replace(/^sich /, '')]) {
    if (!alias || alias in levels) continue
    topics[alias] = topics[key]
    details[alias] = details[key]
    levels[alias] = levels[key]
  }
}

for (const w of warnings) console.log(`  warning: ${w}`)
for (const e of errors) console.log(`  ERROR: ${e}`)
const total = Object.keys(levels).length
console.log(`${lang}: ${total} words (${LEVELS.filter((l) => counts[l]).map((l) => `${l} ${counts[l]}`).join(', ')}), ${errors.length} errors, ${warnings.length} warnings`)
if (errors.length) process.exit(1)
if (checkOnly || total === 0) process.exit(0)

/** One entry per line, sorted, so a change shows as a small diff. */
function write(name: string, data: Record<string, unknown>) {
  const keys = Object.keys(data).sort((a, b) => a.localeCompare(b, lang))
  const body = keys.map((k) => `${JSON.stringify(k)}: ${JSON.stringify(data[k])}`).join(',\n')
  writeFileSync(join(ROOT, 'src', 'content', lang, name), `{\n${body}\n}\n`)
}
write('wordTopics.json', topics)
write('wordDetails.json', details)
write('wordLevels.json', levels)
console.log(`written: src/content/${lang}/wordTopics.json, wordDetails.json, wordLevels.json`)
