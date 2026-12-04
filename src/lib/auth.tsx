import type { ReactNode } from 'react'
import { AuthContext, type AuthState } from './authContext'

const GUEST: AuthState = { user: null, loading: false }

/** Everyone is a guest for now: the app needs no account, and data lives on the device (lib/store). */
export function AuthProvider({ children }: { children: ReactNode }) {
  return <AuthContext.Provider value={GUEST}>{children}</AuthContext.Provider>
}
