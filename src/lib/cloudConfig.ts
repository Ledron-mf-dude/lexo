/**
 * Cloud configuration (docs/PLAN-guest-and-languages.md, §3.5). The values are public, like the Supabase keys were:
 * Firestore rules protect the data. Without them the app is guest-only and the sign-in button is not shown.
 */

const env = import.meta.env

export interface FirebaseConfig {
  apiKey: string
  authDomain: string
  projectId: string
  appId: string
}

export const FIREBASE_CONFIG: FirebaseConfig | null =
  env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_AUTH_DOMAIN && env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_APP_ID
    ? {
        apiKey: env.VITE_FIREBASE_API_KEY,
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        appId: env.VITE_FIREBASE_APP_ID,
      }
    : null

/** OAuth client of the Google sign-in redirect (the Web client of the Firebase project). */
export const GOOGLE_CLIENT_ID: string = env.VITE_GOOGLE_CLIENT_ID ?? ''

/**
 * Dev only: `?mock=1&cloud=<name>` replaces Firebase with a fake cloud in another IndexedDB database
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

/** Whether sign-in and sync can be offered in this build. */
export const CLOUD_AVAILABLE = FAKE_CLOUD !== '' || (FIREBASE_CONFIG !== null && GOOGLE_CLIENT_ID !== '')
