import type { CloudPack } from './packs'

/**
 * What the sync engine (sync.ts) needs from a cloud: sign-in state, reading a pack, a transaction over `meta` and some
 * packs, and a live view of `meta`. Firestore implements it (firestore.ts), and so does the dev fake cloud
 * (fakeCloud.ts); a Google Drive adapter could later do the same (plan §2).
 *
 * Paths are `users/{uid}/packs/{name}`; `meta` is the pack named `meta`.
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
  /** Finishes a Google sign-in with the id_token brought back by the redirect. */
  signInWithToken(idToken: string): Promise<void>
  /** Signs in without leaving the page (the fake cloud); undefined when sign-in is a redirect. */
  signInDirect?(): Promise<void>
  signOut(): Promise<void>
  /** Watches `meta`; `fromCache` snapshots (no server answer yet) are not the cloud's state. */
  watchMeta(uid: string, cb: (meta: RawMeta | null, fromCache: boolean) => void, onError: (e: unknown) => void): () => void
  readPack(uid: string, name: string): Promise<CloudPack | null>
  /**
   * Reads `meta` and the named packs, then writes what `fn` returns, atomically. `fn` may run more than once
   * (a concurrent write retries the transaction), so it must only compute from its arguments.
   */
  transact<T>(uid: string, names: string[], fn: (meta: RawMeta | null, packs: (CloudPack | null)[]) => TransactionResult<T>): Promise<T>
}

/** An error with a code, as Firestore reports them (`unavailable`, `permission-denied`…). */
export function errorCode(e: unknown): string {
  return typeof e === 'object' && e !== null && 'code' in e ? String((e as { code: unknown }).code) : ''
}
