// First: takes a Google sign-in token out of the URL hash before the HashRouter reads it as a route.
import './lib/googleSignIn'
import './dev/mock'
// Sync starts with the page: it restores the sign-in and sends changes left unsent last time.
import './lib/store/sync'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './lib/theme'
import App from './App.tsx'
import { reloadForNewVersion } from './lib/lazyPage'

// A preloaded chunk of the old version is gone after a deploy: reload once instead of failing.
window.addEventListener('vite:preloadError', (event) => {
  if (reloadForNewVersion()) event.preventDefault()
})
// The app restores scroll itself when going back (Layout), so the browser should not jump on its own.
history.scrollRestoration = 'manual'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
