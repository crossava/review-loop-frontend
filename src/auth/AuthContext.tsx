import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

import { setUnauthorizedHandler } from '../api/client'
import { clearSession, loadSession, saveSession, type Session } from './session'

type AuthValue = {
  session: Session | null
  signIn: (session: Session) => void
  signOut: () => void
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<Session | null>(loadSession)

  const signIn = useCallback(
    (next: Session) => {
      saveSession(next)
      queryClient.clear()
      setSession(next)
    },
    [queryClient],
  )

  const signOut = useCallback(() => {
    clearSession()
    queryClient.clear()
    setSession(null)
  }, [queryClient])

  // Сервер ответил 401 — токен просрочен или отозван: возвращаем на вход.
  useEffect(() => {
    setUnauthorizedHandler(signOut)
    return () => setUnauthorizedHandler(null)
  }, [signOut])

  const value = useMemo(() => ({ session, signIn, signOut }), [session, signIn, signOut])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth вызван вне AuthProvider')
  return value
}
