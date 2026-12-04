/**
 * Google sign-in by a full-page redirect, as in MyWatchShelf: no pop-ups (phones and installed PWAs block them) and
 * no Firebase redirect helper (it breaks when the site and the auth domain differ). Google returns a signed id_token
 * in the URL hash; lib/store/sync.ts hands it to Firebase (`signInWithCredential`).
 *
 * The app uses HashRouter, so the returned `#id_token=…&state=…` would be read as a route. This module is imported
 * first in main.tsx: it takes the token out of the address and puts back the route the user signed in from before
 * the router starts.
 */

const STATE = 'lexo.oauthState'
const RETURN = 'lexo.returnTo'
const COOKIE = 'lexo_state'

export type GoogleReturn = { token: string } | { error: string } | null

function secure() {
  return location.protocol === 'https:' ? '; Secure' : ''
}

/** A route hash that is safe to put back: `#/…` with no token-like parts. */
function safeRoute(hash: string | null): string {
  if (!hash || !/^#\/[\w\-/?=&%.]*$/.test(hash) || /token|state=/.test(hash)) return ''
  return hash
}

function takeReturn(): GoogleReturn {
  if (typeof location === 'undefined') return null
  const h = location.hash.slice(1)
  if (!/(^|&)(id_token|error)=/.test(h) || !/(^|&)state=/.test(h)) return null
  const p = new URLSearchParams(h)
  let back = ''
  try {
    back = safeRoute(localStorage.getItem(RETURN))
    localStorage.removeItem(RETURN)
  } catch {
    /* storage blocked */
  }
  // The token must not stay in the address (history, screenshots, the router).
  history.replaceState(null, '', location.pathname + location.search + (back || '#/'))
  // `state` is a one-time ticket: a token slipped in by a link does not match it. It is kept both in storage and in
  // a cookie, because an installed PWA may finish the sign-in in another browsing context.
  const expected = new Set<string>()
  try {
    const s = localStorage.getItem(STATE)
    if (s) expected.add(s)
    localStorage.removeItem(STATE)
  } catch {
    /* storage blocked */
  }
  const fromCookie = document.cookie.match(new RegExp(`(?:^|; )${COOKIE}=([0-9a-f]{32})`))?.[1]
  if (fromCookie) expected.add(fromCookie)
  document.cookie = `${COOKIE}=; Max-Age=0; Path=/; SameSite=Lax${secure()}`
  if (!expected.has(p.get('state') ?? '')) return { error: 'state' }
  const token = p.get('id_token')
  return token ? { token } : { error: p.get('error') ?? 'unknown' }
}

/** What the Google redirect brought back on this page load (read once, at start-up). */
export const googleReturn: GoogleReturn = takeReturn()

function random() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Leaves the page for Google's account picker; it comes back to this address with an id_token. */
export function startGoogleSignIn(clientId: string) {
  const state = random()
  try {
    localStorage.setItem(STATE, state)
    localStorage.setItem(RETURN, safeRoute(location.hash))
  } catch {
    throw new Error('Браузер не дозволяє зберігати дані (можливо, це приватне вікно), тому вхід неможливий.')
  }
  document.cookie = `${COOKIE}=${state}; Max-Age=900; Path=/; SameSite=Lax${secure()}`
  const q = new URLSearchParams({
    client_id: clientId,
    // Must be listed exactly as an authorised redirect URI of the OAuth client.
    redirect_uri: location.origin + location.pathname,
    response_type: 'id_token',
    scope: 'openid email profile',
    nonce: random(),
    state,
    prompt: 'select_account',
  })
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q.toString())
}
