import { useSyncExternalStore } from 'react'

/**
 * Whether the browser has a connection. User data lives on the device and works offline; only the external
 * services (Wiktionary, MyMemory, LanguageTool, the OCR models) need the network.
 */

let override: boolean | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((fn) => fn())

window.addEventListener('online', notify)
window.addEventListener('offline', notify)

// Lets the browser preview switch the app offline in dev: `__lexoOnline(false)`, back with `__lexoOnline(null)`.
if (import.meta.env.DEV)
  Object.assign(window, {
    __lexoOnline: (v: boolean | null) => {
      override = v
      notify()
    },
  })

export function isOnline() {
  return override ?? navigator.onLine
}

/** Calls `fn` when the connection comes or goes (the dev override included). Returns the unsubscribe function. */
export function onOnlineChange(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function useOnline() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    isOnline,
  )
}
