/**
 * Gender (as an article) and plural of German and Spanish nouns from the headword template of an English Wiktionary
 * entry (`{{de-noun|m,(e)s,^e}}`, `{{es-noun|m}}`). Pure: no browser APIs, so it can be checked in Node against saved
 * pages. A separate module from lib/wiktionaryParse.ts, loaded only for those languages (lib/wiktionary.ts).
 */

import { defaultGermanPlural, spanishPlural, umlaut } from './langRules.ts'

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The positional arguments of the first `{{<name>|…}}` template (named ones like `dim=` left out). */
function templateArgs(section: string, name: string): string[] | null {
  const m = section.match(new RegExp(String.raw`\{\{${escapeRe(name)}((?:\|[^{}]*)?)\}\}`))
  if (!m) return null
  return m[1]
    .split('|')
    .slice(1)
    .filter((a) => !/^[a-z0-9_]+=/.test(a))
    .map((a) => a.trim())
}

export interface NounInfo {
  article: string | null
  plural: string | null
}

const DE_ARTICLE: Record<string, string> = { m: 'der', f: 'die', n: 'das' }

/**
 * Gender and plural of a German noun from `{{de-noun|<gender>,<genitive>,<plural>.<indicators>}}` (Template:de-ndecl):
 * an empty or `+` plural is the default ending, `-` the same form, `^` an umlaut, a capitalised spec a whole form.
 * Multi-word and alternating declensions (`<…>`, `((…))`) are not guessed: null.
 */
export function germanNoun(section: string, lemma: string): NounInfo | null {
  const args = templateArgs(section, 'de-noun')
  if (!args || args.length === 0) return null
  const spec = args[0].replace(/\[[^\]]*\]/g, '')
  if (/[<>[\]{}]|\(\(/.test(spec)) return null
  const [main, ...indicators] = spec.split('.')
  const parts = main.split(',').map((p) => p.trim())
  const gender = parts[0].split(':')[0]
  const article = DE_ARTICLE[gender] ?? null
  if (!article) return null
  if (indicators.includes('sg')) return { article, plural: null }

  // The older form: {{de-noun|m|Tisches|Tische}}, gender, genitive and plural as separate arguments.
  const pluralSpec = parts.length === 1 && args.length >= 3 && /^\p{Lu}/u.test(args[2]) ? args[2] : (parts[2] ?? '').split(':')[0].trim()
  const weak = indicators.some((i) => i.startsWith('weak'))
  let plural: string | null
  if (pluralSpec === '' || pluralSpec === '+') plural = defaultGermanPlural(lemma, gender, weak)
  else if (pluralSpec === '-') plural = lemma
  else if (pluralSpec === '--') plural = null
  else if (pluralSpec.startsWith('!')) plural = pluralSpec.slice(1)
  else if (/^\p{Lu}/u.test(pluralSpec)) plural = pluralSpec
  else if (pluralSpec.startsWith('^')) plural = /^\^\p{Ll}*$/u.test(pluralSpec) ? umlaut(lemma) + pluralSpec.slice(1) : null
  else plural = /^\p{Ll}{1,4}$/u.test(pluralSpec) ? lemma + pluralSpec : null
  return { article, plural }
}

/**
 * Gender and plural of a Spanish noun from `{{es-noun|m}}` / `{{es-noun|f|<plural>}}`. A feminine noun that starts with a
 * stressed a takes «el» (el agua), which the template does not say: such nouns get no article rather than a wrong one.
 */
export function spanishNoun(section: string, lemma: string): NounInfo | null {
  const args = templateArgs(section, 'es-noun')
  if (!args || args.length === 0) return null
  const gender = args[0]
  let article = gender === 'm' ? 'el' : gender === 'f' ? 'la' : null
  if (article === 'la' && /^h?[aá]/i.test(lemma)) article = null
  const spec = args[1] ?? ''
  const named = section.match(/\{\{es-noun\|[^{}]*\bpl=([^|}]+)/)?.[1]?.trim()
  let plural: string | null
  if (named && /^\p{L}+$/u.test(named)) plural = named
  else if (spec === '-' || spec === '~') plural = null
  else if (spec && spec !== '+' && /^\p{L}+$/u.test(spec)) plural = spec
  else plural = spanishPlural(lemma)
  return article || plural ? { article, plural } : null
}
