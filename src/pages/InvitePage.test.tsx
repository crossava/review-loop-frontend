import { screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'

import * as authApi from '../api/auth'
import { ApiError } from '../api/client'
import * as queueApi from '../api/queue'
import type { Invite } from '../api/types'
import { loadSession } from '../auth/session'
import { expert, renderAt } from '../test/render'

vi.mock('../api/auth')
vi.mock('../api/queue')

const invite: Invite = {
  campaign_id: 'c1',
  campaign_title: 'Курсовые работы, осень 2026',
  campaign_mode: 'expert',
  campaign_status: 'active',
  display_name: 'Иван Петрович',
  role: 'expert',
  joined: false,
}

beforeEach(() => {
  vi.mocked(authApi.fetchMyCampaigns).mockResolvedValue([])
  vi.mocked(queueApi.fetchQueueState).mockRejectedValue(new ApiError(404, 'Кампания не найдена'))
})

test('показывает кампанию и имя приглашённого', async () => {
  vi.mocked(authApi.fetchInvite).mockResolvedValue(invite)

  renderAt('/invite/tok-123')

  expect(
    await screen.findByRole('heading', { name: 'Курсовые работы, осень 2026' }),
  ).toBeInTheDocument()
  expect(screen.getByLabelText('Как вас представить')).toHaveValue('Иван Петрович')
  expect(authApi.fetchInvite).toHaveBeenCalledWith('tok-123')
})

test('«Войти» принимает приглашение и открывает очередь кампании', async () => {
  vi.mocked(authApi.fetchInvite).mockResolvedValue(invite)
  vi.mocked(authApi.acceptInvite).mockResolvedValue({
    access_token: 'jwt',
    token_type: 'bearer',
    reviewer: expert,
    campaign_id: 'c1',
  })
  const { user, router } = renderAt('/invite/tok-123')

  const name = await screen.findByLabelText('Как вас представить')
  await user.clear(name)
  await user.type(name, 'И. П. Сидоров')
  await user.click(screen.getByRole('button', { name: 'Войти и начать проверку' }))

  await waitFor(() => expect(router.state.location.pathname).toBe('/review/c1'))
  expect(authApi.acceptInvite).toHaveBeenCalledWith('tok-123', 'И. П. Сидоров')
  expect(loadSession()).toEqual({ token: 'jwt', reviewer: expert })
})

test('уже принятое приглашение — вход без изменения имени', async () => {
  vi.mocked(authApi.fetchInvite).mockResolvedValue({ ...invite, joined: true })

  renderAt('/invite/tok-123')

  expect(await screen.findByRole('button', { name: 'Продолжить проверку' })).toBeInTheDocument()
  expect(screen.queryByLabelText('Как вас представить')).not.toBeInTheDocument()
})

test('неизвестное приглашение — понятное сообщение', async () => {
  vi.mocked(authApi.fetchInvite).mockRejectedValue(new ApiError(404, 'Приглашение не найдено'))

  renderAt('/invite/nope')

  expect(await screen.findByRole('alert')).toHaveTextContent('Приглашение не найдено')
  expect(screen.queryByRole('button', { name: /Войти/ })).not.toBeInTheDocument()
})

test('ошибка при принятии показывается и кнопка остаётся активной', async () => {
  vi.mocked(authApi.fetchInvite).mockResolvedValue(invite)
  vi.mocked(authApi.acceptInvite).mockRejectedValue(
    new ApiError(0, 'Не удалось связаться с сервером'),
  )
  const { user } = renderAt('/invite/tok-123')

  await user.click(await screen.findByRole('button', { name: 'Войти и начать проверку' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось связаться с сервером')
  expect(screen.getByRole('button', { name: 'Войти и начать проверку' })).toBeEnabled()
})
