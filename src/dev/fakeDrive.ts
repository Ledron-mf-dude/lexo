import { createStore, del, entries, get, set as idbSet, type UseStore } from 'idb-keyval'
import { loadSession, saveSession, type GoogleSession } from '../lib/googleSignIn'
import { isOnline } from '../lib/offline'

/**
 * Dev only: a stand-in for the Google Drive API, so the real Drive adapter (lib/store/drive.ts) can be exercised
 * without a Google project (`?mock=1&drive=<name>`, see lib/cloudConfig.ts). It answers `fetch` to the Drive
 * addresses from the IndexedDB database `lexo-fake-drive`, shared by every tab, so a second "device" (`&device=b`)
 * syncs with the first one. «Увійти» signs in at once as `<name>` with a token that lasts an hour.
 *
 * `__lexoDrive` in the console: `files()`, `expire()` (the token runs out, as after an hour), `revoke()` (Drive
 * answers 401), `wipe()` (the person cleared the app's data), `twin(name)` (a second file with a pack's name),
 * `slow(ms)`.
 */

const API = 'https://www.googleapis.com/drive/v3/files'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files'

interface FakeFile {
  id: string
  name: string
  createdTime: string
  appProperties: Record<string, string>
  body: string
}

const store: UseStore = createStore('lexo-fake-drive', 'files')
const key = (uid: string, id: string) => `${uid}/${id}`
let delay = 120
let revoked = false

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

async function filesOf(uid: string): Promise<FakeFile[]> {
  return (await entries<string, FakeFile>(store)).filter(([k]) => k.startsWith(`${uid}/`)).map(([, f]) => f)
}

/** The two parts of a `multipart/related` upload: the metadata and the file body. */
function parts(body: string, contentType: string): [Partial<FakeFile> & { parents?: string[] }, string] {
  const boundary = /boundary=(.+)$/.exec(contentType)?.[1] ?? ''
  const [, meta, data] = body.split(`--${boundary}`)
  const content = (part: string) => part.slice(part.indexOf('\r\n\r\n') + 4).replace(/\r\n$/, '')
  return [JSON.parse(content(meta)) as Partial<FakeFile>, content(data)]
}

async function answer(url: URL, init: RequestInit): Promise<Response> {
  await new Promise((r) => setTimeout(r, delay))
  if (!isOnline()) throw new TypeError('The fake Drive is offline.')
  const auth = (init.headers as Record<string, string> | undefined)?.Authorization ?? ''
  const [, uid, expires] = /^Bearer fake:([\w-]+):(\d+)$/.exec(auth) ?? []
  if (!uid || revoked || Number(expires) < Date.now()) return json({ error: { errors: [{ reason: 'authError' }] } }, 401)
  const method = (init.method ?? 'GET').toUpperCase()
  const base = url.origin + url.pathname
  const upload = base.startsWith(UPLOAD)
  const id = base.slice((upload ? UPLOAD : API).length + 1)

  if (upload) {
    const [meta, body] = parts(String(init.body), (init.headers as Record<string, string>)['Content-Type'] ?? '')
    if (method === 'POST') {
      const file: FakeFile = { id: crypto.randomUUID(), name: meta.name ?? '', createdTime: new Date().toISOString(), appProperties: meta.appProperties ?? {}, body }
      await idbSet(key(uid, file.id), file, store)
      return json({ id: file.id, createdTime: file.createdTime })
    }
    const file = await get<FakeFile>(key(uid, id), store)
    if (!file) return json({ error: { errors: [{ reason: 'notFound' }] } }, 404)
    await idbSet(key(uid, id), { ...file, appProperties: { ...file.appProperties, ...meta.appProperties }, body }, store)
    return json({ id, createdTime: file.createdTime })
  }
  if (!id) {
    const files = (await filesOf(uid)).map(({ id, name, createdTime, appProperties }) => ({ id, name, createdTime, appProperties }))
    return json({ files })
  }
  const file = await get<FakeFile>(key(uid, id), store)
  if (method === 'DELETE') {
    await del(key(uid, id), store)
    return new Response(null, { status: 204 })
  }
  if (!file) return json({ error: { errors: [{ reason: 'notFound' }] } }, 404)
  return new Response(file.body, { status: 200 })
}

let installed = false

/** Routes `fetch` to the Drive addresses into the fake; everything else goes to the network as usual. */
export function installFakeDrive() {
  if (installed) return
  installed = true
  const real = window.fetch.bind(window)
  window.fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    return url.startsWith(API) || url.startsWith(UPLOAD) ? answer(new URL(url), init ?? {}) : real(input, init)
  }
  const uid = () => loadSession()?.user.uid ?? ''
  Object.assign(window, {
    __lexoDrive: {
      files: async () => (await filesOf(uid())).map((f) => ({ name: f.name, rev: f.appProperties.rev, bytes: f.body.length, id: f.id })),
      expire: () => {
        const s = loadSession()
        if (s) saveSession({ ...s, expires: 0 })
      },
      revoke: (on = true) => {
        revoked = on
      },
      wipe: async () => {
        for (const f of await filesOf(uid())) await del(key(uid(), f.id), store)
      },
      twin: async (name: string) => {
        const f = (await filesOf(uid())).find((x) => x.name === `${name}.json`)
        if (f) await idbSet(key(uid(), `twin-${f.id}`), { ...f, id: `twin-${f.id}`, createdTime: new Date().toISOString(), body: '[]', appProperties: { ...f.appProperties, rev: '1' } }, store)
      },
      slow: (ms: number) => {
        delay = ms
      },
    },
  })
}

/** «Увійти»: the session a Google redirect would have brought back, for the made-up person `<name>`. */
export function signInFake(name: string) {
  const uid = `fake-${name}`
  const expires = Date.now() + 3_600_000
  const session: GoogleSession = {
    user: { uid, name: name[0].toUpperCase() + name.slice(1), email: `${name}@example.test`, photo: null },
    access: `fake:${uid}:${expires}`,
    expires,
  }
  saveSession(session)
}
