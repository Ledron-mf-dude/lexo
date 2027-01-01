import type { CloudPack } from './packs'

/**
 * What the sync engine (sync.ts) needs from a cloud: sign-in state, reading a pack, a transaction over `meta` and some
 * packs, and a view of `meta` (the revision of every pack). Google Drive implements it (drive.ts: the app's hidden
 * folder on the person's own Drive), and so does the dev fake cloud (fakeCloud.ts).
 */

export interface CloudUser {
  uid: string
  name: string
  email: string | null
  photo: string | null
}

/** `meta` as stored: schema version and pack revisions. */
export interface RawMeta {
  schema?: unknown
  packs?: unknown
}

export interface TransactionResult<T> {
  /** The new `meta`, or null to leave it as it is (nothing was written). */
  meta: { schema: number; packs: Record<string, number> } | null
  /** Packs to write. */
  writes: Map<string, CloudPack>
  /** Returned from `transact` once the writes are committed. */
  result: T
}

export interface CloudAdapter {
  /** Reports the signed-in user, or null, now and on every change. Returns the unsubscribe function. */
  onUser(cb: (user: CloudUser | null) => void): () => void
  /** Signs in without leaving the page (the fake cloud); undefined when sign-in is a redirect (lib/googleSignIn.ts). */
  signInDirect?(): Promise<void>
  signOut(): Promise<void>
  /** Watches `meta` (Drive: asks for it every few minutes); `fromCache` snapshots are not the cloud's state. */
  watchMeta(uid: string, cb: (meta: RawMeta | null, fromCache: boolean) => void, onError: (e: unknown) => void): () => void
  /** Asks the cloud for `meta` now and reports it to the watchers; undefined when `meta` is watched live. */
  refresh?(uid: string): Promise<void>
  readPack(uid: string, name: string): Promise<CloudPack | null>
  /**
   * Reads `meta` and the named packs, then writes what `fn` returns. Drive cannot do this atomically (sync.ts copes
   * with an overwrite by another device). `fn` may run more than once, so it must only compute from its arguments.
   */
  transact<T>(uid: string, names: string[], fn: (meta: RawMeta | null, packs: (CloudPack | null)[]) => TransactionResult<T>): Promise<T>
}

/** An error with a code: `unavailable`, `auth` (the sign-in has expired), `permission-denied`, `quota`. */
export function errorCode(e: unknown): string {
  return typeof e === 'object' && e !== null && 'code' in e ? String((e as { code: unknown }).code) : ''
}
