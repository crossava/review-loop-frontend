import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import * as authApi from '../../api/auth'
import * as campaignsApi from '../../api/campaigns'
import { ApiError } from '../../api/client'
import * as queueApi from '../../api/queue'
import type { Assignment } from '../../api/types'
import * as download from '../../lib/download'
import { makeAssignment, makeQueueState } from '../../test/fixtures'
import { expert, renderAt } from '../../test/render'
import { WorkPanel } from './WorkPanel'

vi.mock('../../api/auth')
vi.mock('../../api/campaigns')
vi.mock('../../api/queue')
vi.mock('../../lib/download')

const expiresIn = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString()

const EXPIRED_NOTE =
  'Время на эту работу вышло, она вернулась в очередь. Если работа снова достанется вам, оценки и текст подставятся из черновика.'

/** Рабочее место с работой, срок которой по часам клиента истекает через две секунды. */
async function openExpired() {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const assignment = makeAssignment({ lock_expires_at: expiresIn(2) })
  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(
    makeQueueState({ current: assignment, available_count: 4 }),
  )
  renderAt('/review/c1', { as: expert })
  await screen.findByRole('heading', { level: 2, name: 'Отчёт по практике' })
  act(() => {
    vi.advanceTimersByTime(3000)
  })
  await screen.findByText(EXPIRED_NOTE)
  return { user, assignment }
}

const fileWork = {
  id: 'w2',
  title: 'Курсовая',
  kind: 'file',
  url: null,
  file_name: 'report.pdf',
} as const

function renderPanel(assignment: Assignment) {
  const onExpire = vi.fn()
  const onReleased = vi.fn()
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <WorkPanel assignment={assignment} onExpire={onExpire} onReleased={onReleased} />
    </QueryClientProvider>,
  )
  return { onExpire, onReleased, user: userEvent.setup() }
}

function tick(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

beforeEach(() => {
  vi.mocked(authApi.fetchMyCampaigns).mockResolvedValue([])
})

afterEach(() => {
  vi.useRealTimers()
})

test('штамп срока отсчитывает оставшееся время', () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  renderPanel(makeAssignment({ lock_expires_at: expiresIn(24 * 60 + 7) }))

  const stamp = screen.getByText('осталось 24:07')
  expect(stamp).toHaveClass('stamp', 'stamp--out')

  tick(1000)

  expect(screen.getByText('осталось 24:06')).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 2, name: 'Отчёт по практике' })).toBeInTheDocument()
})

test('меньше пяти минут: штамп красный, об этом объявлено один раз', () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  renderPanel(makeAssignment({ lock_expires_at: expiresIn(5 * 60 + 1) }))
  const live = screen.getByRole('status')
  expect(live).toHaveAttribute('aria-live', 'polite')
  expect(live).toBeEmptyDOMElement()
  expect(screen.getByText('осталось 05:01')).toHaveClass('stamp--out')

  tick(2000)

  expect(screen.getByText('осталось 04:59')).toHaveClass('stamp--due')
  expect(live).toHaveTextContent('Осталось меньше 5 минут')
  // Сам отсчёт — не «живая» область: скринридер не читает его каждую секунду.
  expect(screen.getByText('осталось 04:59').closest('[aria-live]')).toBeNull()
})

test('срок истёк: «время вышло», onExpire вызван один раз, вернуть в очередь уже нельзя', () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const { onExpire } = renderPanel(makeAssignment({ lock_expires_at: expiresIn(2) }))
  expect(onExpire).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Вернуть в очередь' })).toBeInTheDocument()

  tick(3000)

  expect(screen.getByText('время вышло')).toHaveClass('stamp--due')
  expect(screen.getByRole('status')).toHaveTextContent('Время на эту работу вышло')
  expect(screen.queryByRole('button', { name: 'Вернуть в очередь' })).not.toBeInTheDocument()

  tick(5000)

  expect(onExpire).toHaveBeenCalledTimes(1)
})

test('работа-ссылка: «Открыть работу» в новой вкладке и сам адрес', () => {
  renderPanel(makeAssignment())

  const link = screen.getByRole('link', { name: 'Открыть работу' })
  expect(link).toHaveAttribute('href', 'https://docs.example.org/report')
  expect(link).toHaveAttribute('target', '_blank')
  expect(link).toHaveAttribute('rel', 'noreferrer')
  expect(screen.getByText('https://docs.example.org/report')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Скачать/ })).not.toBeInTheDocument()
})

test('работа-файл скачивается под своим именем', async () => {
  const blob = new Blob(['pdf'])
  vi.mocked(campaignsApi.downloadWorkFile).mockResolvedValue({ blob, fileName: null })
  const { user } = renderPanel(makeAssignment({ work: fileWork }))

  await user.click(screen.getByRole('button', { name: 'Скачать report.pdf' }))

  await waitFor(() => expect(download.saveBlob).toHaveBeenCalledWith(blob, 'report.pdf'))
  expect(campaignsApi.downloadWorkFile).toHaveBeenCalledWith('w2')
  expect(screen.queryByRole('link', { name: 'Открыть работу' })).not.toBeInTheDocument()
})

test('ошибка скачивания показана рядом с кнопкой', async () => {
  vi.mocked(campaignsApi.downloadWorkFile).mockRejectedValue(new ApiError(404, 'Файл не найден'))
  const { user } = renderPanel(makeAssignment({ work: fileWork }))

  await user.click(screen.getByRole('button', { name: 'Скачать report.pdf' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Файл не найден')
  expect(download.saveBlob).not.toHaveBeenCalled()
})

test('«Вернуть в очередь» сначала спрашивает подтверждение', async () => {
  vi.mocked(queueApi.releaseAssignment).mockResolvedValue(undefined)
  const { user, onReleased } = renderPanel(makeAssignment())

  await user.click(screen.getByRole('button', { name: 'Вернуть в очередь' }))

  expect(queueApi.releaseAssignment).not.toHaveBeenCalled()

  await user.click(screen.getByRole('button', { name: 'Да, вернуть' }))

  await waitFor(() => expect(onReleased).toHaveBeenCalledTimes(1))
  expect(queueApi.releaseAssignment).toHaveBeenCalledTimes(1)
  expect(queueApi.releaseAssignment).toHaveBeenCalledWith('a1')
})

test('на рабочем месте: возврат работы ведёт к «Взять следующую работу» с фокусом на ней', async () => {
  vi.mocked(queueApi.releaseAssignment).mockResolvedValue(undefined)
  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(
    makeQueueState({ current: makeAssignment(), available_count: 4 }),
  )
  const { user } = renderAt('/review/c1', { as: expert })
  await user.click(await screen.findByRole('button', { name: 'Вернуть в очередь' }))
  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(makeQueueState({ available_count: 5 }))

  await user.click(screen.getByRole('button', { name: 'Да, вернуть' }))

  const next = await screen.findByRole('button', { name: 'Взять следующую работу' })
  expect(queueApi.releaseAssignment).toHaveBeenCalledWith('a1')
  expect(screen.queryByRole('heading', { name: 'Отчёт по практике' })).not.toBeInTheDocument()
  await waitFor(() => expect(next).toHaveFocus())
})

test('на рабочем месте: ошибка возврата показана, работа остаётся на столе', async () => {
  vi.mocked(queueApi.releaseAssignment).mockRejectedValue(
    new ApiError(0, 'Не удалось связаться с сервером'),
  )
  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(
    makeQueueState({ current: makeAssignment(), available_count: 4 }),
  )
  const { user } = renderAt('/review/c1', { as: expert })

  await user.click(await screen.findByRole('button', { name: 'Вернуть в очередь' }))
  await user.click(screen.getByRole('button', { name: 'Да, вернуть' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось связаться с сервером')
  expect(screen.getByRole('heading', { level: 2, name: 'Отчёт по практике' })).toBeInTheDocument()
})

test('на рабочем месте: срок истёк — объяснение и «Взять работу заново»', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(
    makeQueueState({
      current: makeAssignment({ lock_expires_at: expiresIn(2) }),
      available_count: 4,
    }),
  )
  renderAt('/review/c1', { as: expert })
  await screen.findByRole('heading', { level: 2, name: 'Отчёт по практике' })

  tick(3000)

  expect(await screen.findByText(EXPIRED_NOTE)).toHaveClass('note--error')
  const again = makeAssignment({ lock_expires_at: expiresIn(30 * 60) })
  vi.mocked(queueApi.claimNext).mockResolvedValue(again)
  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(
    makeQueueState({ current: again, available_count: 4 }),
  )

  await user.click(screen.getByRole('button', { name: 'Взять работу заново' }))

  await waitFor(() =>
    expect(screen.queryByRole('button', { name: 'Взять работу заново' })).not.toBeInTheDocument(),
  )
  expect(queueApi.claimNext).toHaveBeenCalledWith('c1')
  expect(screen.getByText(/^осталось (30:00|29:5\d)$/)).toHaveClass('stamp--out')
  await waitFor(() =>
    expect(screen.getByRole('heading', { level: 2, name: 'Отчёт по практике' })).toHaveFocus(),
  )
})

test('часы клиента спешат: сервер вернул ту же выдачу с тем же сроком — форма снова доступна', async () => {
  const { user, assignment } = await openExpired()
  expect(screen.getByLabelText('Комментарий')).toBeDisabled()
  vi.mocked(queueApi.claimNext).mockResolvedValue(assignment)

  await user.click(screen.getByRole('button', { name: 'Взять работу заново' }))

  await waitFor(() => expect(screen.queryByText(EXPIRED_NOTE)).not.toBeInTheDocument())
  expect(screen.queryByRole('button', { name: 'Взять работу заново' })).not.toBeInTheDocument()
  expect(screen.getByLabelText('Комментарий')).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Отправить отзыв' })).toBeEnabled()
  const stamp = screen.getByText('срок контролирует сервер')
  expect(stamp).toHaveClass('stamp')
  expect(stamp).not.toHaveClass('stamp--due')
  expect(screen.queryByText('время вышло')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Вернуть в очередь' })).toBeInTheDocument()

  // Отсчёт по часам клиента больше не идёт и форму не отключает.
  act(() => {
    vi.advanceTimersByTime(5000)
  })
  expect(screen.getByLabelText('Комментарий')).toBeEnabled()
  expect(screen.getByText('срок контролирует сервер')).toBeInTheDocument()
})

test('работа досталась другая: черновик прежней выдачи удалён', async () => {
  localStorage.setItem('reviewloop.draft.a1', JSON.stringify({ scores: {}, text: 'Не успел' }))
  const { user } = await openExpired()
  expect(screen.getByLabelText('Комментарий')).toHaveValue('Не успел')
  const other = makeAssignment({
    id: 'a2',
    lock_expires_at: expiresIn(30 * 60),
    work: { id: 'w9', title: 'Эссе', kind: 'url', url: 'https://docs.example.org/essay', file_name: null },
  })
  vi.mocked(queueApi.claimNext).mockResolvedValue(other)
  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(
    makeQueueState({ current: other, available_count: 3 }),
  )

  await user.click(screen.getByRole('button', { name: 'Взять работу заново' }))

  expect(await screen.findByRole('heading', { level: 2, name: 'Эссе' })).toBeInTheDocument()
  expect(localStorage.getItem('reviewloop.draft.a1')).toBeNull()
  expect(screen.getByLabelText('Комментарий')).toHaveValue('')
})

test('та же работа взята заново с новым сроком: черновик на месте', async () => {
  localStorage.setItem('reviewloop.draft.a1', JSON.stringify({ scores: {}, text: 'Не успел' }))
  const { user } = await openExpired()
  const again = makeAssignment({ lock_expires_at: expiresIn(30 * 60) })
  vi.mocked(queueApi.claimNext).mockResolvedValue(again)
  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(
    makeQueueState({ current: again, available_count: 4 }),
  )

  await user.click(screen.getByRole('button', { name: 'Взять работу заново' }))

  await waitFor(() => expect(screen.queryByText(EXPIRED_NOTE)).not.toBeInTheDocument())
  expect(localStorage.getItem('reviewloop.draft.a1')).not.toBeNull()
  expect(screen.getByLabelText('Комментарий')).toHaveValue('Не успел')
})
