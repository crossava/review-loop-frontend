import { screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'

import * as campaignsApi from './api/campaigns'
import * as authApi from './api/auth'
import { loadSession } from './auth/session'
import { expert, organizer, renderAt } from './test/render'

vi.mock('./api/auth')
vi.mock('./api/campaigns')

beforeEach(() => {
  vi.mocked(campaignsApi.fetchCampaigns).mockResolvedValue([])
  vi.mocked(authApi.fetchMyCampaigns).mockResolvedValue([])
})

test('без сессии раздел организатора ведёт на вход', async () => {
  const { router } = renderAt('/organizer')

  expect(await screen.findByRole('heading', { name: 'Вход организатора' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/')
})

test('организатор с главной попадает в свой раздел', async () => {
  const { router } = renderAt('/', { as: organizer })

  await waitFor(() => expect(router.state.location.pathname).toBe('/organizer'))
  expect(await screen.findByRole('heading', { name: 'Кампании' })).toBeInTheDocument()
  expect(screen.getByText('Мария Ивановна')).toBeInTheDocument()
})

test('проверяющего не пускает в раздел организатора', async () => {
  const { router } = renderAt('/organizer', { as: expert })

  await waitFor(() => expect(router.state.location.pathname).toBe('/review'))
  expect(await screen.findByRole('heading', { name: 'Мои проверки' })).toBeInTheDocument()
})

test('организатора не пускает в раздел проверяющего', async () => {
  const { router } = renderAt('/review', { as: organizer })

  await waitFor(() => expect(router.state.location.pathname).toBe('/organizer'))
})

test('«Выйти» очищает сессию и возвращает на вход', async () => {
  const { user, router } = renderAt('/organizer', { as: organizer })

  await user.click(await screen.findByRole('button', { name: 'Выйти' }))

  await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  expect(loadSession()).toBeNull()
  expect(screen.getByRole('heading', { name: 'Вход организатора' })).toBeInTheDocument()
})

test('неизвестный адрес показывает страницу «не найдено»', async () => {
  renderAt('/no/such/page')

  expect(await screen.findByRole('heading', { name: 'Такой страницы нет' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'На главную' })).toHaveAttribute('href', '/')
})
