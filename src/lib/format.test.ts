import { expect, test } from 'vitest'

import { formatDateTime, formatNumber, formatShortDateTime, plural } from './format'

test('formatDateTime — день.месяц.год и время без секунд', () => {
  expect(formatDateTime('2026-10-12T09:40:00')).toBe('12.10.2026 09:40')
  expect(formatDateTime('2026-01-05T18:07:59')).toBe('05.01.2026 18:07')
})

test('formatDateTime — нечитаемая дата даёт прочерк', () => {
  expect(formatDateTime('не дата')).toBe('—')
})

test('formatShortDateTime — день.месяц и время, без года', () => {
  expect(formatShortDateTime('2026-10-13T14:05:00')).toBe('13.10 14:05')
  expect(formatShortDateTime('2026-01-05T08:07:59')).toBe('05.01 08:07')
  expect(formatShortDateTime('не дата')).toBe('—')
})

test('formatNumber — запятая как разделитель и два знака по умолчанию', () => {
  expect(formatNumber(4.333)).toBe('4,33')
  expect(formatNumber(4)).toBe('4,00')
  expect(formatNumber(0)).toBe('0,00')
  expect(formatNumber(0.55, 1)).toBe('0,6')
  expect(formatNumber(3, 0)).toBe('3')
})

test('formatNumber — нет значения даёт прочерк', () => {
  expect(formatNumber(null)).toBe('—')
  expect(formatNumber(undefined)).toBe('—')
  expect(formatNumber(Number.NaN)).toBe('—')
})

test('plural — формы для 1, 2, 5, 11, 21', () => {
  const forms: [string, string, string] = ['работа', 'работы', 'работ']
  expect(plural(1, forms)).toBe('работа')
  expect(plural(2, forms)).toBe('работы')
  expect(plural(5, forms)).toBe('работ')
  expect(plural(11, forms)).toBe('работ')
  expect(plural(21, forms)).toBe('работа')
  expect(plural(0, forms)).toBe('работ')
  expect(plural(112, forms)).toBe('работ')
  expect(plural(24, forms)).toBe('работы')
})
