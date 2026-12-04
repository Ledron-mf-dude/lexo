import { initializeApp } from 'firebase/app'
import { browserLocalPersistence, GoogleAuthProvider, indexedDBLocalPersistence, initializeAuth, onAuthStateChanged, signInWithCredential, signOut } from 'firebase/auth'
import { doc, getDoc, getFirestore, onSnapshot, runTransaction, type Firestore } from 'firebase/firestore'
import type { FirebaseConfig } from '../cloudConfig'
import type { CloudAdapter, CloudUser, RawMeta } from './cloud'
import { META, type CloudPack } from './packs'

/**
 * Firestore as the cloud of sync.ts. This module is imported dynamically (only for someone who signs in), so guests
 * never download the Firebase SDK. Only Auth and Firestore are used; documents are `users/{uid}/packs/{name}`
 * (rules: firestore.rules at the repository root).
 */

function packOf(data: unknown): CloudPack | null {
  const d = data as Partial<CloudPack> | undefined
  return d && typeof d.data === 'string' ? { rev: typeof d.rev === 'number' ? d.rev : 0, data: d.data } : null
}

export async function createFirestoreCloud(config: FirebaseConfig): Promise<CloudAdapter> {
  const app = initializeApp(config, 'lexo')
  // No popup/redirect resolver: sign-in is our own redirect (lib/googleSignIn.ts), which keeps the SDK smaller.
  const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] })
  const db: Firestore = getFirestore(app)
  const ref = (uid: string, name: string) => doc(db, 'users', uid, 'packs', name)

  const toUser = (u: { uid: string; displayName: string | null; email: string | null; photoURL: string | null }): CloudUser => ({
    uid: u.uid,
    name: u.displayName ?? '',
    email: u.email,
    photo: u.photoURL,
  })

  return {
    onUser: (cb) => onAuthStateChanged(auth, (u) => cb(u ? toUser(u) : null)),
    signInWithToken: async (idToken) => {
      await signInWithCredential(auth, GoogleAuthProvider.credential(idToken))
    },
    signOut: () => signOut(auth),
    watchMeta: (uid, cb, onError) =>
      onSnapshot(
        ref(uid, META),
        (snap) => cb(snap.exists() ? (snap.data() as RawMeta) : null, snap.metadata.fromCache),
        (e) => onError(e),
      ),
    readPack: async (uid, name) => {
      const snap = await getDoc(ref(uid, name))
      return snap.exists() ? packOf(snap.data()) : null
    },
    transact: (uid, names, fn) =>
      runTransaction(db, async (tx) => {
        const metaSnap = await tx.get(ref(uid, META))
        const snaps = await Promise.all(names.map((n) => tx.get(ref(uid, n))))
        const out = fn(
          metaSnap.exists() ? (metaSnap.data() as RawMeta) : null,
          snaps.map((s) => (s.exists() ? packOf(s.data()) : null)),
        )
        const at = Date.now()
        for (const [name, pack] of out.writes) tx.set(ref(uid, name), { rev: pack.rev, data: pack.data, at })
        if (out.meta) tx.set(ref(uid, META), { schema: out.meta.schema, packs: out.meta.packs, at })
        return out.result
      }),
  }
}
