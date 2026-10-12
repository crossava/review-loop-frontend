import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'

type CopyButtonProps = {
  text: string
  label: string
  /** Соседнее поле с тем же текстом: в нём он выделяется, если буфер обмена недоступен. */
  fieldRef?: RefObject<HTMLInputElement | null>
}

type State = 'idle' | 'copied' | 'selected'

const MESSAGES: Record<State, string> = {
  idle: '',
  copied: 'Скопировано в буфер обмена',
  selected: 'Буфер обмена недоступен: текст выделен, скопируйте его вручную.',
}

export function CopyButton({ text, label, fieldRef }: CopyButtonProps) {
  const [state, setState] = useState<State>('idle')
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  function show(next: State, forMs: number) {
    setState(next)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setState('idle'), forMs)
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      show('copied', 2000)
    } catch {
      fieldRef?.current?.focus()
      fieldRef?.current?.select()
      show('selected', 6000)
    }
  }

  return (
    <>
      <button type="button" className="btn btn--quiet btn--small" onClick={copy}>
        {state === 'copied' ? 'Скопировано' : label}
      </button>
      <span className="visually-hidden" role="status" aria-live="polite">
        {MESSAGES[state]}
      </span>
    </>
  )
}
