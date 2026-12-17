// Checks the catalogs of the interface (src/i18n/<lang>.ts, docs/I18N.md) against the Ukrainian one, the source of the keys:
//
//   node scripts/check-i18n.ts            every catalog
//   node scripts/check-i18n.ts de         one catalog (uk is always read as the reference)
//
// Errors (exit code 1): a key missing or extra, a message that does not parse, parameters or tags (<b>…</b>) that
// differ from the Ukrainian message, a plural without a branch for some number in that language, a catalog file
// without its line in src/i18n/index.ts, a key used in src/ (t('…') / tr('…')) that the catalogs lack.
// Warnings («!»): keys that src/ names nowhere, neither as a string nor by a template prefix (`tag.${code}`), a message
// identical to the Ukrainian one in another catalog (fine for names and symbols, suspicious for sentences).

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { paramsOf, parse, ukPlural } from '../src/i18n/format.ts'

const ROOT = resolve(import.meta.dirname, '..')
const DIR = join(ROOT, 'src/i18n')
const LOCALES: Record<string, string> = { uk: 'uk-UA', en: 'en-GB', de: 'de-DE', es: 'es-ES' }

const only = process.argv[2]
let errors = 0
let warnings = 0
const error = (msg: string) => {
  errors++
  console.log(`✗ ${msg}`)
}
const warn = (msg: string) => {
  warnings++
  console.log(`! ${msg}`)
}

async function load(lang: string): Promise<Record<string, string>> {
  const mod = await import(pathToFileURL(join(DIR, `${lang}.ts`)).href)
  return mod.default
}

const tagsOf = (message: string) => [...message.matchAll(/<(\w+)>/g)].map((m) => m[1]).sort().join(',')
const same = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((x) => b.has(x))

/** Plural branches of a message that some integer would need in this language but finds none for. */
function pluralGaps(message: string, lang: string): string[] {
  const gaps: string[] = []
  const rules = new Intl.PluralRules(LOCALES[lang] ?? lang)
  const visit = (msg: string) => {
    for (const token of parse(msg)) {
      if (typeof token === 'string' || !('kind' in token)) continue
      if (token.kind === 'plural') {
        for (const n of [...Array(201).keys(), 1000, 1001, 21000, 1000000]) {
          const category = lang === 'uk' ? ukPlural(n) : rules.select(n)
          if (!(`=${n}` in token.options) && !(category in token.options) && !('other' in token.options)) {
            gaps.push(`${token.name}=${n} (${category})`)
            break
          }
        }
      } else if (!('other' in token.options)) {
        // A select must say what any other value shows.
        gaps.push(`${token.name}: select without «other»`)
      }
      for (const branch of Object.values(token.options)) visit(branch)
    }
  }
  visit(message)
  return gaps
}

function checkMessages(lang: string, catalog: Record<string, string>, reference: Record<string, string>) {
  const keys = Object.keys(reference)
  for (const key of keys) if (!(key in catalog)) error(`${lang}: missing «${key}»`)
  for (const key of Object.keys(catalog)) if (!(key in reference)) error(`${lang}: extra «${key}» (not in uk.ts)`)
  for (const [key, message] of Object.entries(catalog)) {
    if (typeof message !== 'string') {
      error(`${lang}: «${key}» is not a string`)
      continue
    }
    try {
      parse(message)
    } catch (e) {
      error(`${lang}: «${key}» does not parse: ${(e as Error).message}`)
      continue
    }
    for (const gap of pluralGaps(message, lang)) error(`${lang}: «${key}» has no plural branch for ${gap}`)
    const ref = reference[key]
    if (ref === undefined || lang === 'uk') continue
    try {
      const want = paramsOf(ref)
      const have = paramsOf(message)
      if (!same(want, have)) error(`${lang}: «${key}» parameters {${[...have].join(', ')}} differ from uk {${[...want].join(', ')}}`)
    } catch {
      // the Ukrainian message's own error is reported with uk
    }
    if (tagsOf(ref) !== tagsOf(message)) error(`${lang}: «${key}» tags <${tagsOf(message)}> differ from uk <${tagsOf(ref)}>`)
    if (message === ref && /[\u0400-\u04ff]/.test(message)) warn(`${lang}: «${key}» is the Ukrainian text`)
  }
}

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) {
      if (name !== 'content' && name !== 'i18n') sources(path, out)
    } else if (/\.tsx?$/.test(name)) out.push(path)
  }
  return out
}

const files = readdirSync(DIR).filter((f) => /^[a-z]{2}\.ts$/.test(f)).map((f) => f.slice(0, 2))
const registry = readFileSync(join(DIR, 'index.ts'), 'utf8')
const reference = await load('uk')
checkMessages('uk', reference, reference)

for (const lang of files) {
  if (!new RegExp(`^\\s*${lang}: \\(\\) => import\\('\\./${lang}'\\)`, 'm').test(registry)) error(`${lang}.ts has no line in the CATALOGS of src/i18n/index.ts`)
  if (lang === 'uk' || (only && lang !== only)) continue
  checkMessages(lang, await load(lang), reference)
}
if (only && !files.includes(only)) error(`no catalog src/i18n/${only}.ts`)

// Keys named in the code.
const used = new Set<string>()
const prefixes = new Set<string>()
for (const file of sources(join(ROOT, 'src'))) {
  const text = readFileSync(file, 'utf8')
  for (const m of text.matchAll(/\b(?:t|tr)\(\s*['"]([\w.-]+)['"]/g)) {
    used.add(m[1])
    if (!(m[1] in reference)) error(`${file.slice(ROOT.length + 1)}: key «${m[1]}» is not in uk.ts`)
  }
  // A key may also be stored first (`label: 'nav.words'`, a ternary) or built from a prefix (`tag.${code}`).
  for (const m of text.matchAll(/['"]([a-zA-Z][\w-]*(?:\.[\w-]+)+)['"]/g)) used.add(m[1])
  for (const m of text.matchAll(/`([a-zA-Z][\w-]*(?:\.[\w-]*)*\.)\$\{/g)) prefixes.add(m[1])
}
if (!only) {
  const unused = Object.keys(reference).filter((k) => !used.has(k) && ![...prefixes].some((p) => k.startsWith(p)))
  if (unused.length) warn(`${unused.length} keys named nowhere in src/ (unused?): ${unused.join(', ')}`)
}

console.log(`${Object.keys(reference).length} keys; catalogs: ${files.join(', ')}; ${errors} errors, ${warnings} warnings`)
process.exit(errors ? 1 : 0)
