import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { saveSession } from '../auth/session'
import { api, ApiError, setUnauthorizedHandler } from './client'

const fetchMock = vi.fn<typeof fetch>()

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

function lastCall() {
  const [url, init] = fetchMock.mock.calls.at(-1)!
  return { url: String(url), init: init!, headers: new Headers(init!.headers) }
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset()
})

afterEach(() => {
  setUnauthorizedHandler(null)
  vi.unstubAllGlobals()
})

test('GET идёт на адрес API и возвращает JSON', async () => {
  fetchMock.mockResolvedValue(json([{ id: '1' }]))

  const result = await api.get<{ id: string }[]>('/api/campaigns')

  expect(result).toEqual([{ id: '1' }])
  expect(lastCall().url).toBe('http://localhost:8000/api/campaigns')
  expect(lastCall().headers.has('Authorization')).toBe(false)
})

test('добавляет токен сессии', async () => {
  saveSession({
    token: 'abc',
    reviewer: { id: 'r1', display_name: 'Организатор', role: 'organizer' },
  })
  fetchMock.mockResolvedValue(json({}))

  await api.get('/api/auth/me')

  expect(lastCall().headers.get('Authorization')).toBe('Bearer abc')
})

test('POST сериализует тело в JSON', async () => {
  fetchMock.mockResolvedValue(json({ id: '1' }, 201))

  await api.post('/api/campaigns', { title: 'Курсовые', mode: 'expert' })

  expect(lastCall().init.method).toBe('POST')
  expect(lastCall().headers.get('Content-Type')).toBe('application/json')
  expect(lastCall().init.body).toBe('{"title":"Курсовые","mode":"expert"}')
})

test('ответ 204 возвращает undefined', async () => {
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }))

  await expect(api.delete('/api/works/1')).resolves.toBeUndefined()
})

test('ошибка с detail превращается в ApiError', async () => {
  fetchMock.mockResolvedValue(json({ detail: 'Кампания уже запущена' }, 409))

  const error = await api.post('/api/campaigns/1/start').catch((e: unknown) => e)

  expect(error).toBeInstanceOf(ApiError)
  expect(error).toMatchObject({ status: 409, detail: 'Кампания уже запущена' })
  expect((error as ApiError).message).toBe('Кампания уже запущена')
})

test('ошибки валидации FastAPI склеиваются в читаемую строку', async () => {
  fetchMock.mockResolvedValue(
    json(
      {
        detail: [
          { loc: ['body', 'title'], msg: 'String should have at least 1 character' },
          { loc: ['body', 'scale_max'], msg: 'Input should be less than or equal to 1000' },
        ],
      },
      422,
    ),
  )

  const error = (await api.post('/api/campaigns', {}).catch((e: unknown) => e)) as ApiError

  expect(error.status).toBe(422)
  expect(error.detail).toBe(
    'title: String should have at least 1 character; scale_max: Input should be less than or equal to 1000',
  )
})

test('ошибка без JSON получает общий текст', async () => {
  fetchMock.mockResolvedValue(new Response('Internal Server Error', { status: 500 }))

  const error = (await api.get('/api/campaigns').catch((e: unknown) => e)) as ApiError

  expect(error).toMatchObject({ status: 500, detail: 'Ошибка сервера (500)' })
})

test('сетевой сбой — ApiError со статусом 0', async () => {
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

  const error = (await api.get('/api/campaigns').catch((e: unknown) => e)) as ApiError

  expect(error).toBeInstanceOf(ApiError)
  expect(error).toMatchObject({ status: 0, detail: 'Не удалось связаться с сервером' })
})

const organizerSession = {
  token: 'abc',
  reviewer: { id: 'r1', display_name: 'Организатор', role: 'organizer' as const },
}

test('401 на запрос с текущим токеном вызывает обработчик потери сессии', async () => {
  const onUnauthorized = vi.fn()
  setUnauthorizedHandler(onUnauthorized)
  saveSession(organizerSession)
  fetchMock.mockResolvedValue(json({ detail: 'Недействительный или просроченный токен' }, 401))

  await api.get('/api/campaigns').catch(() => undefined)

  expect(onUnauthorized).toHaveBeenCalledOnce()
})

test('401 без сессии (неверный секрет на входе) сессию не трогает', async () => {
  const onUnauthorized = vi.fn()
  setUnauthorizedHandler(onUnauthorized)
  fetchMock.mockResolvedValue(json({ detail: 'Неверный секрет организатора' }, 401))

  await api.post('/api/auth/organizer', {}).catch(() => undefined)

  expect(onUnauthorized).not.toHaveBeenCalled()
})

test('запоздавший 401 от прежней сессии не выбрасывает нового пользователя', async () => {
  const onUnauthorized = vi.fn()
  setUnauthorizedHandler(onUnauthorized)
  saveSession(organizerSession)
  fetchMock.mockImplementation(async () => {
    // Пока запрос шёл, в этой вкладке вошёл другой пользователь.
    saveSession({ ...organizerSession, token: 'other-user-token' })
    return json({ detail: 'Недействительный или просроченный токен' }, 401)
  })

  await api.get('/api/campaigns').catch(() => undefined)

  expect(onUnauthorized).not.toHaveBeenCalled()
})

test('успешный ответ не в JSON — понятная ошибка, а не SyntaxError', async () => {
  fetchMock.mockResolvedValue(
    new Response('<!doctype html><html></html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    }),
  )

  const error = (await api.get('/api/campaigns').catch((e: unknown) => e)) as ApiError

  expect(error).toBeInstanceOf(ApiError)
  expect(error.detail).toBe('Сервер вернул неожиданный ответ. Проверьте адрес API.')
})

test('пустое тело успешного ответа возвращает undefined', async () => {
  fetchMock.mockResolvedValue(new Response('', { status: 200 }))

  await expect(api.post('/api/assignments/1/release')).resolves.toBeUndefined()
})

test('postForm отправляет FormData без Content-Type', async () => {
  fetchMock.mockResolvedValue(json({ id: 'f1' }, 201))
  const form = new FormData()
  form.set('text', 'Комментарий')

  await api.postForm('/api/assignments/1/feedback', form)

  expect(lastCall().init.body).toBe(form)
  expect(lastCall().headers.has('Content-Type')).toBe(false)
})

test('download возвращает файл и имя из Content-Disposition', async () => {
  fetchMock.mockResolvedValueOnce(
    new Response('xlsx', {
      headers: { 'Content-Disposition': 'attachment; filename="results-1.xlsx"' },
    }),
  )
  fetchMock.mockResolvedValueOnce(
    new Response('pdf', {
      headers: {
        'Content-Disposition':
          "attachment; filename*=UTF-8''%D0%9E%D1%82%D1%87%D1%91%D1%82.pdf",
      },
    }),
  )
  fetchMock.mockResolvedValueOnce(new Response('audio'))

  const plain = await api.download('/api/campaigns/1/results.xlsx')
  const encoded = await api.download('/api/works/1/file')
  const unnamed = await api.download('/api/feedback/1/audio')

  expect(plain.fileName).toBe('results-1.xlsx')
  expect(await plain.blob.text()).toBe('xlsx')
  expect(encoded.fileName).toBe('Отчёт.pdf')
  expect(unnamed.fileName).toBeNull()
})

test('download с ошибкой бросает ApiError', async () => {
  fetchMock.mockResolvedValue(json({ detail: 'Файл не найден' }, 404))

  await expect(api.download('/api/works/1/file')).rejects.toMatchObject({
    status: 404,
    detail: 'Файл не найден',
  })
})
