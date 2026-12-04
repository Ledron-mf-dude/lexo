import { readDevice, writeDevice } from './deviceData'
import type { Item } from './exercises'

/**
 * Personal «find the mistake» cards made from the learner's own writing: the sentence as written and as corrected.
 * Kept per language with the other device data (lib/deviceData.ts); answers are logged under the pseudo-topic `my-writing`, like any other exercise.
 */

export const MY_WRITING = 'my-writing'

export interface WritingCard {
  id: string
  wrong: string
  right: string
  why: string
  slug: string | null
  date: string
}

export function loadCards(): WritingCard[] {
  return readDevice<WritingCard[]>('writingCards') ?? []
}

function hash(text: string): string {
  let h = 5381
  for (const ch of text) h = ((h << 5) + h + ch.charCodeAt(0)) | 0
  return (h >>> 0).toString(36)
}

/** Adds cards, skipping sentences already saved. Returns how many were new. */
export function addCards(cards: Omit<WritingCard, 'id' | 'date'>[]): number {
  const saved = loadCards()
  const ids = new Set(saved.map((c) => c.id))
  const fresh = cards
    .map((c) => ({ ...c, id: `w-${hash(c.wrong)}`, date: new Date().toISOString() }))
    .filter((c) => !ids.has(c.id) && ids.add(c.id))
  if (fresh.length > 0) writeDevice('writingCards', [...fresh, ...saved].slice(0, 500))
  return fresh.length
}

export function removeCard(id: string) {
  writeDevice('writingCards', loadCards().filter((c) => c.id !== id))
}

/** The cards as quiz items («Знайди помилку» questions). */
export const cardItems = (): Item[] =>
  loadCards().map((c) => ({ slug: MY_WRITING, q: { id: c.id, type: 'fix', wrong: c.wrong, answer: [c.right], why: c.why } }))
