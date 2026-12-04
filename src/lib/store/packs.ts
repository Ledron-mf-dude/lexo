/**
 * Cloud packs (docs/PLAN-guest-and-languages.md, §3.3): which cloud document holds a record, how a pack is encoded,
 * and the record-level merge. Pure: no browser or Vite APIs, so it can be checked in Node (`node file.ts`).
 *
 * Cloud pack names and what they hold:
 * - `tags`: every tag;
 * - `words-<lang>-<0..15>`: words of a language, bucket by a hash of the word id;
 * - `progress-<0..7>`: SM-2 schedules, bucket by a hash of the word id (a schedule's id is its word's id);
 * - `reviews-<yyyy>-<mm>-<0..7>` and `answers-<lang>-<yyyy>-<mm>-<0..7>`: log rows by the UTC time of the answer,
 *   a month split into eight parts of 4 days (1–4, 5–8, …, 29–31);
 * - `device-<lang>`: per-language results kept on the device (placement test, reading, writing cards).
 *
 * A record never moves: the bucket depends only on fields that do not change (id, lang, answer time), so editing a
 * word rewrites one document and a practice session writes only the current part of the month. Log packs are
 * bounded by time instead of by compaction: a part of a month holds at most 4 days of answers.
 *
 * Measured sizes (see the report of Stage 2): 10 000 words ≈ 430 KB per words pack, 10 000 schedules ≈ 510 KB per
 * progress pack, 600 answers a day ≈ 450 KB per log pack. Dev builds warn above WARN_PACK_BYTES.
 */

/** A record as sync sees it: the fields that decide its pack; the rest travels untouched. */
export interface SyncRec {
  id: string
  u: number
  d?: 1
  lang?: string
  at?: number
}

export type SyncCollection = 'words' | 'tags' | 'progress' | 'reviews' | 'answers' | 'device'

export const SYNC_COLLECTIONS: SyncCollection[] = ['words', 'tags', 'progress', 'reviews', 'answers', 'device']

export const WORD_BUCKETS = 16
export const PROGRESS_BUCKETS = 8

/** Firestore's limit is 1 MiB per document; the pack string plus a few fields must stay below it. */
export const MAX_PACK_BYTES = 1_000_000
/** Packs above this size are reported in dev (plan §6): time to add buckets long before the hard limit. */
export const WARN_PACK_BYTES = 700_000

/** The name of the document that lists the revision of every pack. */
export const META = 'meta'

const NAME = /^[a-z0-9-]{1,40}$/

export function validPackName(name: string) {
  return NAME.test(name)
}

/** FNV-1a, 32 bits: a stable hash of an id, the same on every device. */
export function hash(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

function lang(v: unknown): string {
  return typeof v === 'string' && /^[a-z]{2,3}$/.test(v) ? v : 'en'
}

/** `yyyy-mm-q` for an answer time: UTC, so every device files a row under the same name. */
export function period(at: number): string {
  const d = new Date(at)
  const q = Math.min(7, Math.floor((d.getUTCDate() - 1) / 4))
  return `${d.toISOString().slice(0, 7)}-${q}`
}

/** The cloud pack of a record. */
export function cloudPackOf(collection: SyncCollection, rec: SyncRec): string {
  switch (collection) {
    case 'tags':
      return 'tags'
    case 'words':
      return `words-${lang(rec.lang)}-${hash(rec.id) % WORD_BUCKETS}`
    case 'progress':
      return `progress-${hash(rec.id) % PROGRESS_BUCKETS}`
    case 'reviews':
      return `reviews-${period(Number(rec.at) || 0)}`
    case 'answers':
      return `answers-${lang(rec.lang)}-${period(Number(rec.at) || 0)}`
    case 'device':
      return `device-${lang(rec.lang)}`
  }
}

/** The collection of a cloud pack, or null for `meta` and unknown names. */
export function collectionOfPack(name: string): SyncCollection | null {
  const c = name.split('-')[0] as SyncCollection
  return SYNC_COLLECTIONS.includes(c) ? c : null
}

/** Groups records by cloud pack. */
export function groupByPack(collection: SyncCollection, recs: SyncRec[]): Map<string, SyncRec[]> {
  const out = new Map<string, SyncRec[]>()
  for (const r of recs) {
    const name = cloudPackOf(collection, r)
    let list = out.get(name)
    if (!list) out.set(name, (list = []))
    list.push(r)
  }
  return out
}

function utf8Length(s: string) {
  return new TextEncoder().encode(s).length
}

/** A pack as stored in the cloud: the records as one JSON string (one field, so no per-field index entries). */
export interface CloudPack {
  rev: number
  data: string
}

export function decodePack(pack: CloudPack | null | undefined): SyncRec[] {
  if (!pack || typeof pack.data !== 'string') return []
  try {
    const recs = JSON.parse(pack.data) as unknown
    return Array.isArray(recs) ? recs.filter((r): r is SyncRec => !!r && typeof r.id === 'string' && typeof r.u === 'number') : []
  } catch {
    return []
  }
}

export class PackTooLargeError extends Error {
  readonly pack: string
  readonly bytes: number
  constructor(pack: string, bytes: number) {
    super(`Pack ${pack} is ${bytes} bytes, above the ${MAX_PACK_BYTES}-byte limit.`)
    this.pack = pack
    this.bytes = bytes
  }
}

/** Records sorted by id as a JSON string, so the same records always give the same text. */
export function encodePack(name: string, recs: SyncRec[]): { data: string; bytes: number } {
  const data = JSON.stringify([...recs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)))
  const bytes = utf8Length(data)
  if (bytes > MAX_PACK_BYTES) throw new PackTooLargeError(name, bytes)
  return { data, bytes }
}

/** Whether `a` should replace `b`: newer wins; on a tie a deletion wins, so a delete is never undone by a copy. */
export function newer(a: SyncRec, b: SyncRec | undefined) {
  if (!b) return true
  if (a.u !== b.u) return a.u > b.u
  return !!a.d && !b.d
}

export interface PackMerge {
  /** The merged records of the pack. */
  merged: SyncRec[]
  /** Whether the cloud copy has to be rewritten (some local record is newer or missing there). */
  cloudChanged: boolean
  /** Cloud records that are newer than the local copy or missing locally: to merge into the device. */
  toLocal: SyncRec[]
}

/** Record-level merge of a cloud pack with the device's records of that pack. Tombstones are kept. */
export function mergePack(cloud: SyncRec[], local: SyncRec[]): PackMerge {
  const byId = new Map<string, SyncRec>()
  for (const r of cloud) if (newer(r, byId.get(r.id))) byId.set(r.id, r)
  const cloudIds = new Map(byId)
  let cloudChanged = false
  const localById = new Map<string, SyncRec>()
  for (const r of local) {
    localById.set(r.id, r)
    if (newer(r, byId.get(r.id))) {
      byId.set(r.id, r)
      cloudChanged = true
    }
  }
  const toLocal: SyncRec[] = []
  for (const r of cloudIds.values()) if (newer(r, localById.get(r.id))) toLocal.push(r)
  return { merged: [...byId.values()], cloudChanged, toLocal }
}

/** The `meta` document: schema version and the revision of every pack. */
export interface CloudMeta {
  schema: number
  packs: Record<string, number>
}

export function readMeta(raw: unknown): CloudMeta {
  const m = (raw ?? {}) as Partial<CloudMeta>
  const packs: Record<string, number> = {}
  if (m.packs && typeof m.packs === 'object') for (const [k, v] of Object.entries(m.packs)) if (validPackName(k) && typeof v === 'number') packs[k] = v
  return { schema: typeof m.schema === 'number' ? m.schema : 0, packs }
}

/** Packs whose cloud revision differs from the one this device last merged. */
export function changedPacks(meta: CloudMeta, known: Record<string, number>): string[] {
  return Object.entries(meta.packs)
    .filter(([name, rev]) => known[name] !== rev && collectionOfPack(name) !== null)
    .map(([name]) => name)
}
