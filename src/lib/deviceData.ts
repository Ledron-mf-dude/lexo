import { useSyncExternalStore } from 'react'
import { studyLang } from './lang'
import { DB_NAME, get, merge, put, raw, ready, remove, subscribe } from './store/local'

/**
 * Per-language results of the learner: the placement test, reading results and writing cards. They are records of
 * the store's `device` collection (id `<lang>.<key>`), so they sync between devices (cloud pack `device-<lang>`) and
 * go into the backup file.
 *
 * Before languages they were localStorage values (the keys below), always English. On the first start after the
 * update the values are copied into the store once, with the oldest change time, so a copy already in the cloud wins;
 * the old keys are left where they are.
 */

export const LEGACY_KEYS = {
  placement: 'lexo.placement',
  reading: 'lexo.reading',
  writingCards: 'lexo.writing.cards',
} as const

export type DeviceKey = keyof typeof LEGACY_KEYS

const idOf = (key: DeviceKey) => `${studyLang}.${key}`

/** The stored value for the study language, or undefined. Pages read it after `deviceDataReady` (lazyPage waits). */
export function readDevice<T>(key: DeviceKey): T | undefined {
  return get('device', idOf(key))?.value as T | undefined
}

export function writeDevice(key: DeviceKey, value: unknown) {
  put('device', [{ id: idOf(key), lang: studyLang, key, value }])
}

export function clearDevice(key: DeviceKey) {
  remove('device', [idOf(key)])
}

/** The value for the study language, re-rendering when it changes here or arrives from another device. */
export function useDevice<T>(key: DeviceKey): T | undefined {
  return useSyncExternalStore(
    (cb) => subscribe((change) => change.collection === 'device' && cb()),
    () => readDevice<T>(key),
  )
}

const MOVED = `lexo.deviceMoved.${DB_NAME}`

/** Copies the English results of before stage 4 from localStorage into the store, once per database. */
function moveLegacy() {
  try {
    if (localStorage.getItem(MOVED)) return
    const have = new Set(raw('device').map((r) => r.id))
    const recs = []
    for (const [key, storageKey] of Object.entries(LEGACY_KEYS)) {
      const text = localStorage.getItem(storageKey)
      if (text === null || have.has(`en.${key}`)) continue
      try {
        recs.push({ id: `en.${key}`, u: 1, lang: 'en', key, value: JSON.parse(text) as unknown })
      } catch {
        // a broken value was unusable before as well
      }
    }
    // Counts as a change of this device, so a signed-in device sends it to its cloud.
    if (recs.length > 0) merge('device', recs, { local: true })
    localStorage.setItem(MOVED, '1')
  } catch {
    // storage blocked: nothing was stored there either
  }
}

let moving: Promise<void> | null = null

/** Resolves once the store has loaded and the old results have been moved into it. */
export function deviceDataReady(): Promise<void> {
  moving ??= ready().then(moveLegacy)
  return moving
}
