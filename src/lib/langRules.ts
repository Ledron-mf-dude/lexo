/**
 * Language rules that need no browser (docs/PLAN-guest-and-languages.md, §4.3): how typed answers are compared in
 * German and Spanish, nouns with their article and plural, and the endings that find a word in a sentence or a
 * text. Pure: no browser or Vite APIs, so it can be checked in Node (`node file.ts`). lib/study.ts binds it to the
 * study language; English keeps its own rules (lib/text.ts, lib/content/questions.ts, lib/textWords.ts).
 */

import { levenshtein, normalize, type TypedResult } from './text.ts'

/** The part of a language's configuration (lib/lang.ts) these rules read. */
export interface Rules {
  code: string
  /** Letters that may be typed plainly with a remark: `ä` → `ae`. */
  folds?: Record<string, string>
  /** Characters left out of answers altogether (Spanish `¿ ¡`). */
  ignore?: string
  /** Nouns are written with a capital letter (German): a lowercase one is right with a remark. */
  capitals?: boolean
  /** Articles that mark noun gender: `der die das`. */
  articles?: string[]
}

/** Why a right answer got a remark, or what a near miss lacked. */
export type NoteKind = 'spelling' | 'case' | 'article-missing' | 'article-wrong'

export interface Checked {
  result: TypedResult
  notes: NoteKind[]
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Letters replaced by their plain spelling (the text is lowercased already): `straße` → `strasse`. */
export function fold(s: string, folds?: Record<string, string>): string {
  if (!folds) return s
  let out = ''
  for (const ch of s) out += folds[ch] ?? ch
  return out
}

/** Comparison form of a word or phrase: lowercase, one space, no sentence punctuation or ignored marks. */
function wordForm(s: string, rules: Rules): string {
  let t = s.normalize('NFC')
  if (rules.ignore) t = t.replace(new RegExp(`[${escapeRe(rules.ignore)}]`, 'g'), ' ')
  return normalize(t.replace(/[.,!?;:"«»„“”]/g, ' '))
}

/** A word of `expected` starts with a capital letter that the same word of `answer` lacks (`tisch` for `Tisch`). */
function lostCapital(answer: string, expected: string): boolean {
  const a = answer.trim().split(/\s+/)
  const e = expected.trim().split(/\s+/)
  if (a.length !== e.length) return false
  return e.some((w, i) => /^\p{Lu}/u.test(w) && /^\p{Ll}/u.test(a[i]))
}

/**
 * A typed word or phrase against the expected one. Exact (case aside) is right; equal once the language's letters are
 * folded (`Strasse` for `Straße`, `nino` for `niño`) is right with a remark; a slip or two in a longer word is «almost».
 */
export function checkWord(answer: string, expected: string, rules: Rules): Checked {
  const a = wordForm(answer, rules)
  const e = wordForm(expected, rules)
  const notes: NoteKind[] = []
  if (a === '') return { result: 'wrong', notes }
  if (rules.capitals && lostCapital(answer, expected)) notes.push('case')
  if (a === e) return { result: notes.length > 0 ? 'note' : 'exact', notes }
  const fa = fold(a, rules.folds)
  const fe = fold(e, rules.folds)
  if (fa === fe) return { result: 'note', notes: ['spelling', ...notes] }
  const allowed = fe.length >= 10 ? 2 : fe.length >= 5 ? 1 : 0
  return { result: allowed > 0 && levenshtein(fa, fe) <= allowed ? 'typo' : 'wrong', notes: [] }
}

/**
 * A noun typed with its article (`der Tisch`). The article is part of the word to learn: without it the answer is
 * «almost» (the word itself was right), with another article it is wrong.
 */
export function checkNoun(answer: string, noun: { article: string; term: string }, rules: Rules): Checked {
  const words = answer.trim().split(/\s+/)
  const first = words[0]?.toLowerCase() ?? ''
  const given = words.length > 1 && rules.articles?.includes(first) ? first : null
  const base = checkWord(given ? words.slice(1).join(' ') : answer, noun.term, rules)
  if (base.result === 'wrong') return base
  if (given === null) return { result: 'typo', notes: [...base.notes, 'article-missing'] }
  if (given !== noun.article.toLowerCase()) return { result: 'wrong', notes: ['article-wrong'] }
  return base
}

/** Comparison form of a sentence for languages without contractions: case, punctuation and ignored marks aside. */
export function plainForm(s: string, ignore?: string): string {
  let t = s.normalize('NFC')
  if (ignore) t = t.replace(new RegExp(`[${escapeRe(ignore)}]`, 'g'), ' ')
  return normalize(t.replace(/[.,!?;:]/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
}

export interface TextMatch {
  correct: boolean
  /** Right only once letters are folded: «правильно із зауваженням». */
  folded: boolean
  /** The accepted answer that matched, spelled properly. */
  matched?: string
}

/** A typed grammar answer against the accepted ones, compared through `form`; folded letters count with a remark. */
export function matchText(input: string, accepted: string[], form: (s: string) => string, folds?: Record<string, string>): TextMatch {
  const a = form(input)
  if (a === '') return { correct: false, folded: false }
  const exact = accepted.find((x) => form(x) === a)
  if (exact !== undefined) return { correct: true, folded: false, matched: exact }
  if (!folds) return { correct: false, folded: false }
  const fa = fold(a, folds)
  const near = accepted.find((x) => fold(form(x), folds) === fa)
  return near !== undefined ? { correct: true, folded: true, matched: near } : { correct: false, folded: false }
}

/** Words of a sentence for dictation, folded: so «Strasse» and «Straße» are the same word there. */
export const foldWords = (words: string[], folds?: Record<string, string>) => words.map((w) => fold(w, folds))

const NOTE_TEXT: Record<string, Partial<Record<NoteKind, string>>> = {
  de: {
    spelling: 'ae, oe, ue і ss замість ä, ö, ü і ß зараховуються, але так пишуть лише без потрібних клавіш.',
    case: 'Іменники (і початок речення) в німецькій пишуться з великої літери.',
    'article-missing': 'Іменник вчимо разом з артиклем: від нього залежить рід.',
    'article-wrong': 'Слово правильне, але рід інший.',
  },
  es: {
    spelling: 'Без знака наголосу (á, é, í, ó, ú) чи ü теж зараховано, але слово пишеться з ним.',
    'article-missing': 'Іменник вчимо разом з артиклем: від нього залежить рід.',
    'article-wrong': 'Слово правильне, але рід інший.',
  },
}

/** Ukrainian remarks for the notes of an answer. */
export function noteText(notes: NoteKind[], lang: string): string[] {
  return [...new Set(notes)].map((n) => NOTE_TEXT[lang]?.[n] ?? '').filter(Boolean)
}

// ---- nouns ------------------------------------------------------------------------------------------------------

/** The article of the plural: German `die`, Spanish `los` / `las`. */
export function pluralArticle(lang: string, article: string | null | undefined): string {
  if (lang === 'de') return 'die'
  if (lang === 'es') return article === 'la' ? 'las' : article === 'el' ? 'los' : ''
  return ''
}

/** `der Tisch`; a word without an article as it is. */
export const nounLabel = (w: { term: string; article?: string | null }) => (w.article ? `${w.article} ${w.term}` : w.term)

/** `die Tische`, or null when the plural is unknown. */
export function pluralLabel(w: { article?: string | null; plural?: string | null }, lang: string): string | null {
  if (!w.plural) return null
  const art = pluralArticle(lang, w.article)
  return art ? `${art} ${w.plural}` : w.plural
}

const UMLAUT: Record<string, string> = { a: 'ä', o: 'ö', u: 'ü', A: 'Ä', O: 'Ö', U: 'Ü' }

/** The German plural umlaut on the last stem vowel: Apfel → Äpfel, Haus → Häus(er), Saal → Säl(e). */
export function umlaut(word: string): string {
  let i = -1
  for (let k = word.length - 1; k >= 0; k--)
    if ('aouAOU'.includes(word[k])) {
      i = k
      break
    }
  if (i < 0) return word
  const prev = word[i - 1] ?? ''
  if ('uU'.includes(word[i]) && 'aA'.includes(prev)) return word.slice(0, i - 1) + (prev === 'A' ? 'Äu' : 'äu') + word.slice(i + 1)
  if (word[i].toLowerCase() === prev.toLowerCase() && 'aoAO'.includes(prev)) return word.slice(0, i - 1) + UMLAUT[prev] + word.slice(i + 1)
  return word.slice(0, i) + UMLAUT[word[i]] + word.slice(i + 1)
}

/**
 * A German plural from the short notation of dictionaries and word lists: `-e` (Tische), `¨-e` or `-¨e` (Hände),
 * `¨` (Äpfel), `-` (Mädchen), `-(e)n`, or a whole form. Null when the notation is not one of these.
 */
export function germanPlural(term: string, spec: string): string | null {
  const s = spec.trim().replace(/^Pl(?:ural)?\.?:?\s*/i, '')
  if (!s) return null
  if (/^kein/i.test(s) || /^nur\s*Sg/i.test(s)) return null
  if (/^(?:die\s+)?\p{Lu}[\p{L}-]*$/u.test(s)) return s.replace(/^die\s+/, '')
  if (/^[-–—]$/.test(s)) return term
  const withUmlaut = /[¨"^]/.test(s)
  let ending = s.replace(/[-–—¨"^\s]/g, '')
  if (/^\(e\)[ns]$/.test(ending)) ending = term.endsWith('e') ? ending.slice(3) : 'e' + ending.slice(3)
  if (!/^\p{Ll}{0,4}$/u.test(ending)) return null
  if (!withUmlaut && ending === '') return null
  return (withUmlaut ? umlaut(term) : term) + ending
}

export interface NounParts {
  term: string
  article: string | null
  plural: string | null
}

/**
 * A noun written with its article, as word lists and learners write it: «der Tisch», «der Tisch, -e», «die Hand, ¨-e»,
 * «der Tisch (die Tische)», «Tisch, der», «el niño», «la canción, las canciones». Null when `raw` is not one noun with
 * an article of the language (a phrase, a sentence, a German word in lowercase after `der`), so it is saved as typed.
 */
export function splitNoun(raw: string, rules: Rules): NounParts | null {
  const articles = rules.articles
  if (!articles?.length) return null
  const s = raw.trim().replace(/\s+/g, ' ')
  const de = rules.code === 'de'
  const word = de ? /^\p{Lu}[\p{L}-]*$/u : /^\p{L}[\p{L}-]*$/u
  const pluralArticles = de ? ['die'] : ['los', 'las']

  // «Tisch, der»: the article after the word, as in many German dictionaries.
  const after = s.match(/^([\p{L}-]+),\s*(\p{L}+)$/u)
  if (after && articles.includes(after[2].toLowerCase()) && word.test(after[1])) return { term: after[1], article: after[2].toLowerCase(), plural: null }

  const m = s.match(/^(\p{L}+)\s+([^,(]+?)\s*(?:[,(]\s*(.*?)\s*\)?)?$/u)
  if (!m || !articles.includes(m[1].toLowerCase())) return null
  const term = m[2]
  if (!word.test(term)) return null
  let plural: string | null = null
  const tail = (m[3] ?? '').replace(/[()]/g, '').trim()
  if (tail) {
    const full = tail.match(/^(\p{L}+)\s+(\p{L}[\p{L}-]*)$/u)
    if (full && pluralArticles.includes(full[1].toLowerCase())) plural = full[2]
    else if (de) plural = germanPlural(term, tail)
    else if (/^\p{L}+$/u.test(tail)) plural = tail
  }
  return { term, article: m[1].toLowerCase(), plural }
}

// ---- Wiktionary headwords (lib/wiktionaryParse.ts) --------------------------------------------------------------

const VOWEL = 'aeiouäöüy'

/** The default German plural of Wiktionary's `de-noun` (Template:de-ndecl, «Default genitive and plural algorithms»). */
export function defaultGermanPlural(lemma: string, gender: string, weak: boolean): string {
  const l = lemma
  if (/nis$/.test(l)) return l + 'se'
  if (gender === 'f' || weak) {
    if (l.endsWith('e')) return l + 'n'
    if (new RegExp(`[^${VOWEL}]in$`).test(l)) return l + 'nen'
    return l + 'en'
  }
  if (l.endsWith('e')) return l + 'n'
  if (gender === 'n' && /lein$/.test(l)) return l
  if (gender === 'n' && /um$/.test(l)) return l.slice(0, -2) + 'en'
  if (/mus$/.test(l)) return l.slice(0, -3) + 'men'
  if (new RegExp(`[^${VOWEL}]us$`).test(l)) return l + 'se'
  if (/(?:el|em|en|er)$/.test(l) && !/(?:ee|ie)[lmnr]$/.test(l)) return l
  return l + 'e'
}

/** A Spanish plural by the regular rules, or null where they are not safe to apply (examen → exámenes, lunes, sofá). */
export function spanishPlural(lemma: string): string | null {
  const l = lemma
  if (/[aeiou]$/.test(l)) return l + 's'
  if (/z$/.test(l)) return l.slice(0, -1) + 'ces'
  const stressed = l.match(/^(.*)([áéíóú])([ns])$/)
  if (stressed) return stressed[1] + ({ á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' } as Record<string, string>)[stressed[2]] + stressed[3] + 'es'
  if (/[lrdj]$/.test(l) || /[aeiou]y$/.test(l)) return l + 'es'
  return null
}

// ---- endings: a word inside a sentence or a text ----------------------------------------------------------------

const ES_AR = 'o|as|a|amos|áis|ais|an|é|aste|ó|asteis|aron|aba|abas|ábamos|abamos|abais|aban|ando|ado|ada|ados|adas|ar|e|es|en|emos|éis|ará|arás|aremos|arán|aría|arías|aríamos|arían'
const ES_ER = 'o|es|e|emos|éis|en|imos|ís|í|iste|ió|isteis|ieron|ía|ías|íamos|ían|iendo|ido|ida|idos|idas|er|ir|a|as|amos|an|erá|irá|erán|irán|ería|iría'
const DE_VERB = 'e|en|end|er|es|est|et|st|t|te|ten|test|tet'
const DE_NOUN_ADJ = 'e|em|en|er|es|n|ns|s|ern|st|ste|sten|ster|stes'

/** A regex source for a first word with its usual German or Spanish endings (lib/text.ts `findInExample`). */
export function inflectedPattern(token: string, lang: string): string {
  const t = token.toLowerCase()
  if (t.length <= 3) return escapeRe(t)
  if (lang === 'de') {
    if (/[^e]en$/.test(t) && t.length >= 5) return `(?:ge)?${escapeRe(t.slice(0, -2))}(?:${DE_VERB})?`
    if (/e[lr]n$/.test(t)) return `(?:ge)?${escapeRe(t.slice(0, -1))}(?:n|st|t|te|ten|test|tet)?`
    const stem = t.endsWith('e') ? t.slice(0, -1) : t
    return `${escapeRe(stem)}(?:${DE_NOUN_ADJ})?`
  }
  if (lang === 'es') {
    if (/ar$/.test(t)) return `${escapeRe(t.slice(0, -2))}(?:${ES_AR})`
    if (/[ei]r$/.test(t)) return `${escapeRe(t.slice(0, -2))}(?:${ES_ER})`
    if (/ión$/.test(t)) return `${escapeRe(t.slice(0, -2))}(?:ón|ones)`
    if (/o$/.test(t)) return `${escapeRe(t.slice(0, -1))}(?:o|a|os|as)`
    if (/z$/.test(t)) return `${escapeRe(t.slice(0, -1))}(?:z|ces)`
    if (/[aeiouáéíóú]$/.test(t)) return `${escapeRe(t)}s?`
    return `${escapeRe(t)}(?:es)?`
  }
  return escapeRe(t)
}

const ES_ENDINGS = [...new Set([...ES_AR.split('|'), ...ES_ER.split('|')])].filter((e) => e !== 'ar' && e !== 'er' && e !== 'ir').sort((a, b) => b.length - a.length)

/**
 * Possible dictionary forms of a German or Spanish word in a text, the word itself first. Only forms found in the
 * user's dictionary are used (lib/textWords.ts), so a wrong guess just finds nothing.
 */
export function baseFormsOf(word: string, lang: string): string[] {
  const w = word.toLowerCase().replace(/’/g, "'")
  const out = [w]
  const add = (s: string) => s.length >= 2 && out.push(s)
  if (lang === 'de') {
    for (const end of ['ern', 'en', 'em', 'er', 'es', 'e', 'n', 's']) if (w.endsWith(end) && w.length > end.length + 2) add(w.slice(0, -end.length))
    // Verb forms back to the infinitive: machst, macht, machte, machten, gemacht → machen.
    for (const end of ['test', 'ten', 'tet', 'te', 'st', 't', 'e', 'en']) if (w.endsWith(end) && w.length > end.length + 2) add(w.slice(0, -end.length) + 'en')
    if (/^ge.+t$/.test(w) && w.length > 5) add(w.slice(2, -1) + 'en')
    if (w.endsWith('e')) add(w + 'n')
  } else if (lang === 'es') {
    if (w.endsWith('iones')) add(w.slice(0, -5) + 'ión')
    if (w.endsWith('ces')) add(w.slice(0, -3) + 'z')
    if (w.endsWith('es')) add(w.slice(0, -2))
    if (w.endsWith('s')) add(w.slice(0, -1))
    if (/as?$/.test(w)) add(w.replace(/as?$/, 'o'))
    for (const end of ES_ENDINGS)
      if (w.endsWith(end) && w.length > end.length + 1) {
        const stem = w.slice(0, -end.length)
        add(stem + 'ar')
        add(stem + 'er')
        add(stem + 'ir')
      }
  }
  return [...new Set(out)]
}

// Function words: shown dimmed in a pasted text, since nobody learns «der» or «el» from it.
const STOP: Record<string, string> = {
  de:
    'der die das den dem des ein eine einen einem einer eines und oder aber denn wenn weil dass als wie zu zum zur im ins in am an auf aus bei mit nach von vom vor für über unter durch um ' +
    'ich du er sie es wir ihr mich dich sich mir dir uns euch ihn ihm ihnen mein meine dein deine sein seine ihre unser unsere ' +
    'ist bin bist sind seid war waren hat habe hast haben hatte wird werden nicht kein keine ja nein auch noch schon nur sehr so da dann hier dort was wer wo',
  es:
    'el la los las un una unos unas lo y e o u pero si porque que como de del al a en con por para sin sobre entre hasta desde ' +
    'yo tú él ella usted nosotros vosotros ellos ellas ustedes me te se nos os le les mi tu su mis tus sus ' +
    'es son soy eres somos está están estoy era fue ha he has han hay no sí muy más ya también aquí allí qué quién dónde cuándo',
}

export function stopwordsOf(lang: string): string[] {
  return STOP[lang]?.split(' ') ?? []
}
