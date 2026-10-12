import type { Reviewer, Role } from '../api/types'

export type Session = { token: string; reviewer: Reviewer }

const STORAGE_KEY = 'reviewloop.session'
const ROLES: readonly Role[] = ['organizer', 'expert', 'student']

function isSession(value: unknown): value is Session {
  if (typeof value !== 'object' || value === null) return false
  const { token, reviewer } = value as { token?: unknown; reviewer?: unknown }
  if (typeof token !== 'string' || !token) return false
  if (typeof reviewer !== 'object' || reviewer === null) return false
  const { id, display_name, role } = reviewer as Record<string, unknown>
  return (
    typeof id === 'string' &&
    typeof display_name === 'string' &&
    ROLES.includes(role as Role)
  )
}

export function loadSession(): Session | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    return isSession(parsed) ? parsed : null
  } catch {
    return null
  }
}

// Хранилище может быть недоступно (приватный режим, квота): тогда сессия живёт до закрытия вкладки.
export function saveSession(session: Session): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  } catch {
    /* вход всё равно состоится — в памяти */
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* нечего очищать */
  }
}

/** Раздел приложения, в котором работает пользователь с этой ролью. */
export function homePath(role: Role): string {
  return role === 'organizer' ? '/organizer' : '/review'
}
