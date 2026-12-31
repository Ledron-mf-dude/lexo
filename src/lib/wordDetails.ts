/**
 * A plain definition in the study language and an example sentence for known words (src/content/<lang>/wordDetails.json, keyed by the
 * lowercased term). Used to fill empty fields: what the user wrote is never replaced.
 */

import { dictEntry, loadLangFile } from './lang'

export type DetailsDictionary = Record<string, [definition: string, example: string]>

// One file per language (src/content/<lang>/wordDetails.json); only the study language's is loaded.
const DETAILS = import.meta.glob('../content/*/wordDetails.json', { import: 'default' })
let dictionary: Promise<DetailsDictionary> | null = null

/** ≈110 KB of text: a separate chunk, loaded only where details are offered. */
export function loadWordDetails(): Promise<DetailsDictionary> {
  dictionary ??= loadLangFile<DetailsDictionary>(DETAILS, 'wordDetails.json', {})
  return dictionary
}

export interface Fill {
  definition?: string
  example?: string
}

/** The fields a word would get: only the empty ones, only when the dictionary has something for them. */
export function fillFor(word: { term: string; definition: string | null; example: string | null }, dict: DetailsDictionary): Fill | null {
  const entry = dictEntry(dict, word.term)
  if (!entry) return null
  const fill: Fill = {}
  if (!word.definition?.trim() && entry[0]) fill.definition = entry[0]
  if (!word.example?.trim() && entry[1]) fill.example = entry[1]
  return fill.definition || fill.example ? fill : null
}
