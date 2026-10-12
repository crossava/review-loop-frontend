import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'

import * as campaignsApi from '../../api/campaigns'
import { ApiError } from '../../api/client'
import { makeCampaign } from '../../test/fixtures'
import { organizer, renderAt } from '../../test/render'

vi.mock('../../api/campaigns')

const active = makeCampaign({ status: 'active', started_at: '2026-10-12T11:00:00' })

beforeEach(() => {
  vi.mocked(campaignsApi.fetchCampaigns).mockResolvedValue([])
})

test('шапка: название, статус, режим, дата запуска и вкладки', async () => {
  vi.mocked(campaignsApi.fetchCampaign).mockResolvedValue(active)

  renderAt('/organizer/campaigns/c1', { as: organizer })

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Курсовые работы, осень 2026' }),
  ).toBeInTheDocument()
  expect(campaignsApi.fetchCampaign).toHaveBeenCalledWith('c1')
  const head = screen.getByRole('region', { name: 'Кампания' })
  expect(within(head).getByText('идёт проверка')).toBeInTheDocument()
  expect(within(head).getByText('Экспертная проверка')).toBeInTheDocument()
  expect(within(head).getByText('12.10.2026 11:00').parentElement).toHaveTextContent(
    'запущена 12.10.2026 11:00',
  )

  const tabs = within(screen.getByRole('navigation', { name: 'Разделы кампании' }))
  expect(tabs.getByRole('link', { name: 'Настройки и критерии' })).toHaveAttribute(
    'href',
    '/organizer/campaigns/c1',
  )
  expect(tabs.getByRole('link', { name: 'Настройки и критерии' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  expect(tabs.getByRole('link', { name: 'Работы' })).toHaveAttribute(
    'href',
    '/organizer/campaigns/c1/works',
  )
  expect(tabs.getByRole('link', { name: 'Участники' })).toHaveAttribute(
    'href',
    '/organizer/campaigns/c1/members',
  )
  expect(tabs.getByRole('link', { name: 'Результаты' })).toHaveAttribute(
    'href',
    '/organizer/campaigns/c1/results',
  )
})

test('текущая вкладка прокручивается в видимую область — при открытии и при переходе', async () => {
  const scrollIntoView = vi.fn()
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    configurable: true,
    value: scrollIntoView,
  })
  try {
    vi.mocked(campaignsApi.fetchCampaign).mockResolvedValue(active)
    vi.mocked(campaignsApi.fetchResults).mockReturnValue(new Promise(() => {}))
    vi.mocked(campaignsApi.fetchWorks).mockResolvedValue([])
    const { user } = renderAt('/organizer/campaigns/c1/results', { as: organizer })

    const results = await screen.findByRole('link', { name: 'Результаты' })
    await waitFor(() => expect(scrollIntoView.mock.contexts).toContain(results))
    expect(scrollIntoView).toHaveBeenCalledWith({ inline: 'nearest', block: 'nearest' })

    const works = screen.getByRole('link', { name: 'Работы' })
    await user.click(works)

    await waitFor(() => expect(scrollIntoView.mock.contexts.at(-1)).toBe(works))
  } finally {
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
  }
})

test('завершённая кампания: дата завершения и никаких действий', async () => {
  vi.mocked(campaignsApi.fetchCampaign).mockResolvedValue(
    makeCampaign({
      status: 'finished',
      started_at: '2026-10-12T11:00:00',
      finished_at: '2026-10-20T17:30:00',
    }),
  )

  renderAt('/organizer/campaigns/c1', { as: organizer })

  const head = await screen.findByRole('region', { name: 'Кампания' })
  expect(within(head).getByText('20.10.2026 17:30').parentElement).toHaveTextContent(
    'завершена 20.10.2026 17:30',
  )
  expect(within(head).getByText('завершена', { selector: '.stamp' })).toBeInTheDocument()
  expect(within(head).queryByRole('button')).not.toBeInTheDocument()
})

test('«Запустить проверку» вызывает старт и обновляет статус', async () => {
  vi.mocked(campaignsApi.fetchCampaign).mockResolvedValueOnce(makeCampaign()).mockResolvedValue(active)
  vi.mocked(campaignsApi.startCampaign).mockResolvedValue(active)
  const { user } = renderAt('/organizer/campaigns/c1', { as: organizer })

  const head = await screen.findByRole('region', { name: 'Кампания' })
  expect(within(head).getByText('черновик')).toBeInTheDocument()
  expect(within(head).getByText(/хотя бы один критерий/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Запустить проверку' }))

  expect(await within(head).findByText('идёт проверка')).toBeInTheDocument()
  expect(campaignsApi.startCampaign).toHaveBeenCalledWith('c1')
  expect(screen.queryByRole('button', { name: 'Запустить проверку' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Завершить проверку' })).toBeInTheDocument()
})

test('подсказка к запуску в p2p говорит про авторов и число работ', async () => {
  vi.mocked(campaignsApi.fetchCampaign).mockResolvedValue(makeCampaign({ mode: 'p2p' }))

  renderAt('/organizer/campaigns/c1', { as: organizer })

  const head = await screen.findByRole('region', { name: 'Кампания' })
  expect(within(head).getByText(/у каждой работы указан автор/)).toBeInTheDocument()
  expect(within(head).getByText(/работ больше, чем проверок на одного студента/)).toBeInTheDocument()
})

test('отказ сервера при запуске (409) показан рядом с кнопкой', async () => {
  vi.mocked(campaignsApi.fetchCampaign).mockResolvedValue(makeCampaign())
  vi.mocked(campaignsApi.startCampaign).mockRejectedValue(
    new ApiError(409, 'Добавьте хотя бы один критерий оценки'),
  )
  const { user } = renderAt('/organizer/campaigns/c1', { as: organizer })

  await user.click(await screen.findByRole('button', { name: 'Запустить проверку' }))

  const head = screen.getByRole('region', { name: 'Кампания' })
  expect(await within(head).findByRole('alert')).toHaveTextContent(
    'Добавьте хотя бы один критерий оценки',
  )
  expect(screen.getByRole('button', { name: 'Запустить проверку' })).toBeEnabled()
  expect(within(head).getByText('черновик')).toBeInTheDocument()
})

test('«Завершить проверку» требует подтверждения', async () => {
  const finished = makeCampaign({
    status: 'finished',
    started_at: '2026-10-12T11:00:00',
    finished_at: '2026-10-20T17:30:00',
  })
  vi.mocked(campaignsApi.fetchCampaign).mockResolvedValueOnce(active).mockResolvedValue(finished)
  vi.mocked(campaignsApi.finishCampaign).mockResolvedValue(finished)
  const { user } = renderAt('/organizer/campaigns/c1', { as: organizer })

  await user.click(await screen.findByRole('button', { name: 'Завершить проверку' }))

  expect(campaignsApi.finishCampaign).not.toHaveBeenCalled()
  expect(screen.getByText('После завершения новые работы не выдаются')).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Да, завершить' }))

  const head = screen.getByRole('region', { name: 'Кампания' })
  expect(await within(head).findByText('завершена', { selector: '.stamp' })).toBeInTheDocument()
  expect(campaignsApi.finishCampaign).toHaveBeenCalledWith('c1')
  // кнопка исчезла — фокус на заголовке кампании, а не на <body>
  expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
})

test('удаление черновика после подтверждения ведёт к списку', async () => {
  vi.mocked(campaignsApi.fetchCampaign).mockResolvedValue(makeCampaign())
  vi.mocked(campaignsApi.deleteCampaign).mockResolvedValue(undefined)
  const { user, router } = renderAt('/organizer/campaigns/c1', { as: organizer })

  await user.click(await screen.findByRole('button', { name: 'Удалить кампанию' }))
  expect(campaignsApi.deleteCampaign).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Да, удалить' }))

  await waitFor(() => expect(router.state.location.pathname).toBe('/organizer'))
  expect(campaignsApi.deleteCampaign).toHaveBeenCalledWith('c1')
})

test('несуществующая кампания — сообщение и ссылка на список', async () => {
  vi.mocked(campaignsApi.fetchCampaign).mockRejectedValue(new ApiError(404, 'Кампания не найдена'))

  renderAt('/organizer/campaigns/nope', { as: organizer })

  expect(await screen.findByRole('heading', { name: 'Кампания не найдена' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'К списку кампаний' })).toHaveAttribute(
    'href',
    '/organizer',
  )
  expect(screen.queryByRole('navigation', { name: 'Разделы кампании' })).not.toBeInTheDocument()
})

test('сбой загрузки кампании показан как ошибка', async () => {
  vi.mocked(campaignsApi.fetchCampaign).mockRejectedValue(
    new ApiError(0, 'Не удалось связаться с сервером'),
  )

  renderAt('/organizer/campaigns/c1', { as: organizer })

  expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось связаться с сервером')
})
