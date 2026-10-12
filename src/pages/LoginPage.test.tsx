import { screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'

import * as authApi from '../api/auth'
import * as campaignsApi from '../api/campaigns'
import { ApiError } from '../api/client'
import { loadSession } from '../auth/session'
import { organizer, renderAt } from '../test/render'

vi.mock('../api/auth')
vi.mock('../api/campaigns')

beforeEach(() => {
  vi.mocked(campaignsApi.fetchCampaigns).mockResolvedValue([])
})

async function fillAndSubmit(user: ReturnType<typeof renderAt>['user']) {
  await user.type(screen.getByLabelText('Ваше имя'), 'Мария Ивановна')
  await user.type(screen.getByLabelText('Секрет организатора'), 'organizer')
  await user.click(screen.getByRole('button', { name: 'Войти' }))
}

test('успешный вход сохраняет сессию и открывает кампании', async () => {
  vi.mocked(authApi.loginOrganizer).mockResolvedValue({
    access_token: 'jwt',
    token_type: 'bearer',
    reviewer: organizer,
  })
  const { user, router } = renderAt('/')

  await fillAndSubmit(user)

  await waitFor(() => expect(router.state.location.pathname).toBe('/organizer'))
  expect(authApi.loginOrganizer).toHaveBeenCalledWith('Мария Ивановна', 'organizer')
  expect(loadSession()).toEqual({ token: 'jwt', reviewer: organizer })
})

test('неверный секрет показывает ошибку сервера и не блокирует форму', async () => {
  vi.mocked(authApi.loginOrganizer).mockRejectedValue(
    new ApiError(401, 'Неверный секрет организатора'),
  )
  const { user } = renderAt('/')

  await fillAndSubmit(user)

  expect(await screen.findByRole('alert')).toHaveTextContent('Неверный секрет организатора')
  expect(screen.getByRole('button', { name: 'Войти' })).toBeEnabled()
  expect(loadSession()).toBeNull()
})

test('недоступный сервер — понятное сообщение', async () => {
  vi.mocked(authApi.loginOrganizer).mockRejectedValue(
    new ApiError(0, 'Не удалось связаться с сервером'),
  )
  const { user } = renderAt('/')

  await fillAndSubmit(user)

  expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось связаться с сервером')
})

test('пустую форму не отправляет', async () => {
  const { user } = renderAt('/')

  await user.click(screen.getByRole('button', { name: 'Войти' }))

  expect(authApi.loginOrganizer).not.toHaveBeenCalled()
  expect(screen.getByRole('alert')).toHaveTextContent('Введите имя и секрет организатора')
  expect(screen.getByLabelText('Ваше имя')).toHaveFocus()
})

test('без секрета фокус уходит в поле секрета', async () => {
  const { user } = renderAt('/')

  await user.type(screen.getByLabelText('Ваше имя'), 'Мария Ивановна')
  await user.click(screen.getByRole('button', { name: 'Войти' }))

  expect(authApi.loginOrganizer).not.toHaveBeenCalled()
  expect(screen.getByLabelText('Секрет организатора')).toHaveFocus()
})

test('подсказывает проверяющему, как войти', () => {
  renderAt('/')

  expect(screen.getByText(/персональн(ую|ой) ссылк/i)).toBeInTheDocument()
})
