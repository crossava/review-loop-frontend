import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef } from 'react'
import { afterEach, expect, test, vi } from 'vitest'

import { CopyButton } from './CopyButton'

const LINK = 'http://localhost:3000/invite/tok-ivan'

function Harness() {
  const fieldRef = useRef<HTMLInputElement>(null)
  return (
    <>
      <input ref={fieldRef} aria-label="Ссылка" readOnly value={LINK} />
      <CopyButton text={LINK} label="Скопировать ссылку" fieldRef={fieldRef} />
    </>
  )
}

afterEach(() => {
  vi.useRealTimers()
})

test('пишет текст в буфер и на две секунды показывает «Скопировано»', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<Harness />)

  await user.click(screen.getByRole('button', { name: 'Скопировать ссылку' }))

  expect(await screen.findByRole('button', { name: 'Скопировано' })).toBeInTheDocument()
  expect(await navigator.clipboard.readText()).toBe(LINK)
  expect(screen.getByRole('status')).toHaveTextContent('Скопировано в буфер обмена')

  act(() => {
    vi.advanceTimersByTime(2000)
  })

  expect(screen.getByRole('button', { name: 'Скопировать ссылку' })).toBeInTheDocument()
  expect(screen.getByRole('status')).toBeEmptyDOMElement()
})

test('если буфер недоступен, выделяет ссылку в соседнем поле', async () => {
  const user = userEvent.setup()
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('запрещено'))
  render(<Harness />)

  await user.click(screen.getByRole('button', { name: 'Скопировать ссылку' }))

  expect(await screen.findByRole('status')).toHaveTextContent(/выделен/i)
  const field = screen.getByLabelText<HTMLInputElement>('Ссылка')
  expect(field).toHaveFocus()
  expect(field.selectionStart).toBe(0)
  expect(field.selectionEnd).toBe(LINK.length)
  expect(screen.queryByRole('button', { name: 'Скопировано' })).not.toBeInTheDocument()
})
