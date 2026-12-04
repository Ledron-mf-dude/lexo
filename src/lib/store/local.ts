import { createStore, delMany, entries, setMany, type UseStore } from 'idb-keyval'

/**
 * The device is the source of truth for user data (docs/PLAN-guest-and-languages.md, §3).
 *
 * Records live in memory and are persisted to IndexedDB in packs: one pack for each of `words`, `tags`, `progress`
 * and `device`, and one per month for the logs (`reviews-2026-12`, `answers-2026-12`), so an answer rewrites only
 * the current month. Writes are persisted after a short pause and at once when the page is hidden or closed.
 *
 * Every record has `id`, `u` (time of its last change, ms) and, once deleted, `d`: deleted records stay as
 * tombstones so a later sync can carry the deletion to other devices. Readers never see them.
 *
 * Without IndexedDB (private mode, blocked storage) the store keeps working in memory for the session.
 */

/**
 * Bumped when the shape of stored records changes; kept in the `meta` pack, the cloud `meta` and backup files.
 * - 1: stages 1–4.
 * - 2: words may have `article` and `plural` (German and Spanish nouns). Only added fields, so records of version 1
 *   are read as they are; an older app refuses to sync with a cloud or restore a file of version 2 and asks to reload.
 */
export const SCHEMA_VERSION = 2

export interface Rec {
  id: string
  /** Last change, ms since epoch. */
  u: number
  /** Tombstone: the record was deleted. */
  d?: 1
}

export interface WordRec extends Rec {
  lang: string
  term: string
  translation: string
  definition: string | null
  example: string | null
  ipa: string | null
  pos: string | null
  audio_url: string | null
  note: string | null
  /** Noun gender as its article (`der`, `la`), for languages that have articles; absent on other words (schema 2). */
  article?: string | null
  /** Plural form of a noun, without the article (`Tische`); absent when unknown (schema 2). */
  plural?: string | null
  /** Replaces the old `word_tags` table. */
  tagIds: string[]
  /** Creation time, ms. */
  created: number
}

export interface TagRec extends Rec {
  name: string
  color: string | null
}

/** SM-2 state of a word in both directions; its id is the word's id (one record per word). */
export interface ProgressRec extends Rec {
  ease_factor: number
  interval_days: number
  repetitions: number
  due_at: string
  last_reviewed: string | null
  error_count: number
  suspended_until: string | null
  recall_ease_factor: number
  recall_interval_days: number
  recall_repetitions: number
  recall_due_at: string | null
  recall_last_reviewed: string | null
}

/** One answer in vocabulary practice. */
export interface ReviewRec extends Rec {
  wordId: string
  mode: string
  correct: boolean
  /** The wrong option picked, when there was one. */
  given?: string
  /** Answer time, ms. */
  at: number
}

/** One answer to a grammar question. */
export interface AnswerRec extends Rec {
  lang: string
  slug: string
  questionId: string
  correct: boolean
  /** Answer time, ms. */
  at: number
}

/**
 * A per-language result that lived in localStorage before (lib/deviceData.ts): the placement test, reading results,
 * writing cards. The id is `<lang>.<key>`, so each one is a single record that the newer copy replaces.
 */
export interface DeviceRec extends Rec {
  lang: string
  key: string
  value: unknown
}

export interface Records {
  words: WordRec
  tags: TagRec
  progress: ProgressRec
  reviews: ReviewRec
  answers: AnswerRec
  device: DeviceRec
}

export type Collection = keyof Records

export const COLLECTIONS: Collection[] = ['words', 'tags', 'progress', 'reviews', 'answers', 'device']

/** Logs are packed by month of the answer, which never changes, so a record never moves between packs. */
const LOGS: ReadonlySet<Collection> = new Set(['reviews', 'answers'])

export function packOf<C extends Collection>(collection: C, rec: Records[C]): string {
  if (!LOGS.has(collection)) return collection
  return `${collection}-${new Date((rec as ReviewRec | AnswerRec).at).toISOString().slice(0, 7)}`
}

function collectionOf(pack: string): Collection | null {
  const name = pack.replace(/-\d{4}-\d{2}$/, '') as Collection
  return COLLECTIONS.includes(name) ? name : null
}

export interface StoreChange {
  collection: Collection
  /** Ids of the changed records (tombstoned ones included). */
  ids: string[]
  /** Packs that now differ from their stored copy. */
  packs: string[]
  /** True when the records came from elsewhere (a sync) rather than from a change made on this device. */
  remote: boolean
}

// Dev mock mode (?mock=1) works on a database of its own, so a real local dictionary is never touched.
// In dev, `?device=b` opens another database as well: a second "device" in the same browser, for testing sync.
const params = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search)
const MOCK = import.meta.env.DEV && params.has('mock')
const DEVICE = import.meta.env.DEV ? (params.get('device') ?? '').replace(/[^a-z0-9]/gi, '').slice(0, 12) : ''
/** The IndexedDB database of this page's data; sync keeps its per-device state under the same name. */
export const DB_NAME = (MOCK ? 'lexo-mock' : 'lexo') + (DEVICE ? `-${DEVICE}` : '')

/** Records by collection, then by pack, then by id. */
const data = new Map<Collection, Map<string, Map<string, Rec>>>(COLLECTIONS.map((c) => [c, new Map()]))
/** Which pack holds a record, by collection and id. */
const where = new Map<Collection, Map<string, string>>(COLLECTIONS.map((c) => [c, new Map()]))
const listeners = new Set<(change: StoreChange) => void>()
const dirty = new Set<string>()
let storedSchema = SCHEMA_VERSION

let idb: UseStore | null = null
try {
  idb = typeof indexedDB === 'undefined' ? null : createStore(DB_NAME, 'packs')
} catch {
  idb = null
}

/** Whether data survives a reload (false in private mode or when IndexedDB is blocked). */
export function isPersistent() {
  return idb !== null
}

function pack(collection: Collection, name: string): Map<string, Rec> {
  const packs = data.get(collection)!
  let p = packs.get(name)
  if (!p) packs.set(name, (p = new Map()))
  return p
}

/** Puts a record into memory if it is newer than the copy there. Returns whether it was taken. */
function take<C extends Collection>(collection: C, rec: Records[C]): string | null {
  const ids = where.get(collection)!
  const at = ids.get(rec.id)
  const old = at ? data.get(collection)!.get(at)!.get(rec.id) : undefined
  if (old && old.u > rec.u) return null
  const name = packOf(collection, rec)
  pack(collection, name).set(rec.id, rec)
  ids.set(rec.id, name)
  return name
}

async function load() {
  if (!idb) return
  try {
    const stored = await entries<string, unknown>(idb)
    for (const [key, value] of stored) {
      if (key === 'meta') {
        storedSchema = (value as { schema?: number }).schema ?? SCHEMA_VERSION
        continue
      }
      const collection = collectionOf(key)
      if (!collection || !Array.isArray(value)) continue
      // Records written in memory before the load finished are newer and win.
      for (const rec of value as Records[typeof collection][]) take(collection, rec)
    }
  } catch (e) {
    console.warn('Lexo: IndexedDB is unavailable, data is kept for this session only.', e)
    idb = null
  }
}

const loaded = load()

/** Resolves once the stored data is in memory. Reads before that see an empty store. */
export function ready(): Promise<void> {
  return loaded
}

/** Schema version of the stored data (from its `meta`); differs from SCHEMA_VERSION only before a migration. */
export function schemaVersion() {
  return storedSchema
}

/** Live (not deleted) records of a collection. */
export function all<C extends Collection>(collection: C): Records[C][] {
  const out: Records[C][] = []
  for (const p of data.get(collection)!.values()) for (const rec of p.values()) if (!rec.d) out.push(rec as Records[C])
  return out
}

/** A live record by id. */
export function get<C extends Collection>(collection: C, id: string): Records[C] | undefined {
  const at = where.get(collection)!.get(id)
  const rec = at ? data.get(collection)!.get(at)!.get(id) : undefined
  return rec && !rec.d ? (rec as Records[C]) : undefined
}

/** Every record of a collection, tombstones included: for sync. */
export function raw<C extends Collection>(collection: C): Records[C][] {
  return [...data.get(collection)!.values()].flatMap((p) => [...p.values()] as Records[C][])
}

function changed(collection: Collection, ids: string[], packs: Set<string>, remote: boolean) {
  if (ids.length === 0) return
  for (const p of packs) dirty.add(p)
  schedule()
  const change: StoreChange = { collection, ids, packs: [...packs], remote }
  for (const fn of listeners) fn(change)
}

let clock = 0
/** Change time: strictly increasing on this device, so two edits in one millisecond still order. */
function now() {
  clock = Math.max(clock + 1, Date.now())
  return clock
}

type Input<C extends Collection> = Omit<Records[C], 'u' | 'd'>

/** Writes whole records (new or replacing), stamping them with the change time. */
export function put<C extends Collection>(collection: C, recs: Input<C>[]) {
  const packs = new Set<string>()
  const u = now()
  for (const r of recs) packs.add(take(collection, { ...r, u } as Records[C])!)
  changed(collection, recs.map((r) => r.id), packs, false)
}

/** Changes some fields of existing live records; unknown or deleted ids are skipped. */
export function patch<C extends Collection>(collection: C, changes: (Partial<Records[C]> & { id: string })[]) {
  const packs = new Set<string>()
  const ids: string[] = []
  const u = now()
  for (const c of changes) {
    const old = get(collection, c.id)
    if (!old) continue
    packs.add(take(collection, { ...old, ...c, u, id: old.id })!)
    ids.push(c.id)
  }
  changed(collection, ids, packs, false)
}

/** Deletes records, leaving tombstones. */
export function remove(collection: Collection, ids: string[]) {
  const packs = new Set<string>()
  const done: string[] = []
  const u = now()
  for (const id of ids) {
    const old = get(collection, id)
    if (!old) continue
    // A tombstone keeps the fields that decide its pack here and in the cloud (lib/store/packs.ts): `at`, `lang`.
    const stone = { id, u, d: 1, ...('at' in old && { at: old.at }), ...('lang' in old && { lang: old.lang }) } as Records[typeof collection]
    packs.add(take(collection, stone)!)
    done.push(id)
  }
  changed(collection, done, packs, false)
}

/**
 * Takes records from elsewhere, keeping their `u`: per record, the newer copy wins.
 *
 * By default the records count as remote (a sync), so they are not sent back to the cloud. An import (a backup file,
 * the old Supabase account) passes `{ local: true }`: the records are new to the cloud as well, so sync uploads them.
 */
export function merge<C extends Collection>(collection: C, recs: Records[C][], { local = false }: { local?: boolean } = {}) {
  const packs = new Set<string>()
  const ids: string[] = []
  for (const r of recs) {
    const name = take(collection, r)
    if (name) {
      packs.add(name)
      ids.push(r.id)
    }
  }
  changed(collection, ids, packs, !local)
}

/** Reports every change: which collection, records and packs. Returns the unsubscribe function. */
export function subscribe(fn: (change: StoreChange) => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Forgets every record, in memory and on disk (signing out, resetting mock data). */
export async function clearAll() {
  await loaded
  const names: string[] = []
  for (const c of COLLECTIONS) {
    names.push(...data.get(c)!.keys())
    data.get(c)!.clear()
    where.get(c)!.clear()
  }
  dirty.clear()
  if (idb) await delMany(names, idb).catch(() => {})
  for (const c of COLLECTIONS) for (const fn of listeners) fn({ collection: c, ids: [], packs: [], remote: false })
}

// Persisting: changed packs are written together after a short pause, so a burst of answers is one write.
let timer: ReturnType<typeof setTimeout> | undefined
function schedule() {
  if (timer === undefined) timer = setTimeout(() => void flush(), 400)
}

/** Writes the changed packs to IndexedDB now. */
export async function flush() {
  clearTimeout(timer)
  timer = undefined
  if (!idb || dirty.size === 0) return
  await loaded
  const names = [...dirty]
  dirty.clear()
  const rows: [string, unknown][] = names.map((name) => [name, [...pack(collectionOf(name)!, name).values()]])
  storedSchema = SCHEMA_VERSION
  rows.push(['meta', { schema: SCHEMA_VERSION }])
  try {
    await setMany(rows, idb)
  } catch (e) {
    // Quota or a closed database: keep the packs marked, the next change tries again.
    for (const n of names) dirty.add(n)
    console.warn('Lexo: could not save to IndexedDB.', e)
  }
}

if (typeof window !== 'undefined') {
  // The page may be closed or frozen without another chance to write.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flush()
  })
  window.addEventListener('pagehide', () => void flush())
}

// Lets the browser preview inspect the store in dev: `__lexoStore.all('words')`, `__lexoStore.raw('answers')`.
if (import.meta.env.DEV && typeof window !== 'undefined') Object.assign(window, { __lexoStore: { all, raw, get, flush, schemaVersion, isPersistent } })

/** A new random id. */
export function newId(): string {
  // randomUUID exists only in secure contexts; a dev server opened by LAN address is not one.
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
}
