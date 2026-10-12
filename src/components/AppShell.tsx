import { Link, NavLink, Outlet } from 'react-router-dom'

import { useAuth } from '../auth/AuthContext'
import { homePath } from '../auth/session'
import { ROLE_LABELS } from '../lib/labels'

export function AppShell() {
  const { session, signOut } = useAuth()
  if (!session) return <Outlet />

  const { reviewer } = session
  const home = homePath(reviewer.role)
  return (
    <div className="shell">
      <header className="shell__bar">
        <div className="shell__bar-inner">
          <Link className="shell__brand" to={home}>
            ReviewLoop
          </Link>
          <nav className="shell__nav" aria-label="Разделы">
            <NavLink to={home} end>
              {reviewer.role === 'organizer' ? 'Кампании' : 'Мои проверки'}
            </NavLink>
          </nav>
          <div className="shell__who">
            <span>
              <strong>{reviewer.display_name}</strong>
              <span className="shell__role">, {ROLE_LABELS[reviewer.role]}</span>
            </span>
            <button type="button" className="btn btn--on-cloth" onClick={signOut}>
              Выйти
            </button>
          </div>
        </div>
      </header>
      <main className="shell__main">
        <Outlet />
      </main>
    </div>
  )
}
