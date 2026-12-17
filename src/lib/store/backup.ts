import type { Collection, Rec, Records } from './local'

/**
 * The backup file (Account → «Резервна копія»): every record of the local store, tombstones included. Restoring
 * merges record by record, the newer `u` winning, so a backup never undoes a later change and can be restored twice.
 * Pure: no browser APIs, so it can be checked in Node.
 *
 * Format, version 1:
 * { "format": "lexo-backup", "version": 1, "schema": <store schema>, "exported": "<ISO time>",
 *   "collections": { "words": [...], "tags": [...], "progress": [...], "reviews": [...], "answers": [...], "device": [...] },
 *   "device": { "lexo.placement": "<raw localStorage value>", ... } }
 *
 * The per-language results (placement test, reading, writing cards) were localStorage values before languages came
 * (stage 4) and are now the `device` collection. A file still carries the English ones in the old `device` map, so
 * an app from before stage 4 restores them; a file without the `device` collection (made before stage 4) is read
 * from that map. Both are additions an older app ignores, so the version stays 1.
 *
 * `schema` is the store's SCHEMA_VERSION (lib/store/local.ts). A file of schema 1 (before German and Spanish nouns)
 * is read as it is; an app refuses a file of a newer schema than its own.
 */

export const BACKUP_FORMAT = 'lexo-backup'
/** Bumped when the file layout changes; an app refuses files of a newer version. */
export const BACKUP_VERSION = 1

const COLLECTIONS: Collection[] = ['words', 'tags', 'progress', 'reviews', 'answers', 'device']

/** localStorage keys of the English results before stage 4, as the `device` map of a file has them. */
export const DEVICE_KEYS = ['lexo.placement', 'lexo.reading', 'lexo.writing.cards'] as const

export interface BackupFile {
  format: typeof BACKUP_FORMAT
  version: number
  schema: number
  exported: string
  collections: { [C in Collection]: Records[C][] }
  device: Record<string, string>
}

export function makeBackup(collections: BackupFile['collections'], device: Record<string, string>, schema: number, now = new Date()): BackupFile {
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, schema, exported: now.toISOString(), collections, device }
}

/** Why a file cannot be restored; the UI turns the kind into a message for the user (this module stays pure). */
export type BackupErrorKind = 'notJson' | 'notBackup' | 'noVersion' | 'newer' | 'noData' | 'broken'

export class BackupError extends Error {
  readonly kind: BackupErrorKind
  constructor(kind: BackupErrorKind) {
    super(`backup: ${kind}`)
    this.kind = kind
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown) => typeof v === 'string'
const strOrNull = (v: unknown) => v === null || v === undefined || typeof v === 'string'
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const bool = (v: unknown) => typeof v === 'boolean'

/** Fields a live record of each collection must have; a tombstone needs only `id` and `u`. */
const VALID: { [C in Collection]: (r: Record<string, unknown>) => boolean } = {
  // `article` and `plural` came with schema 2 and are absent from older files.
  words: (r) =>
    str(r.lang) && str(r.term) && str(r.translation) && Array.isArray(r.tagIds) && r.tagIds.every(str) && num(r.created) && strOrNull(r.definition) && strOrNull(r.example) && strOrNull(r.article) && strOrNull(r.plural),
  tags: (r) => str(r.name) && strOrNull(r.color),
  progress: (r) => num(r.ease_factor) && num(r.interval_days) && num(r.repetitions) && str(r.due_at) && num(r.recall_ease_factor),
  reviews: (r) => str(r.wordId) && str(r.mode) && bool(r.correct) && num(r.at),
  answers: (r) => str(r.lang) && str(r.slug) && str(r.questionId) && bool(r.correct) && num(r.at),
  device: (r) => str(r.lang) && str(r.key) && 'value' in r,
}

/** Log tombstones keep `at` (it decides their pack), so they need it too. */
const NEEDS_AT: ReadonlySet<Collection> = new Set(['reviews', 'answers'])

export interface ParsedBackup {
  file: BackupFile
  /** Records left out because they were malformed. */
  skipped: number
}

/** Reads and checks a backup file. Throws a BackupError with the kind of the problem. */
export function parseBackup(text: string, appSchema: number): ParsedBackup {
  let v: unknown
  try {
    v = JSON.parse(text)
  } catch {
    throw new BackupError('notJson')
  }
  if (!isObj(v) || v.format !== BACKUP_FORMAT) throw new BackupError('notBackup')
  if (!num(v.version) || !num(v.schema)) throw new BackupError('noVersion')
  if ((v.version as number) > BACKUP_VERSION || (v.schema as number) > appSchema)
    throw new BackupError('newer')
  if (!isObj(v.collections)) throw new BackupError('noData')

  let skipped = 0
  const collections = {} as BackupFile['collections']
  for (const c of COLLECTIONS) {
    const list = v.collections[c]
    if (list !== undefined && !Array.isArray(list)) throw new BackupError('broken')
    const out: Rec[] = []
    for (const r of (list ?? []) as unknown[]) {
      const ok =
        isObj(r) &&
        str(r.id) &&
        (r.id as string).length > 0 &&
        num(r.u) &&
        (r.d === undefined || r.d === 1) &&
        (r.d === 1 ? !NEEDS_AT.has(c) || num(r.at) : VALID[c](r))
      if (ok) out.push(r as unknown as Rec)
      else skipped++
    }
    ;(collections as Record<Collection, Rec[]>)[c] = out
  }

  const device: Record<string, string> = {}
  if (isObj(v.device)) for (const k of DEVICE_KEYS) if (str(v.device[k])) device[k] = v.device[k] as string

  return {
    file: { format: BACKUP_FORMAT, version: v.version as number, schema: v.schema as number, exported: str(v.exported) ? (v.exported as string) : '', collections, device },
    skipped,
  }
}

/** The records of a backup that the device lacks or holds an older copy of (device records with tombstones). */
export function newerThanDevice(file: BackupFile, device: { [C in Collection]: Rec[] }): BackupFile['collections'] {
  const out = {} as Record<Collection, Rec[]>
  for (const c of COLLECTIONS) {
    const have = new Map(device[c].map((r) => [r.id, r.u]))
    out[c] = file.collections[c].filter((r) => {
      const u = have.get(r.id)
      return u === undefined || u < r.u
    })
  }
  return out as BackupFile['collections']
}
