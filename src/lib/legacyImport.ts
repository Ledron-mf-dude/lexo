import type { SupabaseClient } from '@supabase/supabase-js'
import { isOnline } from './offline'
import { flush, merge, raw, ready } from './store/local'
import { LEGACY_TABLES, planLegacyImport, type DeviceRecords, type LegacyData, type LegacyTable } from './store/legacy'
import { syncSoon } from './store/sync'

/**
 * «Перенести дані зі старого акаунта» (docs/PLAN-guest-and-languages.md, §3.7): signs in to the old Supabase project
 * with email and password, reads every table of the account and merges it into the local store
 * (lib/store/legacy.ts decides what is new). supabase-js is imported only here, when the import starts, so it stays
 * out of the main bundle. Its session lives in memory and is signed out at the end; nothing of it is kept.
 *
 * In dev mock mode (`?mock=1`) the project is a fake one (src/dev/legacyMock.ts).
 */

const env = import.meta.env
const MOCK = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('mock')
export const LEGACY_MOCK_URL = 'https://legacy-mock.supabase.co'

const URL_ = (MOCK ? LEGACY_MOCK_URL : env.VITE_SUPABASE_URL) as string | undefined
const KEY = (MOCK ? 'mock-publishable-key' : env.VITE_SUPABASE_PUBLISHABLE_KEY) as string | undefined

/** The old project is configured in this build, so the import can be offered. */
export const LEGACY_AVAILABLE = Boolean(URL_ && KEY)

/** PostgREST returns at most this many rows per request (the project's `max-rows`). */
const PAGE = 1000

export class LegacyError extends Error {}

export interface LegacyProgress {
  table: LegacyTable
  /** Rows read so far from this table. */
  read: number
  /** Rows in the table, when the server said. */
  total: number | null
}

export interface LegacyResult {
  email: string | null
  /** Rows read per table. */
  read: Record<LegacyTable, number>
  /** Records added to the device (new or newer than its copy). */
  added: { words: number; tags: number; progress: number; reviews: number; answers: number }
  /** Old words and tags matched to the device's own by term or name. */
  matched: { words: number; tags: number }
}

const PAUSED =
  'Сервер старого акаунта не відповідає. Найчастіше це означає, що проєкт Supabase призупинено через неактивність: його треба відновити в панелі Supabase. Спробуйте пізніше.'
const OFFLINE = 'Немає з’єднання з інтернетом. Підключіться до мережі й спробуйте ще раз.'

/** A message for the user from a failed auth or REST call. */
function describe(e: { status?: number; code?: string; message?: string } | null | undefined, stage: 'auth' | 'read'): string {
  if (!isOnline()) return OFFLINE
  const status = e?.status ?? 0
  const code = e?.code ?? ''
  const message = (e?.message ?? '').toLowerCase()
  // A paused project answers 540; an unreachable one (or one without CORS headers while paused) fails the fetch.
  if (status === 0 || status === 540 || status >= 500 || message.includes('failed to fetch') || message.includes('networkerror') || message.includes('load failed'))
    return PAUSED
  if (status === 429 || code === 'over_request_rate_limit') return 'Забагато спроб входу. Зачекайте кілька хвилин і спробуйте ще раз.'
  if (stage === 'auth') {
    if (code === 'invalid_credentials' || message.includes('invalid login credentials')) return 'Неправильна пошта або пароль.'
    if (code === 'email_not_confirmed') return 'Пошту цього акаунта так і не підтвердили, тому вхід неможливий.'
    if (code === 'user_banned') return 'Цей акаунт заблоковано.'
    if (code === 'refresh_token_not_found' || code === 'session_expired' || message.includes('refresh token')) return 'Збережений вхід застарів. Увійдіть поштою й паролем.'
  }
  if (status === 401 || status === 403) return 'Старий сервер не прийняв вхід. Увійдіть ще раз.'
  return `Не вдалося ${stage === 'auth' ? 'увійти' : 'прочитати дані'}: ${e?.message || 'невідома помилка'}.`
}

/** The ref of the project, as in its storage key `sb-<ref>-auth-token`. */
function projectRef(): string | null {
  try {
    return URL_ ? new URL(URL_).hostname.split('.')[0] : null
  } catch {
    return null
  }
}

/** The session the old app left in this browser, if any: the import can then go without a password. */
export function storedLegacySession(): { email: string | null; access_token: string; refresh_token: string } | null {
  const ref = projectRef()
  if (!ref) return null
  try {
    const v = JSON.parse(localStorage.getItem(`sb-${ref}-auth-token`) ?? 'null') as {
      access_token?: string
      refresh_token?: string
      user?: { email?: string }
      currentSession?: { access_token?: string; refresh_token?: string; user?: { email?: string } }
    } | null
    const s = v?.currentSession ?? v
    return s?.access_token && s.refresh_token ? { email: s.user?.email ?? null, access_token: s.access_token, refresh_token: s.refresh_token } : null
  } catch {
    return null
  }
}

/** Removes the session the old app kept in this browser, once its data is on the device. */
export function forgetLegacySession() {
  const ref = projectRef()
  try {
    if (ref) {
      localStorage.removeItem(`sb-${ref}-auth-token`)
      localStorage.removeItem(`sb-${ref}-auth-token-code-verifier`)
    }
  } catch {
    /* storage blocked */
  }
}

async function client(): Promise<SupabaseClient> {
  if (!URL_ || !KEY) throw new LegacyError('Перенесення не налаштоване в цій збірці.')
  const { createClient } = await import('@supabase/supabase-js')
  return createClient(URL_, KEY, {
    // The session lives only in memory, for this import.
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

async function readTable(sb: SupabaseClient, table: LegacyTable, onProgress: (p: LegacyProgress) => void): Promise<unknown[]> {
  const rows: unknown[] = []
  let total: number | null = null
  onProgress({ table, read: 0, total })
  // Pages of up to PAGE rows in a stable order. The loop stops on an empty page or once `total` is reached, so a
  // project whose max-rows is below PAGE still gives every row.
  for (;;) {
    let q = sb.from(table).select('*', rows.length === 0 ? { count: 'exact' } : undefined)
    q = table === 'word_tags' ? q.order('word_id').order('tag_id') : q.order('id')
    const res = await q.range(rows.length, rows.length + PAGE - 1)
    if (res.error) throw new LegacyError(describe({ status: res.status, code: res.error.code, message: res.error.message }, 'read'))
    if (rows.length === 0 && typeof res.count === 'number') total = res.count
    const page = res.data ?? []
    rows.push(...page)
    onProgress({ table, read: rows.length, total })
    if (page.length === 0 || (total !== null && rows.length >= total)) break
  }
  return rows
}

export type LegacySignIn = { email: string; password: string } | { stored: true }

/**
 * Signs in, reads every table, merges it into the device and signs out. Throws a LegacyError with a message for the
 * user. The imported records count as changes made here, so a signed-in device sends them to its cloud.
 */
export async function importLegacy(how: LegacySignIn, onProgress: (p: LegacyProgress) => void): Promise<LegacyResult> {
  if (!isOnline()) throw new LegacyError(OFFLINE)
  let sb: SupabaseClient
  try {
    sb = await client()
  } catch (e) {
    if (e instanceof LegacyError) throw e
    // The chunk of supabase-js could not be downloaded.
    throw new LegacyError(OFFLINE)
  }
  let email: string | null = null
  try {
    if ('stored' in how) {
      const s = storedLegacySession()
      if (!s) throw new LegacyError('Збереженого входу вже немає. Увійдіть поштою й паролем.')
      const { data, error } = await sb.auth.setSession({ access_token: s.access_token, refresh_token: s.refresh_token })
      if (error || !data.session) throw new LegacyError(describe(error, 'auth'))
      email = data.session.user.email ?? s.email
    } else {
      const { data, error } = await sb.auth.signInWithPassword({ email: how.email.trim(), password: how.password })
      if (error || !data.session) throw new LegacyError(describe(error, 'auth'))
      email = data.session.user.email ?? how.email.trim()
    }

    const data = {} as Record<LegacyTable, unknown[]>
    for (const t of LEGACY_TABLES) data[t] = await readTable(sb, t, onProgress)

    await ready()
    const device: DeviceRecords = { words: raw('words'), tags: raw('tags'), progress: raw('progress'), reviews: raw('reviews'), answers: raw('answers') }
    const plan = planLegacyImport(data as unknown as LegacyData, device)
    // Tags before words, words before their schedules and logs.
    for (const c of ['tags', 'words', 'progress', 'reviews', 'answers'] as const) if (plan.recs[c].length > 0) merge(c, plan.recs[c] as never, { local: true })
    await flush()
    syncSoon()
    forgetLegacySession()
    return {
      email,
      read: Object.fromEntries(LEGACY_TABLES.map((t) => [t, data[t].length])) as Record<LegacyTable, number>,
      added: {
        words: plan.recs.words.length,
        tags: plan.recs.tags.length,
        progress: plan.recs.progress.length,
        reviews: plan.recs.reviews.length,
        answers: plan.recs.answers.length,
      },
      matched: plan.matched,
    }
  } catch (e) {
    if (e instanceof LegacyError) throw e
    throw new LegacyError(describe(e as { message?: string }, 'read'))
  } finally {
    // Ends the session on the server too; it was never stored in the browser.
    await sb.auth.signOut({ scope: 'local' }).catch(() => {})
  }
}
