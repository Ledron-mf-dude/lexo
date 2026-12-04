import { useSyncExternalStore } from 'react'
import { all, ready, subscribe } from './store/local'

/**
 * Keeping a guest's data (docs/PLAN-guest-and-languages.md, §3.6). A browser may clear the data of a site that has
 * not been used for a while, unless the site's storage is persistent; and a lost phone takes the data with it.
 *
 * - Persistent storage is requested once the device holds real data (a saved word or an answer), not on first paint:
 *   Chrome grants it silently by site engagement, Firefox asks, Safari decides by itself.
 * - The hint (GuestDataHint) appears once a guest has something to lose: HINT_WORDS words or HINT_ANSWERS answers.
 */

export const HINT_WORDS = 20
export const HINT_ANSWERS = 50

/** 'unsupported': the browser has no StorageManager (older Safari, a non-secure dev address). */
export type Persistence = 'unknown' | 'persisted' | 'not-persisted' | 'unsupported'

const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined
const supported = Boolean(storage?.persist && storage.persisted)

let persistence: Persistence = supported ? 'unknown' : 'unsupported'
const listeners = new Set<() => void>()
function setPersistence(p: Persistence) {
  persistence = p
  for (const fn of listeners) fn()
}

/** Whether the browser keeps this site's data when space runs low, for React. */
export function usePersistence(): Persistence {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => persistence,
  )
}

/** Asks the browser to make the storage persistent. Returns whether it is now. */
export async function requestPersistence(): Promise<boolean> {
  if (!supported) return false
  try {
    const ok = (await storage!.persisted()) || (await storage!.persist())
    setPersistence(ok ? 'persisted' : 'not-persisted')
    return ok
  } catch {
    setPersistence('not-persisted')
    return false
  }
}

function hasData() {
  return all('words').length > 0 || all('answers').length > 0 || all('reviews').length > 0
}

if (supported) {
  void storage!
    .persisted()
    .then((p) => setPersistence(p ? 'persisted' : 'not-persisted'))
    .catch(() => setPersistence('not-persisted'))
  // The first time the device holds data (now or after a change), ask once per page load.
  let asked = false
  const maybeAsk = () => {
    if (asked || persistence === 'persisted' || !hasData()) return
    asked = true
    void requestPersistence()
  }
  void ready().then(() => {
    maybeAsk()
    const stop = subscribe(() => {
      maybeAsk()
      if (asked) stop()
    })
  })
}

// ---- the hint --------------------------------------------------------------------------------------------------

/** Words and answers (practice and exercises) on the device, recounted after each change of those collections. */
let counts = { words: 0, answers: 0 }
const countListeners = new Set<() => void>()
function recount() {
  const next = { words: all('words').length, answers: all('reviews').length + all('answers').length }
  if (next.words === counts.words && next.answers === counts.answers) return
  counts = next
  for (const fn of countListeners) fn()
}
void ready().then(() => {
  recount()
  subscribe(({ collection }) => {
    if (collection === 'words' || collection === 'reviews' || collection === 'answers') recount()
  })
})

export function useDataCounts() {
  return useSyncExternalStore(
    (cb) => {
      countListeners.add(cb)
      return () => countListeners.delete(cb)
    },
    () => counts,
  )
}

/** The guest has enough on the device to be worth protecting. */
export const worthKeeping = (c: { words: number; answers: number }) => c.words >= HINT_WORDS || c.answers >= HINT_ANSWERS

const DISMISSED = 'lexo.guestHint'
const BACKUP_AT = 'lexo.backupAt'

function readNumber(key: string): number | null {
  try {
    const v = Number(localStorage.getItem(key))
    return Number.isFinite(v) && v > 0 ? v : null
  } catch {
    return null
  }
}

function writeNumber(key: string, v: number) {
  try {
    localStorage.setItem(key, String(v))
  } catch {
    /* not remembered: the hint may come back next time */
  }
}

let dismissed = readNumber(DISMISSED) !== null
let backupAt = readNumber(BACKUP_AT)
const hintListeners = new Set<() => void>()
const hintSnapshot = () => `${dismissed}|${backupAt}`

export function useHintState(): { dismissed: boolean; backupAt: number | null } {
  useSyncExternalStore(
    (cb) => {
      hintListeners.add(cb)
      return () => hintListeners.delete(cb)
    },
    hintSnapshot,
  )
  return { dismissed, backupAt }
}

/** «Не зараз»: the hint stays hidden on this device. */
export function dismissHint() {
  dismissed = true
  writeNumber(DISMISSED, Date.now())
  for (const fn of hintListeners) fn()
}

/** A backup file was saved: the backup advice can rest for a while. */
export function noteBackup() {
  backupAt = Date.now()
  writeNumber(BACKUP_AT, backupAt)
  for (const fn of hintListeners) fn()
}
