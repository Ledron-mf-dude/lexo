/**
 * Draft translations into the reader's language (lib/native.ts) from MyMemory (free, no key, about 5000 characters a
 * day per address). Only the chosen word or phrase is sent, never the pasted text around it. The result is a
 * suggestion the user checks. A reader who studies their own language gets no drafts (`canDraft`).
 */

import { langConfig } from './lang'
import { nativeLang } from './native'

const cache = new Map<string, Promise<string[]>>()

/** MyMemory's code of the reader's language: `uk`, `en`, `de`, `es`. */
const target = () => nativeLang()

/** Whether drafts exist at all: not when the study language is the reader's own (nothing to translate). */
export const canDraft = () => langConfig.translate !== target()

const tidy = (s: string, source: string) => {
  // "(трішки збентежено)" -> "трішки збентежено": translation memories wrap notes and stage directions in brackets.
  const t = s
    .replace(/[()[\]]/g, '')
    .replace(/[.!?:;\s]+$/, '')
    .trim()
  // "Розгорнути" for "deploy": a lowercase word gets a lowercase translation (German nouns keep their capital).
  return source === source.toLowerCase() && t.length > 0 && !/\s/.test(source) && target() !== 'de' ? t[0].toLowerCase() + t.slice(1) : t
}

/**
 * A draft that is not a translation: for Ukrainian, anything with a Latin word in it (the source sent back, or
 * English left in); for a reader of a Latin-script language, the source text sent back unchanged.
 */
const untranslated = (draft: string, source: string) =>
  target() === 'uk' ? /[A-Za-z]{3}/.test(draft) : draft.toLowerCase() === source.trim().toLowerCase()

async function fetchDrafts(text: string): Promise<string[]> {
  const res = await fetch(`https://api.mymemory.translated.net/get?langpair=${langConfig.translate}|${target()}&q=${encodeURIComponent(text)}`)
  if (!res.ok) throw new Error(`MyMemory: ${res.status}`)
  const json = (await res.json()) as {
    responseData?: { translatedText?: string }
    matches?: { translation: string; quality: number | string }[]
  }
  const main = json.responseData?.translatedText ?? ''
  // Alternatives from the translation memory: short ones only (a whole sentence is a usage, not a translation).
  const alternatives = (json.matches ?? []).filter((m) => Number(m.quality) > 0 && m.translation.split(' ').length <= 4).map((m) => m.translation)
  const all = [main, ...alternatives].map((t) => tidy(t, text)).filter((t) => t && !untranslated(t, text))
  return [...new Map(all.map((t) => [t.toLowerCase(), t])).values()].slice(0, 4)
}

/** Up to four draft translations, best first; empty when nothing usable came back or there is nothing to translate. */
export function draftTranslations(text: string): Promise<string[]> {
  if (!canDraft()) return Promise.resolve([])
  const key = text.trim().toLowerCase()
  let hit = cache.get(key)
  if (!hit) {
    hit = fetchDrafts(text.trim())
    hit.catch(() => cache.delete(key))
    cache.set(key, hit)
  }
  return hit
}
