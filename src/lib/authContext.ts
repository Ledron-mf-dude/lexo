import { createContext, useContext } from 'react'

/** A signed-in user. There is none yet: Stage 2 of docs/PLAN-guest-and-languages.md adds Google sign-in. */
export interface AuthUser {
  id: string
  email: string | null
}

export interface AuthState {
  /** null: a guest, whose data lives on this device only. */
  user: AuthUser | null
  loading: boolean
}

export const AuthContext = createContext<AuthState>({ user: null, loading: false })

/** The signed-in user, or null for a guest (provided by AuthProvider in auth.tsx). */
export function useAuth() {
  return useContext(AuthContext)
}
