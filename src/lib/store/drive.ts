import { loadSession, saveSession, SESSION_KEY, type GoogleSession } from '../googleSignIn'
import { isOnline, onOnlineChange } from '../offline'
import type { CloudAdapter, CloudUser, RawMeta } from './cloud'
import { validPackName, type CloudPack } from './packs'

/**
 * Google Drive as the cloud of sync.ts: the app's hidden folder (`appDataFolder`) on the person's own Drive, as in
 * Kitchen Diary. The author of the app has no database and sees nobody's data. This module is imported dynamically,
 * only for someone who signs in.
 *
 * - A pack is the file `<name>.json`; its body is the pack's JSON string, and its revision and the schema version
 *   are file properties (`appProperties`), written with the body in one request, so they never disagree.
 * - There is no `meta` file: the listing of the folder is the list of revisions. Drive does not push changes, so the
 *   folder is listed at start, every few minutes, when the tab is shown again and when the connection returns.
 * - Drive has no transactions and no conditional writes: two devices may overwrite each other's pack. sync.ts gives
 *   every write a revision no other device will pick and, when it later reads a pack that lacks records this device
 *   has, sends them again; so an overwrite heals by itself.
 * - Drive allows several files with one name (two devices creating the same pack at once). The oldest one wins on
 *   every device and the others are removed; their devices send their records again, as above.
 * - Signing out forgets the token on every tab of the device. It is not revoked at Google: that would end the
 *   person's sign-in on their other devices too; the token dies by itself within the hour.
 * - The access token lives about an hour (lib/googleSignIn.ts). Without a valid one every call fails with the code
 *   `auth` and sync waits for «Оновити вхід»; nothing on the device depends on it.
 */

const API = 'https://www.googleapis.com/drive/v3/files'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files'
const POLL_EVERY = 180_000
const POLL_GAP = 20_000
const TIMEOUT = 30_000
/** Files this tab wrote stay in its view for this long even when a listing does not show them yet. */
const OWN_FOR = 60_000

interface Entry {
  id: string
  rev: number
  schema: number
  created: string
}

interface ListedFile {
  id: string
  name: string
  createdTime?: string
  appProperties?: Record<string, string>
}

function storageReadable() {
  try {
    localStorage.getItem(SESSION_KEY)
    return true
  } catch {
    return false
  }
}

function coded(code: string, message = `Google Drive: ${code}`) {
  return Object.assign(new Error(message), { code })
}

export function createDriveCloud(): CloudAdapter {
  let session: GoogleSession | null = loadSession()
  const users = new Set<(u: CloudUser | null) => void>()
  const watchers = new Set<() => void>()
  let files = new Map<string, Entry>()
  const own = new Map<string, { entry: Entry; at: number }>()
  let listing: Promise<Map<string, Entry>> | null = null

  /**
   * Follows the stored session: another tab may have renewed the sign-in, signed out or signed in as someone else.
   * A sign-out there must end the session here at once, not when the token in memory runs out. Only when storage
   * itself cannot be read does the session in memory stand.
   */
  function follow() {
    if (!storageReadable()) return
    const stored = loadSession()
    const was = session?.user.uid ?? null
    session = stored
    if ((stored?.user.uid ?? null) === was) return
    files = new Map()
    own.clear()
    users.forEach((fn) => fn(toCloudUser(stored)))
  }
  window.addEventListener('storage', (e) => {
    if (e.key === null || e.key === SESSION_KEY) follow()
  })

  /** A valid access token of `uid`, or the `auth` error. */
  function token(uid: string): string {
    follow()
    if (!session || session.user.uid !== uid || session.expires <= Date.now()) throw coded('auth')
    return session.access
  }

  async function api(uid: string, url: string, init: RequestInit = {}): Promise<Response> {
    const access = token(uid)
    const abort = new AbortController()
    const timer = setTimeout(() => abort.abort(), TIMEOUT)
    let res: Response
    try {
      res = await fetch(url, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${access}` }, signal: abort.signal })
    } catch {
      throw coded('unavailable')
    } finally {
      clearTimeout(timer)
    }
    if (res.ok || res.status === 404) return res
    if (res.status === 401) {
      // Google no longer takes this token (revoked, or the clock is off): ask for a new sign-in.
      follow()
      if (session?.access === access) {
        session = { ...session, expires: 0 }
        saveSession(session)
      }
      throw coded('auth')
    }
    let reason = ''
    try {
      reason = String(((await res.json()) as { error?: { errors?: { reason?: string }[] } }).error?.errors?.[0]?.reason ?? '')
    } catch {
      /* no JSON body */
    }
    if (res.status === 429 || res.status >= 500 || /ratelimit/i.test(reason)) throw coded('unavailable')
    if (reason === 'storageQuotaExceeded') throw coded('quota')
    if (res.status === 403) throw coded('permission-denied', `Google Drive: 403 ${reason}`)
    throw coded('failed', `Google Drive: ${res.status} ${reason}`)
  }

  function remove(uid: string, id: string) {
    api(uid, `${API}/${id}`, { method: 'DELETE' }).catch(() => {})
  }

  /** The packs of the folder. Of several files with one name the oldest is the pack; the rest are removed. */
  function list(uid: string): Promise<Map<string, Entry>> {
    listing ??= (async () => {
      const found = new Map<string, Entry>()
      const twins: string[] = []
      let page = ''
      do {
        const q = new URLSearchParams({ spaces: 'appDataFolder', pageSize: '1000', fields: 'nextPageToken,files(id,name,createdTime,appProperties)' })
        if (page) q.set('pageToken', page)
        const res = await api(uid, `${API}?${q.toString()}`)
        if (!res.ok) throw coded('failed', 'Google Drive: the folder was not listed')
        const body = (await res.json()) as { nextPageToken?: string; files?: ListedFile[] }
        for (const f of body.files ?? []) {
          const name = f.name.replace(/\.json$/, '')
          if (!f.name.endsWith('.json') || !validPackName(name)) continue
          const entry: Entry = { id: f.id, rev: Number(f.appProperties?.rev) || 0, schema: Number(f.appProperties?.schema) || 0, created: f.createdTime ?? '' }
          const had = found.get(name)
          if (!had) found.set(name, entry)
          else if (entry.created < had.created || (entry.created === had.created && entry.id < had.id)) {
            twins.push(had.id)
            found.set(name, entry)
          } else twins.push(entry.id)
        }
        page = body.nextPageToken ?? ''
      } while (page)
      for (const id of twins) remove(uid, id)
      // A file this tab has just written may not be in the listing yet.
      const now = Date.now()
      for (const [name, o] of own) {
        if (now - o.at > OWN_FOR) own.delete(name)
        else if (!found.has(name)) found.set(name, o.entry)
      }
      files = found
      return found
    })().finally(() => {
      listing = null
    })
    return listing
  }

  function metaOf(m: Map<string, Entry>): RawMeta {
    const packs: Record<string, number> = {}
    let schema = 0
    for (const [name, e] of m) {
      packs[name] = e.rev
      schema = Math.max(schema, e.schema)
    }
    return { schema, packs }
  }

  async function read(uid: string, entry: Entry | undefined): Promise<CloudPack | null> {
    if (!entry) return null
    const res = await api(uid, `${API}/${entry.id}?alt=media`)
    return res.ok ? { rev: entry.rev, data: await res.text() } : null
  }

  async function write(uid: string, name: string, pack: CloudPack, schema: number) {
    const appProperties = { rev: String(pack.rev), schema: String(schema) }
    const boundary = `lexo-${crypto.randomUUID()}`
    const send = (existing: Entry | undefined) => {
      const meta = existing ? { appProperties } : { name: `${name}.json`, parents: ['appDataFolder'], appProperties }
      const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${pack.data}\r\n--${boundary}--`
      return api(uid, `${UPLOAD}${existing ? `/${existing.id}` : ''}?uploadType=multipart&fields=id,createdTime`, {
        method: existing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body,
      })
    }
    let res = await send(files.get(name))
    // The file was removed meanwhile (a twin, or the person cleared the app's data on Drive): create it anew.
    if (res.status === 404 && files.has(name)) res = await send(undefined)
    if (!res.ok) throw coded('failed', `Google Drive: ${name} was not written`)
    const f = (await res.json()) as { id: string; createdTime?: string }
    const entry: Entry = { id: f.id, rev: pack.rev, schema, created: f.createdTime ?? files.get(name)?.created ?? '' }
    files.set(name, entry)
    own.set(name, { entry, at: Date.now() })
  }

  const toCloudUser = (s: GoogleSession | null): CloudUser | null => (s ? { ...s.user } : null)

  return {
    onUser(cb) {
      users.add(cb)
      queueMicrotask(() => users.has(cb) && cb(toCloudUser(session)))
      return () => users.delete(cb)
    },
    async signOut() {
      session = null
      saveSession(null)
      files = new Map()
      own.clear()
      users.forEach((fn) => fn(null))
    },
    watchMeta(uid, cb, onError) {
      let stopped = false
      let last = 0
      const notify = () => !stopped && cb(metaOf(files), false)
      const stop = () => {
        stopped = true
        clearInterval(timer)
        watchers.delete(notify)
        document.removeEventListener('visibilitychange', onShow)
        offOnline()
      }
      const check = (force = false) => {
        if (stopped || !isOnline()) return
        if (!force && (document.visibilityState === 'hidden' || Date.now() - last < POLL_GAP)) return
        last = Date.now()
        list(uid).then(
          () => notify(),
          (e) => {
            if (stopped) return
            stop()
            onError(e)
          },
        )
      }
      const onShow = () => check()
      const timer = setInterval(check, POLL_EVERY)
      const offOnline = onOnlineChange(() => check())
      document.addEventListener('visibilitychange', onShow)
      watchers.add(notify)
      check(true)
      return stop
    },
    async refresh(uid) {
      await list(uid)
      watchers.forEach((w) => w())
    },
    async readPack(uid, name) {
      return read(uid, files.get(name) ?? (await list(uid)).get(name))
    },
    async transact(uid, names, fn) {
      const current = await list(uid)
      const packs = await Promise.all(names.map((n) => read(uid, current.get(n))))
      const out = fn(metaOf(current), packs)
      if (out.writes.size > 0) {
        const schema = out.meta?.schema ?? 0
        await Promise.all([...out.writes].map(([name, pack]) => write(uid, name, pack, schema)))
        watchers.forEach((w) => w())
      }
      return out.result
    },
  }
}
