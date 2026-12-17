/**
 * The reader's own language (docs/PLAN-guest-and-languages.md, stage 8): the language of the interface, of the
 * MyMemory drafts and of the second OCR model. It is separate from the study language (lib/lang.ts `studyLang`) and
 * may be the same one.
 *
 * Decided once per page load, when this module is first imported (main.tsx imports it first): the per-device choice
 * `lexo.native`; else Ukrainian on a device that already used Lexo (any `lexo.*` key, or a session of the old
 * Supabase app), since the interface was Ukrainian until now; else the browser's language, English when it is none of
 * ours. The decision is saved, so it does not change on its own later. `switchNative` saves another one and reloads.
 */

export type Native = 'uk' | 'en' | 'de' | 'es'

export const NATIVES: Native[] = ['uk', 'en', 'de', 'es']

/** Each language's name in that language: a reader who cannot read the current interface still finds their own. */
export const NATIVE_NAMES: Record<Native, string> = {
  uk: 'Українська',
  en: 'English',
  de: 'Deutsch',
  es: 'Español',
}

const KEY = 'lexo.native'

export const isNative = (v: unknown): v is Native => typeof v === 'string' && (NATIVES as string[]).includes(v)

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** A device that used Lexo before languages of the interface: its keys (`lexo.*`) or the old app's session (`sb-*`). */
function usedBefore(s: Storage): boolean {
  for (let i = 0; i < s.length; i++) {
    const key = s.key(i) ?? ''
    if (key.startsWith('lexo.') || /^sb-.+-auth-token$/.test(key)) return true
  }
  return false
}

/** The first of the browser's languages that we have, by its primary subtag («de-AT» → de); English otherwise. */
export function fromBrowser(languages: readonly string[]): Native {
  for (const tag of languages) {
    const primary = tag.toLowerCase().split('-')[0]
    if (isNative(primary)) return primary
  }
  return 'en'
}

/** Whether the choice was made just now for a device without Lexo keys (lib/i18n.ts may still find old data). */
let fresh = false

function decide(): Native {
  const s = storage()
  if (!s) return 'uk'
  try {
    const saved = s.getItem(KEY)
    if (isNative(saved)) return saved
    fresh = !usedBefore(s)
    const native = fresh ? fromBrowser(typeof navigator === 'undefined' ? [] : navigator.languages ?? [navigator.language]) : 'uk'
    s.setItem(KEY, native)
    return native
  } catch {
    return 'uk'
  }
}

let current: Native = decide()

/** The reader's language of this page load. */
export const nativeLang = (): Native => current

/**
 * A device without Lexo keys may still hold a dictionary in IndexedDB (keys cleared by hand, or an app version that
 * kept none): such a device stays Ukrainian. Checked once, before the first render (lib/i18n.ts), where the browser
 * can list its databases.
 */
export async function confirmFreshDevice(): Promise<void> {
  if (!fresh || current === 'uk' || typeof indexedDB === 'undefined' || !indexedDB.databases) return
  try {
    const dbs = await indexedDB.databases()
    if (dbs.some((d) => d.name === 'lexo' || d.name?.startsWith('lexo-'))) {
      current = 'uk'
      storage()?.setItem(KEY, 'uk')
    }
  } catch {
    // the list is not available: keep the browser's language
  }
}

/** Saves another language of the interface and reloads the page. */
export function switchNative(native: Native) {
  try {
    localStorage.setItem(KEY, native)
  } catch {
    // private mode: nothing to keep, the reload shows the browser's language again
  }
  location.reload()
}
