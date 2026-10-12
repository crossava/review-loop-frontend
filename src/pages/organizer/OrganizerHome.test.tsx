import { screen, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'

import * as campaignsApi from '../../api/campaigns'
import { ApiError } from '../../api/client'
import { makeCampaign } from '../../test/fixtures'
import { organizer, renderAt } from '../../test/render'

vi.mock('../../api/campaigns')

test('показывает кампании строками со ссылкой, режимом, статусом и датой', async () => {
  vi.mocked(campaignsApi.fetchCampaigns).mockResolvedValue([
    makeCampaign({ id: 'c2', title: 'Эссе, группа Б', mode: 'p2p', status: 'active' }),
    makeCampaign({ id: 'c1', created_at: '2026-10-01T18:05:00' }),
    makeCampaign({ id: 'c0', title: 'Весенний поток', status: 'finished' }),
  ])

  renderAt('/organizer', { as: organizer })

  const first = (await screen.findByRole('link', { name: 'Эссе, группа Б' })).closest('tr')!
  expect(screen.getByRole('link', { name: 'Эссе, группа Б' })).toHaveAttribute(
    'href',
    '/organizer/campaigns/c2',
  )
  expect(within(first).getByText('Взаимная проверка (peer-to-peer)')).toBeInTheDocument()
  expect(within(first).getByText('идёт проверка')).toBeInTheDocument()

  const second = screen.getByRole('link', { name: 'Курсовые работы, осень 2026' }).closest('tr')!
  expect(within(second).getByText('Экспертная проверка')).toBeInTheDocument()
  expect(within(second).getByText('черновик')).toBeInTheDocument()
  expect(within(second).getByText('01.10.2026 18:05')).toBeInTheDocument()

  const third = screen.getByRole('link', { name: 'Весенний поток' }).closest('tr')!
  expect(within(third).getByText('завершена')).toBeInTheDocument()

  // порядок — как пришёл с сервера
  const titles = screen.getAllByRole('row').slice(1).map((row) => within(row).getByRole('link').textContent)
  expect(titles).toEqual(['Эссе, группа Б', 'Курсовые работы, осень 2026', 'Весенний поток'])
  expect(screen.getByRole('link', { name: 'Новая кампания' })).toHaveAttribute(
    'href',
    '/organizer/new',
  )
})

test('пустой список приглашает создать первую кампанию', async () => {
  vi.mocked(campaignsApi.fetchCampaigns).mockResolvedValue([])

  renderAt('/organizer', { as: organizer })

  expect(await screen.findByRole('heading', { name: 'Пока ни одной проверки' })).toBeInTheDocument()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  const links = screen.getAllByRole('link', { name: 'Новая кампания' })
  expect(links.length).toBeGreaterThan(0)
  for (const link of links) expect(link).toHaveAttribute('href', '/organizer/new')
})

test('пока список загружается, об этом сказано', () => {
  vi.mocked(campaignsApi.fetchCampaigns).mockReturnValue(new Promise(() => {}))

  renderAt('/organizer', { as: organizer })

  expect(screen.getByText('Загружаем…')).toHaveAttribute('aria-busy', 'true')
  expect(screen.getByRole('status')).toHaveTextContent('Загружаем…')
})

test('ошибка загрузки показана как alert', async () => {
  vi.mocked(campaignsApi.fetchCampaigns).mockRejectedValue(
    new ApiError(0, 'Не удалось связаться с сервером'),
  )

  renderAt('/organizer', { as: organizer })

  expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось связаться с сервером')
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})
