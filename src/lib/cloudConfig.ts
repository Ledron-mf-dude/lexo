/**
 * Cloud configuration (docs/PLAN-guest-and-languages.md, §3.5). The cloud is the app's hidden folder on the person's
 * own Google Drive (lib/store/drive.ts), so the only value is the public id of the Google OAuth client
 * (docs/GOOGLE-SETUP.md). Without it the app is guest-only and the sign-in button is not shown.
 */

const env = import.meta.env

/** OAuth client of the Google sign-in redirect (Google Cloud → Clients → Web application). */
export const GOOGLE_CLIENT_ID: string = env.VITE_GOOGLE_CLIENT_ID ?? ''

/**
 * Dev only: `?mock=1&cloud=<name>` replaces Google Drive with a fake cloud in another IndexedDB database
 * (lib/store/fakeCloud.ts), and «Увійти» signs in as `<name>` (`cloud=1` is «tester»). Add `&device=b` to open a
 * second "device" with its own local database in another tab.
 */
export const FAKE_CLOUD: string = (() => {
  if (!import.meta.env.DEV) return ''
  const p = new URLSearchParams(location.search)
  const name = p.get('cloud')
  if (!p.has('mock') || name === null) return ''
  const clean = name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20)
  return !clean || clean === '1' ? 'tester' : clean
})()

/**
 * Dev only: `?mock=1&drive=<name>` keeps the real Drive adapter (lib/store/drive.ts) and answers its requests from a
 * fake Drive in this browser (src/dev/fakeDrive.ts); «Увійти» signs in as `<name>` (`drive=1` is «tester») with a
 * token that lasts an hour. `cloud=` wins when both are given.
 */
export const FAKE_DRIVE: string = (() => {
  if (!import.meta.env.DEV || FAKE_CLOUD) return ''
  const p = new URLSearchParams(location.search)
  const name = p.get('drive')
  if (!p.has('mock') || name === null) return ''
  const clean = name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20)
  return !clean || clean === '1' ? 'tester' : clean
})()

/** Whether sign-in and sync can be offered in this build. */
export const CLOUD_AVAILABLE = FAKE_CLOUD !== '' || FAKE_DRIVE !== '' || GOOGLE_CLIENT_ID !== ''
