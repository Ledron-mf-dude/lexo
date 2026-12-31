import { contentLangs, contentSections } from 'virtual:lexo/packs'
import { getAccent } from './accent'
import { LETTER_FOLDS, NOUN_ARTICLES } from './content/folds'

/**
 * Study languages (docs/PLAN-guest-and-languages.md, §4). Everything language-specific the app needs is here, so
 * adding a language is mostly a folder of content (`src/content/<lang>/`) plus an entry in LANGS.
 *
 * One study language per page load: it is decided here, before the router starts, from the address (`#/de/grammar/…`)
 * or the per-device choice (`lexo.lang`), and switching it reloads the page (`switchLang`). So the content of one
 * language is loaded (lib/langContent.ts) and `studyLang` never changes while the page is open.
 */

export type Lang = 'en' | 'de' | 'es'

/** How typed answers are compared beyond case, spaces and punctuation (lib/exercises.ts `isCorrectText`). */
export interface AnswerRules {
  /** English contractions count as their full forms (`don't` = `do not`), see `canon` in lib/content/questions.ts. */
  contractions: boolean
  /** Letters that may be typed in a plain form, with the note «правильно із зауваженням» (stage 5): `ä` → `ae`. */
  folds?: Record<string, string>
  /** Characters ignored in answers (Spanish `¿ ¡`). */
  ignore?: string
  /** Nouns are capitalised (German): a typed word that lost a capital is right with a remark. */
  capitals?: boolean
}

export interface LangConfig {
  code: Lang
  // The language's name and its forms in sentences are messages of the catalogs (src/i18n): `t('lang.name', { lang })`,
  // and a sentence that needs another form selects it by `{lang, select, en {…} de {…} es {…} other {…}}`.
  /** BCP-47 codes of the browser voice, preferred first. English follows `lib/accent.ts` (`speechCodes`). */
  speech: string[]
  /** BCP-47 code of speech recognition, also the language of an utterance when no voice of the language is found. */
  recognition: string
  /** LanguageTool `language`. */
  languageTool: string
  /** MyMemory source language (`langpair=<translate>|<reader's language>`). */
  translate: string
  /** Tesseract model, read together with the model of the reader's language (lib/ocr.ts). */
  ocr: string
  /** Wiktionary section heading of the language: `==English==`. */
  wiktionary: string
  /** Letters the language needs that a Ukrainian or English keyboard lacks: the character bar above inputs (stage 5). */
  chars: string[]
  /** Articles that mark noun gender, when the language has them: `der die das` (stage 5). */
  articles?: string[]
  answers: AnswerRules
  /** Examples of the short «X or Y» topics for the hint of their chip on the Grammar page. */
  shortsExamples: [string, string][]
  /**
   * Features with English-only rules today. Off means hidden, not run with English rules:
   * - `accent`: the British / American choice (voice, transcription, spelling check);
   * - `verbDrills`: «На моїх словах» (lib/sentenceDrills.ts, lib/irregularVerbs.ts);
   * - `writing`: the writing coach (LanguageTool rules mapped to articles);
   * - `morphology`: English endings and irregular forms for finding words in a text and suggesting tags.
   */
  features: { accent: boolean; verbDrills: boolean; writing: boolean; morphology: boolean }
}

export const LANGS: Record<Lang, LangConfig> = {
  en: {
    code: 'en',
    speech: ['en-GB', 'en-US'],
    recognition: 'en-US',
    languageTool: 'en-GB',
    translate: 'en',
    ocr: 'eng',
    wiktionary: 'English',
    chars: [],
    answers: { contractions: true },
    shortsExamples: [['say', 'tell'], ['lie', 'lay'], ['until', 'by']],
    features: { accent: true, verbDrills: true, writing: true, morphology: true },
  },
  de: {
    code: 'de',
    speech: ['de-DE', 'de-AT', 'de-CH'],
    recognition: 'de-DE',
    languageTool: 'de-DE',
    translate: 'de',
    ocr: 'deu',
    wiktionary: 'German',
    chars: ['ä', 'ö', 'ü', 'ß'],
    articles: NOUN_ARTICLES.de,
    answers: { contractions: false, folds: LETTER_FOLDS.de, capitals: true },
    shortsExamples: [['kennen', 'wissen'], ['nach', 'in'], ['viel', 'viele']],
    features: { accent: false, verbDrills: false, writing: false, morphology: false },
  },
  es: {
    code: 'es',
    speech: ['es-ES', 'es-MX', 'es-US'],
    recognition: 'es-ES',
    languageTool: 'es',
    translate: 'es',
    ocr: 'spa',
    wiktionary: 'Spanish',
    chars: ['á', 'é', 'í', 'ó', 'ú', 'ñ', 'ü', '¿', '¡'],
    articles: NOUN_ARTICLES.es,
    answers: { contractions: false, folds: LETTER_FOLDS.es, ignore: '¿¡' },
    shortsExamples: [['ser', 'estar'], ['por', 'para'], ['saber', 'conocer']],
    features: { accent: false, verbDrills: false, writing: false, morphology: false },
  },
}

const isLang = (v: unknown): v is Lang => typeof v === 'string' && Object.hasOwn(LANGS, v)

/** Languages that have content in this build (a folder in src/content), in the order of LANGS. Only these are offered. */
export const availableLangs: Lang[] = (Object.keys(LANGS) as Lang[]).filter((l) => contentLangs.includes(l))

const hasContent = (v: unknown): v is Lang => isLang(v) && availableLangs.includes(v)

const PREF = 'lexo.lang'

function readPref(): string | null {
  try {
    return localStorage.getItem(PREF)
  } catch {
    return null
  }
}

function savePref(lang: Lang) {
  try {
    localStorage.setItem(PREF, lang)
  } catch {
    // private mode: the choice lasts while the page is open
  }
}

/** Addresses of content pages before languages: `#/grammar/…` and `#/reading/…` were English. */
const OLD_CONTENT = /^#\/(grammar|reading)(?=[/?]|$)/
const LANG_PREFIX = /^#\/([a-z]{2})(?=[/?]|$)/

function decide(): Lang {
  if (typeof location === 'undefined') return 'en'
  // An old bookmark or PWA link: the same page under /en, without a reload or a history entry.
  if (OLD_CONTENT.test(location.hash)) {
    history.replaceState(history.state, '', location.href.replace('#/', '#/en/'))
    savePref('en')
    return 'en'
  }
  // A content address names its language; opening it makes that the study language.
  const inUrl = location.hash.match(LANG_PREFIX)?.[1]
  if (hasContent(inUrl)) {
    if (readPref() !== inUrl) savePref(inUrl)
    return inUrl
  }
  const saved = readPref()
  return hasContent(saved) ? saved : 'en'
}

/** The study language of this page load. */
export const studyLang: Lang = decide()

export const langConfig: LangConfig = LANGS[studyLang]

/**
 * Whether the study language has grammar articles / reading texts yet. A language may start with vocabulary only
 * (German and Spanish in stage 5): the sections are then left out of the navigation, and their addresses show «скоро».
 */
export const hasGrammar = (contentSections[studyLang]?.grammar ?? 0) > 0
export const hasReading = (contentSections[studyLang]?.reading ?? 0) > 0

/** Makes another language the study language and reloads the page into `path` (a route such as `/de/grammar`). */
export function switchLang(lang: Lang, path = '/practice') {
  savePref(lang)
  location.hash = path
  location.reload()
}

/** A content route of the study language: `lp('/grammar/articles')` → `/en/grammar/articles`. */
export const lp = (path: string) => `/${studyLang}${path}`

/**
 * A per-device key for data that belongs to one language. English keeps the key it had before languages existed,
 * so nothing stored earlier is lost: `langKey('lexo.grammarOpen')` → `lexo.grammarOpen`, for German `lexo.grammarOpen.de`.
 */
export const langKey = (key: string, lang: Lang = studyLang) => (lang === 'en' ? key : `${key}.${lang}`)

/**
 * A per-language content file from an `import.meta.glob` map of `../content/<every lang>/<file>`: the study language's copy, or `fallback` when the language has none yet (lib/tagTaxonomy.ts, lib/wordDetails.ts, lib/wordLevels.ts).
 */
export function loadLangFile<T>(files: Record<string, () => Promise<unknown>>, file: string, fallback: T): Promise<T> {
  const load = files[`../content/${studyLang}/${file}`]
  return load ? (load() as Promise<T>) : Promise.resolve(fallback)
}

const OTHER_ARTICLES = new Set(['ein', 'eine', 'los', 'las', 'un', 'una'])

/**
 * The entry of a built-in dictionary (topics, details, levels) for a term: by the lowercased term, and for a noun typed
 * with its article or plural («der Bahnhof», «Tisch, -e», «la canción, las canciones») by the noun alone.
 */
export function dictEntry<T>(dict: Record<string, T> | null | undefined, term: string): T | undefined {
  if (!dict) return undefined
  const key = term.trim().toLowerCase()
  if (key in dict) return dict[key]
  const articles = langConfig.articles
  if (!articles) return undefined
  const [first, ...rest] = key.split(',')[0].trim().split(/\s+/)
  const noun = rest.length === 1 && (articles.includes(first) || OTHER_ARTICLES.has(first)) ? rest[0] : rest.length === 0 && key.includes(',') ? first : ''
  return noun && noun in dict ? dict[noun] : undefined
}

/** Voice and recognition codes in order of preference; English puts the chosen accent first. */
export function speechCodes(): string[] {
  if (!langConfig.features.accent) return langConfig.speech
  return getAccent() === 'US' ? ['en-US', 'en-GB'] : ['en-GB', 'en-US']
}

/** LanguageTool `language` (English: the chosen accent's variant). */
export const languageToolCode = () => (langConfig.features.accent ? speechCodes()[0] : langConfig.languageTool)
