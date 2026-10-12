import { Navigate, Outlet } from 'react-router-dom'

import { useAuth } from '../auth/AuthContext'
import { homePath } from '../auth/session'

type Area = 'organizer' | 'reviewer'

/** Пускает в раздел только свою роль; остальных отправляет в их раздел, гостей — на вход. */
export function RequireRole({ area }: { area: Area }) {
  const { session } = useAuth()
  if (!session) return <Navigate to="/" replace />

  const own: Area = session.reviewer.role === 'organizer' ? 'organizer' : 'reviewer'
  if (own !== area) return <Navigate to={homePath(session.reviewer.role)} replace />
  return <Outlet />
}
