import { noteBackup } from './dataGuard'
import { LEGACY_KEYS, type DeviceKey } from './deviceData'
import { makeBackup, newerThanDevice, parseBackup } from './store/backup'
import { COLLECTIONS, flush, merge, raw, ready, SCHEMA_VERSION, type Collection, type DeviceRec } from './store/local'
import { syncSoon } from './store/sync'
import { downloadText } from './wordsExport'

/** Saves every record of the device (tombstones included) as one JSON file. */
export async function exportBackup() {
  await ready()
  const collections = Object.fromEntries(COLLECTIONS.map((c) => [c, raw(c)])) as Parameters<typeof makeBackup>[0]
  // The English results also go into the old `device` map, which an app from before stage 4 restores.
  const device: Record<string, string> = {}
  for (const r of collections.device) {
    const k = r.lang === 'en' && !r.d ? LEGACY_KEYS[r.key as DeviceKey] : undefined
    if (k) device[k] = JSON.stringify(r.value)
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
  /** Results restored from the old `device` map of a file made before stage 4 (placement, reading, writing cards). */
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
  for (const c of ['tags', 'words', 'progress', 'reviews', 'answers', 'device'] as const) if (fresh[c].length > 0) merge(c, fresh[c] as never, { local: true })
  // A file made before stage 4 has the English results only as localStorage values: taken where the device has none.
  const have = new Set(raw('device').map((r) => r.id))
  const legacy: DeviceRec[] = []
  for (const [key, storageKey] of Object.entries(LEGACY_KEYS)) {
    const text = file.device[storageKey]
    if (text === undefined || have.has(`en.${key}`)) continue
    try {
      legacy.push({ id: `en.${key}`, u: 1, lang: 'en', key, value: JSON.parse(text) as unknown })
    } catch {
      /* a broken value: left out */
    }
  }
  if (legacy.length > 0) merge('device', legacy, { local: true })
  const device = legacy.length
  await flush()
  syncSoon()
  const takenTotal = Object.values(taken).reduce((a, b) => a + b, 0)
  return { taken, same: total - takenTotal, skipped, device }
}

export { BackupError, type BackupErrorKind } from './store/backup'
