import { t, type MessageKey } from '../i18n'
import { langConfig, studyLang } from './lang'
import type * as LangRules from './langRules'
import type { Checked, NoteKind, NounParts, Rules } from './langRules'
import { checkTyped, type FindOptions } from './text'

/**
 * The rules of lib/langRules.ts bound to the study language. English answers go through the English checks exactly
 * as before (lib/text.ts `checkTyped`), so none of the German or Spanish rules run for English, and their module is
 * not even loaded: it is a separate chunk that `main.tsx` waits for before the first render of a German or Spanish
 * page (`studyRulesReady`), so the functions here can stay synchronous.
 */

const ENGLISH = studyLang === 'en'

let R: typeof LangRules | null = null

/** The language rules, loading at startup for a language other than English; null for English (nothing to wait for). */
export const studyRulesReady: Promise<typeof LangRules> | null = ENGLISH ? null : import('./langRules').then((m) => (R = m))

/** The loaded rules; only called on German and Spanish paths, after `studyRulesReady`. */
function rulesModule(): typeof LangRules {
  if (!R) throw new Error('Lexo: language rules used before they were loaded (main.tsx waits for studyRulesReady).')
  return R
}

export const rules: Rules = {
  code: studyLang,
  folds: langConfig.answers.folds,
  ignore: langConfig.answers.ignore,
  capitals: langConfig.answers.capitals,
  articles: langConfig.articles,
}

/** The study language marks noun gender with articles (German, Spanish): words may carry `article` and `plural`. */
export const hasArticles = Boolean(langConfig.articles?.length)

/**
 * A typed term against a word. A noun with an article is expected with it (`der Tisch`) unless `article` is false,
 * as in listening, where only the word is heard; an article typed there anyway is left out of the comparison.
 */
export function checkTerm(answer: string, word: { term: string; article?: string | null }, { article = true } = {}): Checked {
  if (ENGLISH) return { result: checkTyped(answer, word.term), notes: [] }
  const { checkNoun, checkWord } = rulesModule()
  if (article && hasArticles && word.article) return checkNoun(answer, { article: word.article, term: word.term }, rules)
  const parts = answer.trim().split(/\s+/)
  const typed = parts.length > 1 && rules.articles?.includes(parts[0].toLowerCase()) ? parts.slice(1).join(' ') : answer
  return checkWord(typed, word.term, rules)
}

/** Heading of a verdict that the article decided. */
export function articleLabel(c: Checked): string | undefined {
  if (c.notes.includes('article-wrong')) return t('study.articleWrong')
  if (c.notes.includes('article-missing')) return t('study.articleMissing')
  return undefined
}

/** The message of a note in the study language, or null when the language has no remark for it. */
function noteKey(note: NoteKind): MessageKey | null {
  const de = studyLang === 'de'
  const es = studyLang === 'es'
  if (!de && !es) return null
  switch (note) {
    case 'spelling':
      return de ? 'notes.de.spelling' : 'notes.es.spelling'
    case 'case':
      return de ? 'notes.de.case' : null
    case 'article-missing':
      return 'notes.articleMissing'
    case 'article-wrong':
      return 'notes.articleWrong'
  }
}

/** Remarks for the notes of an answer, in the reader's language. */
export const notesText = (notes: NoteKind[]): string[] =>
  ENGLISH || notes.length === 0
    ? []
    : [...new Set(notes)].map(noteKey).filter((k): k is MessageKey => k !== null).map((k) => t(k))

/** `der Tisch` for a noun with an article, otherwise the term. */
export const termLabel = (w: { term: string; article?: string | null }) => (hasArticles && w.article ? `${w.article} ${w.term}` : w.term)

/** `die Tische`, or null. */
export const pluralOf = (w: { article?: string | null; plural?: string | null }) => (hasArticles && w.plural ? rulesModule().pluralLabel(w, studyLang) : null)

/** A term typed with its article («der Tisch, -e») split into the word, the article and the plural; null otherwise. */
export const splitTerm = (term: string): NounParts | null => (hasArticles ? rulesModule().splitNoun(term, rules) : null)

/** How `findInExample` finds a word of the study language in its example (English: its own default). */
export function findOptions(word: { plural?: string | null }): FindOptions {
  if (ENGLISH) return {}
  const { inflectedPattern } = rulesModule()
  return { inflect: (s) => inflectedPattern(s, studyLang), forms: word.plural ? [word.plural] : [] }
}

/** Words of a sentence with the language's plain spellings (`Strasse` for `Straße`), for comparing a dictation. */
export const foldedWords = (words: string[]): string[] => (langConfig.answers.folds ? rulesModule().foldWords(words, langConfig.answers.folds) : words)

/** A grammar answer in its compared form: case, spaces, punctuation and the language's ignored marks left out. */
export const plainAnswer = (s: string): string => rulesModule().plainForm(s, langConfig.answers.ignore)

/** A typed grammar answer against the accepted ones, a plain spelling of the language's letters allowed (`folded`). */
export const matchAnswer = (input: string, accepted: string[], form: (s: string) => string) =>
  rulesModule().matchText(input, accepted, form, langConfig.answers.folds ?? {})

/** Possible dictionary forms of a German or Spanish word (lib/textWords.ts `baseForms` for other languages). */
export const studyBaseForms = (word: string): string[] => rulesModule().baseFormsOf(word, studyLang)
