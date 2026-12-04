import { createContext, useContext } from 'react'

/** The account signed in with Google (lib/store/sync.ts); its data syncs through the cloud. */
export interface AuthUser {
  id: string
  email: string | null
  name: string
  photo: string | null
}

export interface AuthState {
  /** null: a guest, whose data lives on this device only. */
  user: AuthUser | null
  /** The sign-in state is still being restored at start-up. */
  loading: boolean
}

export const AuthContext = createContext<AuthState>({ user: null, loading: false })

/** The signed-in user, or null for a guest (provided by AuthProvider in auth.tsx). */
export function useAuth() {
  return useContext(AuthContext)
}
