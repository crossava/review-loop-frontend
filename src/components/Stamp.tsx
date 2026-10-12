import type { ReactNode } from 'react'

export type StampTone = 'neutral' | 'out' | 'returned' | 'due' | 'waiting'

/** Штамп формуляра: короткий статус, не кнопка. */
export function Stamp({ tone = 'neutral', children }: { tone?: StampTone; children: ReactNode }) {
  return <span className={tone === 'neutral' ? 'stamp' : `stamp stamp--${tone}`}>{children}</span>
}
