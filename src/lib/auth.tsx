import { useMemo, type ReactNode } from 'react'
import { AuthContext, type AuthState } from './authContext'
import { useSync } from './store/sync'

/**
 * The signed-in account from sync (lib/store/sync.ts). The app never requires it: a guest's data lives on the device,
 * and signing in adds a backup and sync between devices.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useSync()
  const value = useMemo<AuthState>(() => ({ user: user && { id: user.uid, email: user.email, name: user.name, photo: user.photo }, loading }), [user, loading])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
