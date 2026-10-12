import { screen, waitFor, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'

import * as authApi from '../../api/auth'
import { ApiError } from '../../api/client'
import * as queueApi from '../../api/queue'
import { makeCampaign, makeMyCampaign, makeQueueState } from '../../test/fixtures'
import { expert, renderAt } from '../../test/render'

vi.mock('../../api/auth')
vi.mock('../../api/queue')

const finished = makeMyCampaign({
  campaign: makeCampaign({
    id: 'c2',
    title: 'Эссе, весна 2026',
    mode: 'p2p',
    status: 'finished',
    finished_at: '2026-05-20T17:30:00',
  }),
  member_id: 'm2',
  role: 'student',
  done_count: 4,
})

test('список проверок: ссылка на рабочее место, режим, статус и счётчик', async () => {
  vi.mocked(authApi.fetchMyCampaigns).mockResolvedValue([
    makeMyCampaign({ done_count: 2 }),
    finished,
  ])

  const { router } = renderAt('/review', { as: expert })

  expect(await screen.findByRole('heading', { level: 1, name: 'Мои проверки' })).toBeInTheDocument()
  expect(await screen.findByRole('table')).toBeInTheDocument()
  expect(
    screen.getAllByRole('columnheader').map((cell) => cell.textContent),
  ).toEqual(['Проверка', 'Режим', 'Статус', 'Проверено мной'])

  const first = within(screen.getByText('Курсовые работы, осень 2026').closest('tr')!)
  expect(first.getByRole('link', { name: 'Курсовые работы, осень 2026' })).toHaveAttribute(
    'href',
    '/review/c1',
  )
  expect(first.getByText('Экспертная проверка')).toBeInTheDocument()
  expect(first.getByText('идёт проверка')).toBeInTheDocument()
  expect(first.getByText('2')).toHaveClass('num')

  const second = within(screen.getByText('Эссе, весна 2026').closest('tr')!)
  expect(second.getByRole('link', { name: 'Эссе, весна 2026' })).toHaveAttribute(
    'href',
    '/review/c2',
  )
  expect(second.getByText('Взаимная проверка (peer-to-peer)')).toBeInTheDocument()
  expect(second.getByText('завершена')).toBeInTheDocument()
  expect(second.getByText('4')).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/review')
})

test('единственная активная проверка открывается сразу', async () => {
  vi.mocked(authApi.fetchMyCampaigns).mockResolvedValue([makeMyCampaign()])
  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(makeQueueState({ available_count: 3 }))

  const { router } = renderAt('/review', { as: expert })

  await waitFor(() => expect(router.state.location.pathname).toBe('/review/c1'))
  expect(
    await screen.findByRole('button', { name: 'Взять следующую работу' }),
  ).toBeInTheDocument()
  expect(queueApi.fetchQueueState).toHaveBeenCalledWith('c1')
})

test('единственная, но не начатая проверка остаётся в списке', async () => {
  vi.mocked(authApi.fetchMyCampaigns).mockResolvedValue([
    makeMyCampaign({ campaign: makeCampaign() }),
  ])

  const { router } = renderAt('/review', { as: expert })

  expect(await screen.findByText('черновик')).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/review')
  expect(queueApi.fetchQueueState).not.toHaveBeenCalled()
})

test('без назначенных проверок — объяснение, таблицы нет', async () => {
  vi.mocked(authApi.fetchMyCampaigns).mockResolvedValue([])

  renderAt('/review', { as: expert })

  expect(
    await screen.findByRole('heading', { name: 'Назначенных проверок нет' }),
  ).toBeInTheDocument()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})

test('ошибка загрузки списка показана', async () => {
  vi.mocked(authApi.fetchMyCampaigns).mockRejectedValue(
    new ApiError(0, 'Не удалось связаться с сервером'),
  )

  renderAt('/review', { as: expert })

  expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось связаться с сервером')
})
