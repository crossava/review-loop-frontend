import { expect, test, vi } from 'vitest'

import { clearDraft, loadDraft, saveDraft } from './draft'

const KEY = 'reviewloop.draft.a1'

test('черновик сохраняется под ключом выдачи и читается обратно', () => {
  saveDraft('a1', { scores: { k1: 4, k2: 5 }, text: 'Хорошая структура' })

  expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({
    scores: { k1: 4, k2: 5 },
    text: 'Хорошая структура',
  })
  expect(loadDraft('a1')).toEqual({ scores: { k1: 4, k2: 5 }, text: 'Хорошая структура' })
})

test('черновики разных выдач не смешиваются', () => {
  saveDraft('a1', { scores: { k1: 4 }, text: 'первая' })
  saveDraft('a2', { scores: {}, text: 'вторая' })

  expect(loadDraft('a1')?.text).toBe('первая')
  expect(loadDraft('a2')?.text).toBe('вторая')
})

test('нет черновика — null', () => {
  expect(loadDraft('a1')).toBeNull()
})

test.each([
  ['не JSON', '{oops'],
  ['не объект', '"текст"'],
  ['null', 'null'],
  ['нет оценок', '{"text":"abc"}'],
  ['оценки не объектом', '{"scores":[1,2],"text":"abc"}'],
  ['оценка не числом', '{"scores":{"k1":"5"},"text":"abc"}'],
  ['текст не строкой', '{"scores":{},"text":5}'],
])('битые данные (%s) — null', (_, raw) => {
  localStorage.setItem(KEY, raw)

  expect(loadDraft('a1')).toBeNull()
})

test('clearDraft удаляет только свой черновик', () => {
  saveDraft('a1', { scores: {}, text: 'первая' })
  saveDraft('a2', { scores: {}, text: 'вторая' })

  clearDraft('a1')

  expect(localStorage.getItem(KEY)).toBeNull()
  expect(loadDraft('a2')).not.toBeNull()
})

test('недоступное хранилище не ломает форму', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('квота', 'QuotaExceededError')
  })
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new DOMException('запрещено', 'SecurityError')
  })

  expect(() => saveDraft('a1', { scores: {}, text: 'текст' })).not.toThrow()
  expect(loadDraft('a1')).toBeNull()
})
