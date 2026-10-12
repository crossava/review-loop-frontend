import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'

import { ConfirmButton } from './ConfirmButton'

function setup(pending = false) {
  const onConfirm = vi.fn()
  render(
    <ConfirmButton
      label="Удалить"
      confirmLabel="Да, удалить"
      onConfirm={onConfirm}
      danger
      pending={pending}
    />,
  )
  return { onConfirm, user: userEvent.setup() }
}

test('первый клик не выполняет действие, а спрашивает подтверждение', async () => {
  const { onConfirm, user } = setup()

  await user.click(screen.getByRole('button', { name: 'Удалить' }))

  expect(onConfirm).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Да, удалить' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Удалить' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Отмена' })).toHaveFocus()
})

test('«Отмена» возвращает исходную кнопку и фокус на неё', async () => {
  const { onConfirm, user } = setup()

  await user.click(screen.getByRole('button', { name: 'Удалить' }))
  await user.click(screen.getByRole('button', { name: 'Отмена' }))

  expect(onConfirm).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Удалить' })).toHaveFocus()
  expect(screen.queryByRole('button', { name: 'Да, удалить' })).not.toBeInTheDocument()
})

test('«Да» выполняет действие ровно один раз', async () => {
  const { onConfirm, user } = setup()

  await user.click(screen.getByRole('button', { name: 'Удалить' }))
  await user.click(screen.getByRole('button', { name: 'Да, удалить' }))

  expect(onConfirm).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('button', { name: 'Удалить' })).toBeInTheDocument()
})

test('Escape отменяет подтверждение', async () => {
  const { onConfirm, user } = setup()

  await user.click(screen.getByRole('button', { name: 'Удалить' }))
  await user.keyboard('{Escape}')

  expect(onConfirm).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Удалить' })).toHaveFocus()
})

test('пока действие выполняется, кнопка недоступна', () => {
  setup(true)

  expect(screen.getByRole('button', { name: 'Удалить' })).toBeDisabled()
})
