import { createStore, get, set as idbSet, type UseStore } from 'idb-keyval'
import { isOnline, onOnlineChange } from '../offline'
import type { CloudAdapter, CloudUser, RawMeta } from './cloud'
import { DB_NAME } from './local'
import { META, type CloudPack } from './packs'

/**
 * Dev only: a cloud kept in this browser, for exercising sync without a Firebase project (`?mock=1&cloud=<name>`,
 * see lib/cloudConfig.ts). Documents live in the IndexedDB database `lexo-fake-cloud`, shared by every tab, so a
 * second "device" (`&device=b`, another local database) syncs with the first one. Transactions are serialised with a
 * Web Lock; `meta` changes reach other tabs through a BroadcastChannel. `__lexoOnline(false)` makes it unreachable.
 */

const CHANNEL = 'lexo-fake-cloud'
const delay = () => new Promise((r) => setTimeout(r, 120))

function unavailable() {
  return Object.assign(new Error('The fake cloud is offline.'), { code: 'unavailable' })
}

export function createFakeCloud(signInAs: string): CloudAdapter {
  const docs: UseStore = createStore('lexo-fake-cloud', 'docs')
  const authKey = `lexo.fakeAuth.${DB_NAME}`
  const users = new Set<(u: CloudUser | null) => void>()
  const metaWatchers = new Set<() => void>()
  const channel = new BroadcastChannel(CHANNEL)
  channel.onmessage = () => metaWatchers.forEach((fn) => fn())

  const current = (): CloudUser | null => {
    try {
      return JSON.parse(localStorage.getItem(authKey) ?? 'null') as CloudUser | null
    } catch {
      return null
    }
  }
  const announce = () => {
    const u = current()
    users.forEach((fn) => fn(u))
  }
  const key = (uid: string, name: string) => `${uid}/${name}`

  async function check() {
    await delay()
    if (!isOnline()) throw unavailable()
  }

  return {
    onUser(cb) {
      users.add(cb)
      setTimeout(() => cb(current()), 50)
      return () => users.delete(cb)
    },
    async signInWithToken() {
      throw new Error('The fake cloud signs in directly.')
    },
    async signInDirect() {
      const user: CloudUser = { uid: `fake-${signInAs}`, name: signInAs[0].toUpperCase() + signInAs.slice(1), email: `${signInAs}@example.test`, photo: null }
      localStorage.setItem(authKey, JSON.stringify(user))
      announce()
    },
    async signOut() {
      localStorage.removeItem(authKey)
      announce()
    },
    watchMeta(uid, cb, onError) {
      let stopped = false
      const read = () => {
        if (!isOnline()) return
        get<RawMeta>(key(uid, META), docs)
          .then((m) => !stopped && cb(m ?? null, false))
          .catch(onError)
      }
      metaWatchers.add(read)
      // Like Firestore's listener, catch up when the connection returns.
      const off = onOnlineChange(read)
      read()
      return () => {
        stopped = true
        metaWatchers.delete(read)
        off()
      }
    },
    async readPack(uid, name) {
      await check()
      return (await get<CloudPack>(key(uid, name), docs)) ?? null
    },
    async transact(uid, names, fn) {
      await check()
      return navigator.locks.request(CHANNEL, async () => {
        const meta = (await get<RawMeta>(key(uid, META), docs)) ?? null
        const packs = await Promise.all(names.map(async (n) => (await get<CloudPack>(key(uid, n), docs)) ?? null))
        const out = fn(meta, packs)
        for (const [name, pack] of out.writes) await idbSet(key(uid, name), { rev: pack.rev, data: pack.data }, docs)
        if (out.meta) {
          await idbSet(key(uid, META), out.meta, docs)
          channel.postMessage('meta')
          // The channel does not echo to the tab that posted; this tab's watchers learn from the write itself.
          metaWatchers.forEach((w) => w())
        }
        return out.result
      })
    },
  }
}
