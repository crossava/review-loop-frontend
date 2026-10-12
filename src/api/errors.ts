import { ApiError } from './client'

/** Текст ошибки для показа пользователю. */
export function messageOf(error: unknown): string {
  if (error instanceof ApiError) return error.detail
  return 'Что-то пошло не так. Обновите страницу и попробуйте ещё раз.'
}

export function isStatus(error: unknown, status: number): boolean {
  return error instanceof ApiError && error.status === status
}
