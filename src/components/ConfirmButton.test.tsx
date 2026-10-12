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

test('красным становится только шаг подтверждения разрушительного действия', async () => {
  const { user } = setup()
  const trigger = screen.getByRole('button', { name: 'Удалить' })
  expect(trigger).toHaveClass('btn--danger')
  expect(trigger).not.toHaveClass('btn--danger-confirm')

  await user.click(trigger)

  expect(screen.getByRole('button', { name: 'Да, удалить' })).toHaveClass('btn--danger-confirm')
  expect(screen.getByRole('button', { name: 'Отмена' })).not.toHaveClass('btn--danger-confirm')
})

test('обычное подтверждение красным не красится', async () => {
  const user = userEvent.setup()
  render(<ConfirmButton label="Вернуть" confirmLabel="Да, вернуть" onConfirm={vi.fn()} />)

  await user.click(screen.getByRole('button', { name: 'Вернуть' }))

  expect(screen.getByRole('button', { name: 'Да, вернуть' })).not.toHaveClass(
    'btn--danger-confirm',
  )
})

test('пока действие выполняется, кнопка недоступна', () => {
  setup(true)

  expect(screen.getByRole('button', { name: 'Удалить' })).toBeDisabled()
})
