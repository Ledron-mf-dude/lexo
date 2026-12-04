import { noteBackup } from './dataGuard'
import { BackupError, DEVICE_KEYS, makeBackup, newerThanDevice, parseBackup } from './store/backup'
import { COLLECTIONS, flush, merge, raw, ready, SCHEMA_VERSION, type Collection } from './store/local'
import { syncSoon } from './store/sync'
import { downloadText } from './wordsExport'

/** Saves every record of the device (tombstones included) and the per-device results as one JSON file. */
export async function exportBackup() {
  await ready()
  const collections = Object.fromEntries(COLLECTIONS.map((c) => [c, raw(c)])) as Parameters<typeof makeBackup>[0]
  const device: Record<string, string> = {}
  for (const k of DEVICE_KEYS) {
    try {
      const v = localStorage.getItem(k)
      if (v !== null) device[k] = v
    } catch {
      /* storage blocked: nothing to carry */
    }
  }
  const file = makeBackup(collections, device, SCHEMA_VERSION)
  downloadText(`lexo-backup-${file.exported.slice(0, 10)}.json`, JSON.stringify(file))
  noteBackup()
}

export interface RestoreResult {
  /** Records taken from the file (new or newer than the device's copy), by collection. */
  taken: Record<Collection, number>
  /** Records of the file the device already had in the same or a newer state. */
  same: number
  /** Malformed records left out. */
  skipped: number
  /** Per-device results restored (placement, reading, writing cards). */
  device: number
}

/**
 * Restores a backup file into the device: per record the newer copy wins, so nothing done after the backup is lost.
 * The records count as changes made here, so a signed-in device sends them to its cloud.
 */
export async function restoreBackup(text: string): Promise<RestoreResult> {
  const { file, skipped } = parseBackup(text, SCHEMA_VERSION)
  await ready()
  const fresh = newerThanDevice(file, Object.fromEntries(COLLECTIONS.map((c) => [c, raw(c)])) as unknown as Parameters<typeof newerThanDevice>[1])
  const taken = {} as Record<Collection, number>
  let total = 0
  for (const c of COLLECTIONS) {
    taken[c] = fresh[c].length
    total += file.collections[c].length
  }
  // Tags first: words refer to them.
  for (const c of ['tags', 'words', 'progress', 'reviews', 'answers'] as const) if (fresh[c].length > 0) merge(c, fresh[c] as never, { local: true })
  let device = 0
  for (const [k, v] of Object.entries(file.device)) {
    try {
      if (localStorage.getItem(k) === null) {
        localStorage.setItem(k, v)
        device++
      }
    } catch {
      /* storage blocked */
    }
  }
  await flush()
  syncSoon()
  const takenTotal = Object.values(taken).reduce((a, b) => a + b, 0)
  return { taken, same: total - takenTotal, skipped, device }
}

export { BackupError }
