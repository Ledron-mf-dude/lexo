import { useSyncExternalStore } from 'react'
import { t } from '../../i18n'
import { CLOUD_AVAILABLE, FAKE_CLOUD, FIREBASE_CONFIG, GOOGLE_CLIENT_ID } from '../cloudConfig'
import { googleReturn, startGoogleSignIn } from '../googleSignIn'
import { isOnline, onOnlineChange } from '../offline'
import { errorCode, type CloudAdapter, type CloudUser } from './cloud'
import { clearAll, COLLECTIONS, DB_NAME, flush, merge, raw, ready, SCHEMA_VERSION, subscribe, type Collection, type Records } from './local'
import {
  changedPacks,
  cloudPackOf,
  collectionOfPack,
  decodePack,
  encodePack,
  groupByPack,
  mergePack,
  PackTooLargeError,
  readMeta,
  validPackName,
  WARN_PACK_BYTES,
  type CloudMeta,
  type CloudPack,
  type SyncRec,
} from './packs'

/**
 * Sync of the local store with a cloud (docs/PLAN-guest-and-languages.md, §3.4). It knows packs and revisions, not
 * Firestore: the cloud is a CloudAdapter (cloud.ts), loaded only for someone who signs in.
 *
 * - Every change made on this device marks the cloud pack of the record dirty (packs.ts decides the pack).
 * - Pushing reads the dirty packs and `meta` in one transaction, merges them record by record with the device
 *   (newer `u` wins, tombstones kept), and writes only the packs where the device had something newer, with new
 *   revisions in `meta`. Cloud records the device lacked are merged into it from the same read.
 * - Pushes happen at most every 30 s while editing, when a practice session ends, when the page is hidden, when the
 *   connection returns, and on «Синхронізувати зараз».
 * - Only `meta` is watched live. A pack whose revision differs from the one last merged here is read and merged.
 * - The device remembers whose data it holds (`owner`). A guest's data goes to the first account that signs in; a
 *   different account is not given it silently: the user picks «замінити», «об'єднати» or «скасувати».
 * - Signing out keeps the data on the device (still owned by that account) unless the user asks to erase it.
 */

export interface OwnerInfo {
  uid: string
  email: string | null
  name: string
}

export type SyncStatus = 'off' | 'connecting' | 'syncing' | 'synced' | 'offline' | 'error'

/**
 * What went wrong, kept as a kind and translated where it is shown (`syncErrorText`): the sign-in return is handled
 * when this module is imported, before the catalog of the interface has loaded.
 */
export type SyncError =
  | { kind: 'sync' }
  | { kind: 'denied' }
  | { kind: 'tooLarge'; pack: string; kb: number }
  | { kind: 'newerSchema' }
  | { kind: 'signIn' }
  | { kind: 'staleLink' }
  | { kind: 'googleIncomplete' }

/** The message for the user of a sync or sign-in error. */
export function syncErrorText(e: SyncError): string {
  switch (e.kind) {
    case 'denied':
      return t('sync.error.denied')
    case 'tooLarge':
      return t('sync.error.tooLarge', { pack: e.pack, kb: e.kb })
    case 'newerSchema':
      return t('sync.error.newerSchema')
    case 'signIn':
      return t('sync.error.signIn')
    case 'staleLink':
      return t('sync.error.staleLink')
    case 'googleIncomplete':
      return t('sync.error.googleIncomplete')
    default:
      return t('sync.error.generic')
  }
}

export interface SyncState {
  /** Sign-in can be offered (the cloud is configured in this build). */
  available: boolean
  /** The fake dev cloud is in use. */
  fake: boolean
  user: CloudUser | null
  /** The sign-in state is still being restored. */
  loading: boolean
  status: SyncStatus
  /** Last successful sync, ms. */
  lastSync: number | null
  /** Changes made on this device that the cloud does not have yet. */
  pending: number
  error: SyncError | null
  /** Whose data is on this device; null for a guest who never signed in. */
  owner: OwnerInfo | null
  /** Signed in, but the device holds another account's data: sync waits for the user's choice. */
  conflict: OwnerInfo | null
}

/** Per-device sync state, kept next to the local database. */
interface Persisted {
  owner: OwnerInfo | null
  /** Cloud revision of each pack as last merged into this device. */
  known: Record<string, number>
  /** Changed records per cloud pack, not yet pushed. */
  dirty: Record<string, number>
  last: number | null
  /** Was signed in: load the cloud SDK at start-up. */
  signedIn: boolean
}

const KEY = `lexo.sync.${DB_NAME}`
const PUSH_EVERY = 30_000
const RETRY_AFTER = 60_000
const PULL_PARALLEL = 6

function loadPersisted(): Persisted {
  const empty: Persisted = { owner: null, known: {}, dirty: {}, last: null, signedIn: false }
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Persisted> | null
    return v ? { ...empty, ...v } : empty
  } catch {
    return empty
  }
}

const saved = loadPersisted()
function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved))
  } catch {
    /* storage blocked or full: sync state is rebuilt by the next full merge */
  }
}

/** Bumped on every mark of a pack, so a push clears only marks that it covered. */
const seq = new Map<string, number>()

let state: SyncState = {
  available: CLOUD_AVAILABLE,
  fake: FAKE_CLOUD !== '',
  user: null,
  loading: CLOUD_AVAILABLE && (saved.signedIn || googleReturn !== null),
  status: 'off',
  lastSync: saved.last,
  pending: pendingCount(),
  error: null,
  owner: saved.owner,
  conflict: null,
}
const listeners = new Set<() => void>()

function pendingCount() {
  return Object.values(saved.dirty).reduce((a, b) => a + b, 0)
}

function set(patch: Partial<SyncState>) {
  state = { ...state, ...patch, pending: pendingCount(), lastSync: saved.last, owner: saved.owner }
  for (const fn of listeners) fn()
}

export function getSyncState() {
  return state
}

/** The sync and sign-in state for React. */
export function useSync(): SyncState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}

// ---- dirty packs -----------------------------------------------------------------------------------------------

function mark(name: string, n: number) {
  saved.dirty[name] = (saved.dirty[name] ?? 0) + n
  seq.set(name, (seq.get(name) ?? 0) + 1)
}

/** Marks every record on the device for upload: the first sign-in, or merging into another account. */
async function markAll() {
  await ready()
  for (const c of COLLECTIONS) for (const [name, recs] of groupByPack(c, raw(c) as SyncRec[])) mark(name, recs.length)
  persist()
}

subscribe(({ collection, ids, remote }) => {
  // A guest's changes need no marks: the first sign-in uploads everything.
  if (remote || ids.length === 0 || !saved.owner) return
  const want = new Set(ids)
  const recs = (raw(collection) as SyncRec[]).filter((r) => want.has(r.id))
  for (const r of recs) mark(cloudPackOf(collection, r), 1)
  persist()
  set({})
  schedulePush()
})

// ---- the cloud adapter -----------------------------------------------------------------------------------------

let adapterPromise: Promise<CloudAdapter> | null = null
let adapter: CloudAdapter | null = null

function loadAdapter(): Promise<CloudAdapter> {
  adapterPromise ??= (async () => {
    let a: CloudAdapter
    if (import.meta.env.DEV && FAKE_CLOUD) a = (await import('./fakeCloud')).createFakeCloud(FAKE_CLOUD)
    else if (FIREBASE_CONFIG) a = await (await import('./firestore')).createFirestoreCloud(FIREBASE_CONFIG)
    else throw new Error(t('sync.error.notConfigured'))
    adapter = a
    a.onUser(onUser)
    return a
  })()
  adapterPromise.catch(() => {
    adapterPromise = null
  })
  return adapterPromise
}

/** A Google token is being exchanged: Firebase may first report "nobody", which is not a sign-out. */
let signingIn = false
let stopMeta: (() => void) | null = null
let meta: CloudMeta | null = null

function onUser(user: CloudUser | null) {
  if (!user) {
    if (signingIn) return
    stopWatching()
    saved.signedIn = false
    persist()
    set({ user: null, loading: false, status: 'off', conflict: null, error: null })
    return
  }
  signingIn = false
  saved.signedIn = true
  persist()
  const owner = saved.owner
  if (owner && owner.uid !== user.uid) {
    // Another account's data is on this device: do nothing until the user decides.
    set({ user, loading: false, status: 'off', conflict: owner, error: null })
    return
  }
  set({ user, loading: false, conflict: null, error: null })
  void begin(user, !owner)
}

async function begin(user: CloudUser, adopt: boolean) {
  if (adopt) {
    // The first account on this device: everything here goes to it, and everything in its cloud comes here.
    saved.owner = { uid: user.uid, email: user.email, name: user.name }
    saved.known = {}
    await markAll()
  } else if (saved.owner) {
    // Keep the shown name and email current.
    saved.owner = { uid: user.uid, email: user.email, name: user.name }
    persist()
  }
  set({ status: 'connecting' })
  watch(user)
  want.push = true
  kick()
}

function watch(user: CloudUser) {
  stopWatching()
  if (!adapter) return
  stopMeta = adapter.watchMeta(
    user.uid,
    (raw, fromCache) => {
      if (fromCache) return
      meta = readMeta(raw)
      want.pull = true
      kick()
    },
    (e) => {
      // A failed listener is closed; the next retry or «Синхронізувати зараз» opens a new one.
      stopMeta = null
      fail(e)
    },
  )
}

function ensureWatching() {
  if (!stopMeta && active()) watch(state.user!)
}

function stopWatching() {
  stopMeta?.()
  stopMeta = null
  meta = null
}

// ---- the sync loop ---------------------------------------------------------------------------------------------

const want = { pull: false, push: false }
let running: Promise<void> | null = null
let again = false

function kick(): Promise<void> {
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    do {
      again = false
      await cycle()
    } while (again)
  })().finally(() => {
    running = null
  })
  return running
}

function active(): CloudUser | null {
  return adapter && state.user && !state.conflict && saved.owner?.uid === state.user.uid ? state.user : null
}

async function cycle() {
  const user = active()
  if (!user || !adapter) return
  if (!isOnline()) {
    set({ status: 'offline' })
    return
  }
  await ready()
  try {
    if (want.pull && meta) {
      want.pull = false
      set({ status: 'syncing' })
      await pull(user, adapter, meta)
    }
    if (want.push && Object.keys(saved.dirty).length > 0) {
      want.push = false
      set({ status: 'syncing' })
      await push(user, adapter)
    }
    want.push = false
    if (meta) {
      saved.last = Date.now()
      persist()
      set({ status: 'synced', error: null })
    }
  } catch (e) {
    fail(e)
  }
}

function fail(e: unknown) {
  const code = errorCode(e)
  if (code === 'unavailable' || !isOnline()) {
    set({ status: 'offline' })
    return
  }
  console.warn('Lexo sync:', e)
  let error: SyncError = { kind: 'sync' }
  if (code === 'permission-denied') error = { kind: 'denied' }
  else if (e instanceof PackTooLargeError) error = { kind: 'tooLarge', pack: e.pack, kb: Math.round(e.bytes / 1024) }
  else if (e instanceof NewerSchemaError) error = { kind: 'newerSchema' }
  set({ status: 'error', error })
  scheduleRetry()
}

class NewerSchemaError extends Error {}

/** Merges cloud records into the device, by collection. */
function mergeIntoDevice(byPack: [string, SyncRec[]][]) {
  const byCollection = new Map<Collection, SyncRec[]>()
  for (const [name, recs] of byPack) {
    const c = collectionOfPack(name)
    if (!c || recs.length === 0) continue
    byCollection.set(c, [...(byCollection.get(c) ?? []), ...recs])
  }
  for (const [c, recs] of byCollection) merge(c, recs as unknown as Records[typeof c][])
}

async function pull(user: CloudUser, a: CloudAdapter, m: CloudMeta) {
  if (m.schema > SCHEMA_VERSION) throw new NewerSchemaError()
  // A dirty pack is read by the push anyway, which merges both ways.
  const names = changedPacks(m, saved.known).filter((n) => !saved.dirty[n])
  // A few reads at a time: a new device reads every pack.
  for (let i = 0; i < names.length; i += PULL_PARALLEL) {
    const part = names.slice(i, i + PULL_PARALLEL)
    const packs = await Promise.all(part.map((name) => a.readPack(user.uid, name)))
    if (active()?.uid !== user.uid) return
    mergeIntoDevice(part.map((name, j) => [name, decodePack(packs[j])]))
    for (const [j, name] of part.entries()) saved.known[name] = packs[j]?.rev ?? m.packs[name]
    persist()
  }
  if (names.length > 0) await flush()
}

/** Packs per transaction: a Firestore transaction is limited to 10 MiB, and a pack may approach 1 MiB. */
const PUSH_CHUNK = 8

async function push(user: CloudUser, a: CloudAdapter) {
  const all = Object.keys(saved.dirty).filter(validPackName)
  for (let i = 0; i < all.length; i += PUSH_CHUNK) {
    if (active()?.uid !== user.uid) return
    await pushPacks(user, a, all.slice(i, i + PUSH_CHUNK))
  }
}

async function pushPacks(user: CloudUser, a: CloudAdapter, names: string[]) {
  const marks = new Map(names.map((n) => [n, { n: saved.dirty[n], s: seq.get(n) ?? 0 }]))
  // The device's records of each dirty pack (all of them, not only the changed ones: the merge is per record).
  const local = new Map<string, SyncRec[]>()
  for (const c of new Set(names.map(collectionOfPack))) {
    if (!c) continue
    for (const [name, recs] of groupByPack(c, raw(c) as SyncRec[])) if (marks.has(name)) local.set(name, recs)
  }

  const { toLocal, revs } = await a.transact(user.uid, names, (rawMeta, packs) => {
    const m = readMeta(rawMeta)
    if (m.schema > SCHEMA_VERSION) throw new NewerSchemaError()
    const writes = new Map<string, CloudPack>()
    const toLocal: [string, SyncRec[]][] = []
    const revs: Record<string, number> = {}
    names.forEach((name, i) => {
      const cloud = packs[i]
      const merged = mergePack(decodePack(cloud), local.get(name) ?? [])
      toLocal.push([name, merged.toLocal])
      const rev = cloud?.rev ?? 0
      revs[name] = rev
      if (!merged.cloudChanged) return
      const { data, bytes } = encodePack(name, merged.merged)
      if (import.meta.env.DEV && bytes > WARN_PACK_BYTES) console.warn(`Lexo sync: pack ${name} is ${Math.round(bytes / 1024)} KB, add buckets (lib/store/packs.ts).`)
      writes.set(name, { rev: rev + 1, data })
      m.packs[name] = rev + 1
      revs[name] = rev + 1
    })
    return { meta: writes.size > 0 ? { schema: Math.max(m.schema, SCHEMA_VERSION), packs: m.packs } : null, writes, result: { toLocal, revs } }
  })

  if (active()?.uid !== user.uid) return
  mergeIntoDevice(toLocal)
  for (const [name, rev] of Object.entries(revs)) saved.known[name] = rev
  for (const [name, { n, s }] of marks) {
    // A change made while the push ran keeps its mark for the next one.
    if ((seq.get(name) ?? 0) === s) delete saved.dirty[name]
    else saved.dirty[name] = Math.max(0, (saved.dirty[name] ?? 0) - n) || 1
  }
  persist()
  await flush()
}

// ---- triggers --------------------------------------------------------------------------------------------------

let pushTimer: ReturnType<typeof setTimeout> | undefined
let retryTimer: ReturnType<typeof setTimeout> | undefined

/** A push within 30 s of the first unsent change (edits in between join it). */
function schedulePush() {
  if (pushTimer !== undefined || !active()) return
  pushTimer = setTimeout(() => {
    pushTimer = undefined
    want.push = true
    void kick()
  }, PUSH_EVERY)
}

function scheduleRetry() {
  clearTimeout(retryTimer)
  retryTimer = setTimeout(() => {
    want.push = true
    want.pull = true
    ensureWatching()
    void kick()
  }, RETRY_AFTER)
}

function pushNow() {
  clearTimeout(pushTimer)
  pushTimer = undefined
  want.push = true
  return kick()
}

/** A practice session or quiz round ended: send its answers soon instead of waiting for the 30-second timer. */
export function syncSoon() {
  if (!active() || Object.keys(saved.dirty).length === 0) return
  setTimeout(() => void pushNow(), 1000)
}

/** «Синхронізувати зараз»: pushes the changes and reads what changed in the cloud. */
export async function syncNow() {
  if (!active()) return
  want.pull = true
  ensureWatching()
  await pushNow()
}

// ---- sign-in and sign-out --------------------------------------------------------------------------------------

/** «Увійти через Google»: a redirect to Google (or, with the fake cloud, an instant sign-in). */
export async function signIn() {
  if (!CLOUD_AVAILABLE) return
  set({ error: null })
  if (import.meta.env.DEV && FAKE_CLOUD) {
    const a = await loadAdapter()
    await a.signInDirect?.()
    return
  }
  startGoogleSignIn(GOOGLE_CLIENT_ID)
}

/**
 * Signs out. Unsent changes are pushed first when possible. The data stays on the device (it still belongs to this
 * account) unless `erase` is set.
 */
export async function signOut({ erase = false }: { erase?: boolean } = {}) {
  if (active() && pendingCount() > 0 && isOnline()) {
    await Promise.race([pushNow(), new Promise((r) => setTimeout(r, 10_000))]).catch(() => {})
  }
  stopWatching()
  clearTimeout(pushTimer)
  pushTimer = undefined
  saved.signedIn = false
  persist()
  await adapter?.signOut()
  if (erase) await eraseDevice()
  set({ user: null, status: 'off', conflict: null, error: null })
}

async function eraseDevice() {
  await clearAll()
  saved.owner = null
  saved.known = {}
  saved.dirty = {}
  saved.last = null
  seq.clear()
  persist()
}

/**
 * The answer to «на пристрої дані іншого акаунта»:
 * - `replace`: erase this device's data and take the signed-in account's cloud data;
 * - `merge`: give the device's data to the signed-in account as well (both accounts keep what they had);
 * - `cancel`: sign out again, leaving everything as it was.
 */
export async function resolveConflict(choice: 'replace' | 'merge' | 'cancel') {
  const user = state.user
  if (!user || !state.conflict) return
  if (choice === 'cancel') {
    stopWatching()
    saved.signedIn = false
    persist()
    await adapter?.signOut()
    set({ user: null, conflict: null, status: 'off' })
    return
  }
  if (choice === 'replace') await eraseDevice()
  else {
    saved.dirty = {}
    seq.clear()
  }
  saved.owner = null
  set({ conflict: null })
  await begin(user, true)
}

// ---- start-up --------------------------------------------------------------------------------------------------

function start() {
  if (!CLOUD_AVAILABLE) return
  const back = googleReturn
  if (back && 'token' in back) {
    signingIn = true
    set({ loading: true, status: 'connecting' })
    loadAdapter()
      .then((a) => a.signInWithToken(back.token))
      .catch((e) => {
        signingIn = false
        console.warn('Lexo sign-in:', e)
        set({ loading: false, status: 'error', error: { kind: 'signIn' } })
      })
  } else if (back && 'error' in back && back.error !== 'access_denied') {
    set({ error: { kind: back.error === 'state' ? 'staleLink' : 'googleIncomplete' } })
  }
  if (saved.signedIn && !signingIn)
    loadAdapter().catch((e) => {
      console.warn('Lexo sync:', e)
      set({ loading: false, status: 'offline' })
    })

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && active() && pendingCount() > 0) void pushNow()
  })
  onOnlineChange(() => {
    if (!active()) return
    if (isOnline()) {
      want.pull = true
      ensureWatching()
      void pushNow()
    } else set({ status: 'offline' })
  })
}

start()

if (import.meta.env.DEV) Object.assign(window, { __lexoSync: { state: getSyncState, syncNow, signIn, signOut, saved } })
