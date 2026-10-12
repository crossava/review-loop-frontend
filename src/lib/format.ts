const EMPTY = '—'

const dateTime = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/** Дата и время формуляра: `12.10.2026 09:40`, в часовом поясе пользователя. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return EMPTY
  const part = Object.fromEntries(dateTime.formatToParts(date).map((p) => [p.type, p.value]))
  return `${part.day}.${part.month}.${part.year} ${part.hour}:${part.minute}`
}

/** Короткая отметка для штампа формуляра: `13.10 14:05` — без года. */
export function formatShortDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return EMPTY
  const part = Object.fromEntries(dateTime.formatToParts(date).map((p) => [p.type, p.value]))
  return `${part.day}.${part.month} ${part.hour}:${part.minute}`
}

/** Число с запятой: `4,33`. Отсутствующее значение — прочерк, а не `NaN`. */
export function formatNumber(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return EMPTY
  return value.toLocaleString('ru-RU', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

/** Форма слова для числа: `plural(2, ['работа', 'работы', 'работ'])` → «работы». */
export function plural(n: number, forms: readonly [string, string, string]): string {
  const abs = Math.abs(n)
  const tens = abs % 100
  const ones = abs % 10
  if (tens >= 11 && tens <= 14) return forms[2]
  if (ones === 1) return forms[0]
  if (ones >= 2 && ones <= 4) return forms[1]
  return forms[2]
}
