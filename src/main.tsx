// First: the reader's language is decided before anything writes its first `lexo.*` key (lib/native.ts).
import './lib/native'
// Then: takes a Google sign-in token out of the URL hash before the HashRouter reads it as a route.
import './lib/googleSignIn'
import './dev/mock'
// Sync starts with the page: it restores the sign-in and sends changes left unsent last time.
import './lib/store/sync'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './lib/theme'
import App from './App.tsx'
import { deviceDataReady } from './lib/deviceData'
import { reloadForNewVersion } from './lib/lazyPage'
import { studyRulesReady } from './lib/study'
import { i18nReady } from './i18n'

// A preloaded chunk of the old version is gone after a deploy: reload once instead of failing.
window.addEventListener('vite:preloadError', (event) => {
  if (reloadForNewVersion()) event.preventDefault()
})
// The study language is decided by lib/lang.ts (from the address or the saved choice) when it is first imported.
// Its content loads with the first content page (lib/lazyPage.ts), as the grammar index did before languages, so the
// word pages do not wait for it; the device results are moved into the store now (lib/deviceData.ts).
void deviceDataReady()

// The app restores scroll itself when going back (Layout), so the browser should not jump on its own.
history.scrollRestoration = 'manual'

const render = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
// The catalog of the interface's language is a chunk of its own (src/i18n), and so are the German and Spanish answer
// rules (lib/study.ts): the first render waits for both, so `t()` and the rules stay synchronous.
// A catalog chunk of an old version gone after a deploy: reload once, as for a page chunk.
i18nReady.catch(() => reloadForNewVersion())
void Promise.allSettled([i18nReady, studyRulesReady]).then(render)
