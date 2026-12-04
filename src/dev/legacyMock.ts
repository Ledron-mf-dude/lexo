import { LEGACY_MOCK_URL } from '../lib/legacyImport'

/**
 * A fake old Supabase project for the import screen in dev mock mode (`?mock=1`): `fetch` to LEGACY_MOCK_URL is
 * answered here with generated rows, so the import can be tried without the real project.
 *
 * - Any email and password sign in, except: password `wrong` (wrong password), an email starting with `paused`
 *   (a paused project, HTTP 540) and one starting with `down` (the server cannot be reached).
 * - More than 1000 rows in `words`, `progress`, `word_tags`, `review_log` and `exercise_log`, served 1000 at a time
 *   like PostgREST's max-rows, so the import has to page.
 * - The rows are the same on every run, so a second import must add nothing.
 * - `__lexoLegacySession()` puts an old-app session into localStorage, to try the import without a password.
 */
export function installLegacyMock() {
  const DAY = 86_400_000
  const start = Date.UTC(2025, 0, 1)
  const uuid = (kind: number, i: number) => `00000000-0000-4000-8${kind}00-${String(i).padStart(12, '0')}`
  const terms = ['get up', 'abandon', 'brisk', 'cautious', 'diligent', 'eager', 'feasible', 'grumble', 'hinder', 'impartial', 'jeopardy', 'keen']

  const tags = [
    { id: uuid(1, 1), user_id: 'u', name: 'phrasal verbs', color: '#7c9bff' },
    { id: uuid(1, 2), user_id: 'u', name: 'old lesson 1', color: '#fbbf24' },
    { id: uuid(1, 3), user_id: 'u', name: 'old lesson 2', color: null },
    { id: uuid(1, 4), user_id: 'u', name: 'exam', color: '#5eead4' },
  ]
  const words = Array.from({ length: 1150 }, (_, i) => ({
    id: uuid(2, i),
    user_id: 'u',
    term: i < terms.length ? terms[i] : `${terms[i % terms.length]} ${Math.floor(i / terms.length)}`,
    translation: `переклад ${i}`,
    definition: i % 3 === 0 ? 'a word from the old account' : null,
    example: i % 2 === 0 ? `This is the old example number ${i}.` : null,
    created_at: new Date(start + i * 3600_000).toISOString(),
    audio_url: null,
    ipa: i % 5 === 0 ? '/ˈəʊld/' : null,
    pos: i % 5 === 0 ? 'noun' : null,
    note: null,
  }))
  const wordTags = words.flatMap((w, i) => [{ word_id: w.id, tag_id: tags[i % 4].id }, ...(i % 3 === 0 ? [{ word_id: w.id, tag_id: tags[(i + 1) % 4].id }] : [])])
  const now = Date.now()
  const progress = words.map((w, i) => ({
    id: uuid(3, i),
    word_id: w.id,
    user_id: 'u',
    ease_factor: 2.5 - (i % 4) * 0.1,
    interval_days: i % 10,
    repetitions: i % 5,
    due_at: new Date(now + ((i % 9) - 3) * DAY).toISOString(),
    last_reviewed: i % 4 === 0 ? null : new Date(start + 200 * DAY + i * 60_000).toISOString(),
    error_count: i % 7 === 0 ? 2 : 0,
    suspended_until: null,
    recall_ease_factor: 2.5,
    recall_interval_days: 0,
    recall_repetitions: 0,
    recall_due_at: null,
    recall_last_reviewed: null,
  }))
  const modes = ['choice', 'typing', 'flashcard', 'scramble']
  const reviewLog = Array.from({ length: 2400 }, (_, i) => ({
    id: uuid(4, i),
    word_id: words[i % words.length].id,
    user_id: 'u',
    mode: modes[i % 4],
    correct: i % 6 !== 0,
    reviewed_at: new Date(start + 150 * DAY + i * 3_000_000).toISOString(),
    given: i % 6 === 0 ? 'wrong option' : null,
  }))
  const exerciseLog = Array.from({ length: 1300 }, (_, i) => ({
    id: uuid(5, i),
    user_id: 'u',
    article_slug: 'present-simple',
    question_id: `present-simple-${(i % 12) + 1}`,
    correct: i % 4 !== 0,
    answered_at: new Date(start + 180 * DAY + i * 1_800_000).toISOString(),
  }))
  const tables: Record<string, Record<string, unknown>[]> = { words, tags, word_tags: wordTags, progress, review_log: reviewLog, exercise_log: exerciseLog }

  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  const user = (email: string) => ({ id: 'legacy-user', aud: 'authenticated', role: 'authenticated', email, app_metadata: {}, user_metadata: {}, created_at: new Date(start).toISOString() })
  const session = (email: string) => {
    const exp = Math.floor(Date.now() / 1000) + 3600
    return {
      access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'legacy-user', email, exp, role: 'authenticated' })}.sig`,
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: exp,
      refresh_token: 'legacy-refresh',
      user: user(email),
    }
  }
  const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })

  const realFetch = window.fetch.bind(window)
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init)
    if (!req.url.startsWith(LEGACY_MOCK_URL)) return realFetch(input, init)
    await new Promise((r) => setTimeout(r, 120))
    const url = new URL(req.url)
    const path = url.pathname

    if (path === '/auth/v1/token') {
      const body = (await req.json().catch(() => ({}))) as { email?: string; password?: string }
      if (url.searchParams.get('grant_type') === 'refresh_token') return json(session('stored@example.com'))
      const email = body.email ?? ''
      if (email.startsWith('down')) throw new TypeError('Failed to fetch')
      if (email.startsWith('paused')) return new Response('Project paused', { status: 540 })
      if (body.password === 'wrong') return json({ code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400)
      return json(session(email))
    }
    if (path === '/auth/v1/user') return json(user('stored@example.com'))
    if (path === '/auth/v1/logout') return new Response(null, { status: 204 })

    const table = path.match(/^\/rest\/v1\/(\w+)$/)?.[1]
    if (table && tables[table]) {
      const rows = tables[table]
      const offset = Number(url.searchParams.get('offset') ?? 0)
      const limit = Math.min(Number(url.searchParams.get('limit') ?? 1000), 1000)
      const page = rows.slice(offset, offset + limit)
      const range = page.length ? `${offset}-${offset + page.length - 1}` : '*'
      const exact = (req.headers.get('prefer') ?? '').includes('count=exact')
      return json(page, 200, { 'content-range': `${range}/${exact ? rows.length : '*'}` })
    }
    return json({ message: 'not found' }, 404)
  }

  Object.assign(window, {
    /** Leaves an old-app session in localStorage, as a browser that used the Supabase version would have. */
    __lexoLegacySession: () => localStorage.setItem('sb-legacy-mock-auth-token', JSON.stringify(session('stored@example.com'))),
  })
}
