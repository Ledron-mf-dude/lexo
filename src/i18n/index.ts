import { confirmFreshDevice, nativeLang, type Native } from '../lib/native'
import { format, ukPlural, type Params, type PluralCategory } from './format'
import type uk from './uk'

/**
 * The interface in the reader's language (docs/I18N.md). Every interface text is a key of the catalogs: `uk.ts` is the
 * source (its keys are the type `MessageKey`), every other language is one file with the same keys. The catalog of
 * the reader's language is a chunk of its own, loaded before the first render (`i18nReady`, awaited in main.tsx), so
 * `t()` stays synchronous. A language without a catalog yet shows English.
 */

export type MessageKey = keyof typeof uk
export type Catalog = Record<MessageKey, string>
export type { Params }

/** The catalogs. Adding a language of the interface: its file (a copy of en.ts, translated) and one line here. */
const CATALOGS: Partial<Record<Native, () => Promise<{ default: Catalog }>>> = {
  uk: () => import('./uk'),
  en: () => import('./en'),
  de: () => import('./de'),
  es: () => import('./es'),
}

/** BCP-47 locale of dates and numbers per language of the interface. */
const LOCALES: Record<Native, string> = { uk: 'uk-UA', en: 'en-GB', de: 'de-DE', es: 'es-ES' }

/** Languages that have a catalog: the interface can be shown in them. */
export const hasCatalog = (lang: Native) => Boolean(CATALOGS[lang])

let ui: Native = 'uk'
let messages: Catalog | null = null

/** Loads the catalog of the reader's language; main.tsx renders after it. */
export const i18nReady: Promise<void> = (async () => {
  await confirmFreshDevice()
  const native = nativeLang()
  ui = CATALOGS[native] ? native : 'en'
  messages = (await CATALOGS[ui]!()).default
  if (typeof document !== 'undefined') document.documentElement.lang = ui
})()

/** The language the interface is shown in: the reader's language, or English while it has no catalog. */
export const uiLang = (): Native => ui

/** Locale of dates, numbers and sorting: `uk-UA`, `en-GB`… */
export const locale = () => LOCALES[ui]

let pluralRules: Intl.PluralRules | null = null

function pluralOf(n: number): PluralCategory {
  // Ukrainian keeps the app's old rule (format.ts `ukPlural`); other languages follow the browser's CLDR rules.
  if (ui === 'uk') return ukPlural(n)
  pluralRules ??= new Intl.PluralRules(locale())
  return pluralRules.select(n) as PluralCategory
}

let numbers: Intl.NumberFormat | null = null

/** A number as the interface writes it. Ukrainian keeps the plain digits it always showed (1000, not «1 000»). */
export function fmtNumber(n: number): string {
  if (ui === 'uk') return String(n)
  numbers ??= new Intl.NumberFormat(locale())
  return numbers.format(n)
}

const rules = { plural: pluralOf, number: fmtNumber }

/**
 * The text of a key with its parameters: `t('words.count', { n: 5 })`. Never call it at module level of a module the
 * first render imports: the catalog is not loaded yet then.
 */
export function t(key: MessageKey, params?: Params): string {
  if (!messages) {
    if (import.meta.env?.DEV) throw new Error(`Lexo: t('${key}') before the catalog loaded (call t() inside functions, not at module level)`)
    return key
  }
  const message = messages[key]
  if (message === undefined) {
    if (import.meta.env?.DEV) console.warn(`Lexo: no message «${key}» in the ${ui} catalog`)
    return key
  }
  return params || message.includes('{') ? format(message, params, rules) : message
}

/** A date in the interface's locale: `fmtDate(d, { day: 'numeric', month: 'long' })`. */
export const fmtDate = (d: Date | number, options: Intl.DateTimeFormatOptions) => new Date(d).toLocaleDateString(locale(), options)

/** A time of day in the interface's locale. */
export const fmtTime = (d: Date | number, options: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' }) =>
  new Date(d).toLocaleTimeString(locale(), options)

/** Compares texts for sorting in the interface's language. */
export const compareText = (a: string, b: string) => a.localeCompare(b, ui)
