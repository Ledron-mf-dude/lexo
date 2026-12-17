/**
 * The message format of the catalogs (docs/I18N.md). Pure, so scripts/check-i18n.ts runs it in Node.
 *
 *   {name}                                   a parameter
 *   {n, plural, one {# слово} few {# слова} many {# слів}}
 *                                            a plural: the branch of the language's category of n
 *                                            (=0 / =1 … exact values first, then the category, then `other`);
 *                                            `#` is the number
 *   {lang, select, en {англійською} de {німецькою} other {…}}
 *                                            a choice by the parameter's value, then `other`
 *
 * Branches may hold parameters and further plurals or selects. Literal braces are not supported.
 */

export type Params = Record<string, string | number>

export type PluralCategory = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other'

type Token = string | { name: string } | { name: string; kind: 'plural' | 'select'; options: Record<string, string> }

function closing(s: string, start: number): number {
  let depth = 0
  for (let i = start; i < s.length; i++) {
    if (s[i] === '{') depth++
    else if (s[i] === '}' && --depth === 0) return i
  }
  throw new Error(`unbalanced braces: ${s}`)
}

function branches(s: string): Record<string, string> {
  const out: Record<string, string> = {}
  let i = 0
  while (i < s.length) {
    while (i < s.length && /\s/.test(s[i])) i++
    if (i >= s.length) break
    const open = s.indexOf('{', i)
    if (open < 0) throw new Error(`a branch without text: ${s}`)
    const key = s.slice(i, open).trim()
    if (!key || /\s/.test(key)) throw new Error(`a bad branch name «${key}»: ${s}`)
    const end = closing(s, open)
    out[key] = s.slice(open + 1, end)
    i = end + 1
  }
  return out
}

const parsed = new Map<string, Token[]>()

export function parse(message: string): Token[] {
  const cached = parsed.get(message)
  if (cached) return cached
  const out: Token[] = []
  let text = ''
  for (let i = 0; i < message.length; i++) {
    if (message[i] === '}') throw new Error(`unbalanced braces: ${message}`)
    if (message[i] !== '{') {
      text += message[i]
      continue
    }
    const end = closing(message, i)
    const inner = message.slice(i + 1, end)
    if (text) out.push(text)
    text = ''
    const m = inner.match(/^\s*(\w+)\s*,\s*(plural|select)\s*,([\s\S]*)$/)
    if (m) out.push({ name: m[1], kind: m[2] as 'plural' | 'select', options: branches(m[3]) })
    else if (/^\s*\w+\s*$/.test(inner)) out.push({ name: inner.trim() })
    else throw new Error(`a bad placeholder «{${inner}}»: ${message}`)
    i = end
  }
  if (text) out.push(text)
  parsed.set(message, out)
  return out
}

export interface FormatRules {
  plural: (n: number) => PluralCategory
  number: (n: number) => string
}

/** The message with its parameters. A missing parameter is left as `{name}`, so it shows instead of breaking the page. */
export function format(message: string, params: Params | undefined, rules: FormatRules): string {
  let out = ''
  for (const token of parse(message)) {
    if (typeof token === 'string') {
      out += token
      continue
    }
    const value = params?.[token.name]
    if (!('kind' in token)) {
      out += value === undefined ? `{${token.name}}` : typeof value === 'number' ? rules.number(value) : value
      continue
    }
    if (value === undefined) {
      out += `{${token.name}}`
      continue
    }
    if (token.kind === 'select') {
      out += format(token.options[String(value)] ?? token.options.other ?? '', params, rules)
      continue
    }
    const n = Number(value)
    const branch = token.options[`=${n}`] ?? token.options[rules.plural(n)] ?? token.options.other ?? token.options.many ?? ''
    out += format(branch.replace(/#/g, rules.number(n)), params, rules)
  }
  return out
}

/** Names of the parameters a message uses, with the plural and select variables (scripts/check-i18n.ts). */
export function paramsOf(message: string): Set<string> {
  const names = new Set<string>()
  for (const token of parse(message)) {
    if (typeof token === 'string') continue
    names.add(token.name)
    if ('kind' in token) for (const branch of Object.values(token.options)) for (const name of paramsOf(branch)) names.add(name)
  }
  return names
}

/** Ukrainian plural category of an integer, as the app has always chosen it (the former lib/plural.ts): 1 слово, 3 слова, 5 слів. */
export function ukPlural(n: number): PluralCategory {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return 'one'
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'few'
  return 'many'
}
