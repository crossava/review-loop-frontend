import { loadSession } from '../auth/session'

const BASE_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000').replace(/\/+$/, '')

export class ApiError extends Error {
  readonly status: number
  readonly detail: string

  constructor(status: number, detail: string) {
    super(detail)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }
}

let onUnauthorized: (() => void) | null = null

/** Вызывается, когда сервер отвечает 401: сессия недействительна. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler
}

type ValidationItem = { loc?: unknown[]; msg?: string }

function describeDetail(detail: unknown, status: number): string {
  if (typeof detail === 'string' && detail) return detail
  if (Array.isArray(detail)) {
    const parts = (detail as ValidationItem[]).map((item) => {
      const field = item.loc?.filter((part) => part !== 'body').join('.')
      return field ? `${field}: ${item.msg ?? ''}` : (item.msg ?? '')
    })
    const text = parts.filter(Boolean).join('; ')
    if (text) return text
  }
  return `Ошибка сервера (${status})`
}

async function toError(response: Response): Promise<ApiError> {
  let detail: unknown
  try {
    detail = ((await response.json()) as { detail?: unknown }).detail
  } catch {
    detail = undefined
  }
  return new ApiError(response.status, describeDetail(detail, response.status))
}

async function send(path: string, init: RequestInit): Promise<Response> {
  const headers = new Headers(init.headers)
  const token = loadSession()?.token
  if (token) headers.set('Authorization', `Bearer ${token}`)

  let response: Response
  try {
    response = await fetch(`${BASE_URL}${path}`, { ...init, headers })
  } catch {
    throw new ApiError(0, 'Не удалось связаться с сервером')
  }
  if (response.ok) return response

  const error = await toError(response)
  // Сессию сбрасывает только 401 на запрос с её же токеном: неверный секрет на входе и
  // запоздавший ответ прежнего пользователя текущую сессию не трогают.
  if (error.status === 401 && token && loadSession()?.token === token) onUnauthorized?.()
  throw error
}

async function parseBody<T>(response: Response): Promise<T> {
  const text = await response.text()
  if (!text) return undefined as T
  try {
    return JSON.parse(text) as T
  } catch {
    throw new ApiError(response.status, 'Сервер вернул неожиданный ответ. Проверьте адрес API.')
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method }
  if (body instanceof FormData) {
    init.body = body // границу multipart браузер выставит сам
  } else if (body !== undefined) {
    init.body = JSON.stringify(body)
    init.headers = { 'Content-Type': 'application/json' }
  }
  return parseBody<T>(await send(path, init))
}

function fileNameFrom(disposition: string | null): string | null {
  if (!disposition) return null
  const encoded = /filename\*=UTF-8'[^']*'([^;]+)/i.exec(disposition)?.[1]
  if (encoded) {
    try {
      return decodeURIComponent(encoded)
    } catch {
      return encoded
    }
  }
  return /filename="?([^";]+)"?/i.exec(disposition)?.[1] ?? null
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  delete: (path: string) => request<void>('DELETE', path),
  postForm: <T>(path: string, form: FormData) => request<T>('POST', path, form),

  async download(path: string): Promise<{ blob: Blob; fileName: string | null }> {
    const response = await send(path, { method: 'GET' })
    return {
      blob: await response.blob(),
      fileName: fileNameFrom(response.headers.get('Content-Disposition')),
    }
  },
}
