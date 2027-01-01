/**
 * Google sign-in by a full-page redirect, as in MyWatchShelf and Kitchen Diary: no pop-ups (phones and installed PWAs
 * block them) and no SDK. Google returns a signed id_token (who signed in) and an access token for the app's own
 * hidden folder on the person's Google Drive (`drive.appdata`) in the URL hash; lib/store/drive.ts uses that token.
 *
 * The app uses HashRouter, so the returned `#access_token=…&state=…` would be read as a route. This module is
 * imported first in main.tsx: it takes the tokens out of the address and puts back the route the user signed in from
 * before the router starts.
 *
 * A browser app gets no refresh token: the access token lives about an hour. Once per launch lib/store/sync.ts may
 * renew it with a silent redirect (`prompt=none`); when Google wants the person, sync waits for «Оновити вхід».
 */

import { t } from '../i18n'
import { GOOGLE_CLIENT_ID } from './cloudConfig'

const STATE = 'lexo.oauthState'
const NONCE = 'lexo.oauthNonce'
const SILENT = 'lexo.oauthSilent'
const RETURN = 'lexo.returnTo'
/** Where the session is kept in localStorage; other tabs follow it through the `storage` event. */
export const SESSION_KEY = 'lexo.google'
const COOKIE = 'lexo_state'

/** The app's own hidden folder on the person's Drive; no other file of theirs is visible to the app. */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata'

export interface GoogleUser {
  uid: string
  name: string
  email: string | null
  photo: string | null
}

/** Who is signed in on this device and the current access token (`expires` in ms; it may be in the past). */
export interface GoogleSession {
  user: GoogleUser
  access: string
  expires: number
}

export type GoogleReturn = { session: GoogleSession; silent: boolean } | { error: string; silent: boolean } | null

function secure() {
  return location.protocol === 'https:' ? '; Secure' : ''
}

/** A route hash that is safe to put back: `#/…` with no token-like parts. */
function safeRoute(hash: string | null): string {
  if (!hash || !/^#\/[\w\-/?=&%.]*$/.test(hash) || /token|state=/.test(hash)) return ''
  return hash
}

function take(key: string): string | null {
  try {
    const v = localStorage.getItem(key)
    localStorage.removeItem(key)
    return v
  } catch {
    return null
  }
}

export function loadSession(): GoogleSession | null {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as Partial<GoogleSession> | null
    return s && s.user && typeof s.user.uid === 'string' && typeof s.access === 'string' && typeof s.expires === 'number' ? (s as GoogleSession) : null
  } catch {
    return null
  }
}

export function saveSession(s: GoogleSession | null) {
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s))
    else localStorage.removeItem(SESSION_KEY)
  } catch {
    /* storage blocked: the sign-in lasts until the page is closed */
  }
}

/** The claims of an id_token. It came straight from Google over TLS with our one-time `state`, so it is not verified again. */
function claims(jwt: string): Record<string, unknown> | null {
  try {
    const bin = atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))
    const v = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))) as unknown
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function sessionOf(p: URLSearchParams, nonce: string | null): GoogleSession | string {
  const access = p.get('access_token')
  const c = claims(p.get('id_token') ?? '')
  if (!access || !c || typeof c.sub !== 'string') return 'unknown'
  // The token must be issued to this app and answer this very request.
  if (c.aud !== GOOGLE_CLIENT_ID || (nonce !== null && c.nonce !== nonce)) return 'state'
  // Google lets the person untick a permission on the consent screen.
  if (!(p.get('scope') ?? '').split(/[\s+]+/).includes(DRIVE_SCOPE)) return 'scope'
  const seconds = Number(p.get('expires_in'))
  const str = (v: unknown) => (typeof v === 'string' && v ? v : null)
  return {
    user: { uid: c.sub, name: str(c.name) ?? '', email: str(c.email), photo: str(c.picture) },
    access,
    // A minute less, so a request never leaves with a token that dies on the way.
    expires: Date.now() + (Number.isFinite(seconds) && seconds > 0 ? seconds : 3600) * 1000 - 60_000,
  }
}

function takeReturn(): GoogleReturn {
  if (typeof location === 'undefined') return null
  const h = location.hash.slice(1)
  if (!/(^|&)(access_token|id_token|error)=/.test(h) || !/(^|&)state=/.test(h)) return null
  const p = new URLSearchParams(h)
  const back = safeRoute(take(RETURN))
  // The tokens must not stay in the address (history, screenshots, the router).
  history.replaceState(null, '', location.pathname + location.search + (back || '#/'))
  // `state` is a one-time ticket: a token slipped in by a link does not match it. It is kept both in storage and in
  // a cookie, because an installed PWA may finish the sign-in in another browsing context.
  const expected = new Set<string>()
  const stored = take(STATE)
  if (stored) expected.add(stored)
  const nonce = take(NONCE)
  const silent = take(SILENT) === '1'
  const fromCookie = document.cookie.match(new RegExp(`(?:^|; )${COOKIE}=([0-9a-f]{32})`))?.[1]
  if (fromCookie) expected.add(fromCookie)
  document.cookie = `${COOKIE}=; Max-Age=0; Path=/; SameSite=Lax${secure()}`
  if (!expected.has(p.get('state') ?? '')) return { error: 'state', silent }
  if (p.has('error')) return { error: p.get('error') ?? 'unknown', silent }
  const session = sessionOf(p, nonce)
  if (typeof session === 'string') return { error: session, silent }
  // Saved here, before lib/store/sync.ts loads the Drive code, so that code starts with the new person at once.
  saveSession(session)
  return { session, silent }
}

/** What the Google redirect brought back on this page load (read once, at start-up). */
export const googleReturn: GoogleReturn = takeReturn()

function random() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Leaves the page for Google; it comes back to this address with the tokens. `hint` (an email) skips the account
 * picker; `silent` asks for new tokens without showing anything, and comes back with an error when Google needs the
 * person.
 */
export function startGoogleSignIn(clientId: string, { silent = false, hint = null }: { silent?: boolean; hint?: string | null } = {}) {
  const state = random()
  const nonce = random()
  try {
    localStorage.setItem(STATE, state)
    localStorage.setItem(NONCE, nonce)
    localStorage.setItem(RETURN, safeRoute(location.hash))
    if (silent) localStorage.setItem(SILENT, '1')
    else localStorage.removeItem(SILENT)
  } catch {
    throw new Error(t('signIn.noStorage'))
  }
  document.cookie = `${COOKIE}=${state}; Max-Age=900; Path=/; SameSite=Lax${secure()}`
  const q = new URLSearchParams({
    client_id: clientId,
    // Must be listed exactly as an authorised redirect URI of the OAuth client.
    redirect_uri: location.origin + location.pathname,
    response_type: 'id_token token',
    scope: `openid email profile ${DRIVE_SCOPE}`,
    include_granted_scopes: 'true',
    nonce,
    state,
  })
  if (silent) q.set('prompt', 'none')
  else if (!hint) q.set('prompt', 'select_account')
  if (hint) q.set('login_hint', hint)
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q.toString())
}
