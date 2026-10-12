import { expect, test } from 'vitest'

import { clearSession, loadSession, saveSession, type Session } from './session'

const session: Session = {
  token: 'abc',
  reviewer: { id: 'r1', display_name: 'Мария Ивановна', role: 'organizer' },
}

test('сессия сохраняется и читается', () => {
  saveSession(session)

  expect(loadSession()).toEqual(session)
})

test('после очистки сессии нет', () => {
  saveSession(session)
  clearSession()

  expect(loadSession()).toBeNull()
})

test('без сохранённой сессии — null', () => {
  expect(loadSession()).toBeNull()
})

test.each([
  ['битый JSON', '{not json'],
  ['не объект', '"abc"'],
  ['нет токена', JSON.stringify({ reviewer: session.reviewer })],
  ['нет пользователя', JSON.stringify({ token: 'abc' })],
  ['неизвестная роль', JSON.stringify({ token: 'abc', reviewer: { ...session.reviewer, role: 'admin' } })],
])('повреждённое хранилище (%s) — сессии нет', (_name, raw) => {
  localStorage.setItem('reviewloop.session', raw)

  expect(loadSession()).toBeNull()
})
