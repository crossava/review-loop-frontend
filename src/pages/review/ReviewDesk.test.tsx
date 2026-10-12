import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'

import * as authApi from '../../api/auth'
import { ApiError } from '../../api/client'
import * as queueApi from '../../api/queue'
import type { Assignment, QueueState } from '../../api/types'
import { makeAssignment, makeCampaign, makeQueueState } from '../../test/fixtures'
import { expert, renderAt } from '../../test/render'

vi.mock('../../api/auth')
vi.mock('../../api/queue')

function open(state: QueueState) {
  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(state)
  return renderAt('/review/c1', { as: expert })
}

beforeEach(() => {
  vi.mocked(authApi.fetchMyCampaigns).mockResolvedValue([])
})

test('пока очередь загружается, об этом сказано', async () => {
  vi.mocked(queueApi.fetchQueueState).mockReturnValue(new Promise(() => {}))

  renderAt('/review/c1', { as: expert })

  const status = await screen.findByRole('status')
  expect(status).toHaveTextContent('Загружаем очередь…')
  expect(status).toHaveAttribute('aria-busy', 'true')
})

test('чужая или несуществующая проверка: «не найдена» и путь назад', async () => {
  vi.mocked(queueApi.fetchQueueState).mockRejectedValue(new ApiError(404, 'Кампания не найдена'))

  renderAt('/review/c404', { as: expert })

  expect(await screen.findByRole('heading', { name: 'Проверка не найдена' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'К моим проверкам' })).toHaveAttribute('href', '/review')
  expect(queueApi.fetchQueueState).toHaveBeenCalledWith('c404')
})

test('другая ошибка загрузки показана текстом сервера', async () => {
  vi.mocked(queueApi.fetchQueueState).mockRejectedValue(
    new ApiError(0, 'Не удалось связаться с сервером'),
  )

  renderAt('/review/c1', { as: expert })

  expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось связаться с сервером')
  expect(screen.getByRole('link', { name: 'К моим проверкам' })).toBeInTheDocument()
})

test('шапка: название, статус и строка формуляра со счётчиками', async () => {
  open(makeQueueState({ done_count: 3, available_count: 12 }))

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Курсовые работы, осень 2026' }),
  ).toBeInTheDocument()
  const head = within(screen.getByRole('region', { name: 'Проверка' }))
  expect(head.getByText('идёт проверка')).toBeInTheDocument()
  expect(head.getByText('3')).toHaveClass('data')
  expect(head.getByText('3').parentElement).toHaveTextContent('проверено мной 3')
  expect(head.getByText('12')).toHaveClass('data')
  expect(head.getByText('12').parentElement).toHaveTextContent('ждут проверки 12')
})

test('проверка ещё не запущена: объяснение и «Обновить»', async () => {
  const { user } = open(makeQueueState({ campaign: makeCampaign() }))

  expect(
    await screen.findByText(
      'Проверка ещё не началась. Работы появятся здесь, когда организатор её запустит.',
    ),
  ).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Взять следующую работу' })).not.toBeInTheDocument()

  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(makeQueueState({ available_count: 2 }))
  await user.click(screen.getByRole('button', { name: 'Обновить' }))

  expect(await screen.findByRole('button', { name: 'Взять следующую работу' })).toBeInTheDocument()
})

test('проверка завершена: благодарность с числом отзывов, работы не выдаются', async () => {
  open(
    makeQueueState({
      campaign: makeCampaign({ status: 'finished', finished_at: '2026-10-20T17:30:00' }),
      done_count: 7,
      available_count: 2,
    }),
  )

  expect(
    await screen.findByText('Проверка завершена. Спасибо — ваших отзывов: 7.'),
  ).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Взять следующую работу' })).not.toBeInTheDocument()
})

test('есть работы в очереди: кнопка и пояснение про срок', async () => {
  open(makeQueueState({ available_count: 5 }))

  expect(await screen.findByRole('button', { name: 'Взять следующую работу' })).toBeEnabled()
  expect(
    screen.getByText(
      'На проверку одной работы — 30 минут. Если не успеете, работа вернётся в очередь.',
    ),
  ).toBeInTheDocument()
})

test('очередь пуста после своих проверок: объяснение и «Проверить ещё раз»', async () => {
  const { user } = open(makeQueueState({ done_count: 4, available_count: 0 }))

  expect(await screen.findByRole('heading', { name: 'Очередь пуста' })).toBeInTheDocument()
  expect(
    screen.getByText('Все доступные вам работы проверены или сейчас у других проверяющих.'),
  ).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Взять следующую работу' })).not.toBeInTheDocument()

  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(
    makeQueueState({ done_count: 4, available_count: 1 }),
  )
  await user.click(screen.getByRole('button', { name: 'Проверить ещё раз' }))

  expect(await screen.findByRole('button', { name: 'Взять следующую работу' })).toBeInTheDocument()
  expect(queueApi.fetchQueueState).toHaveBeenCalledTimes(2)
})

test('работ ещё не было: «Работ для вас пока нет»', async () => {
  open(makeQueueState({ done_count: 0, available_count: 0 }))

  expect(await screen.findByRole('heading', { name: 'Работ для вас пока нет' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Проверить ещё раз' })).toBeInTheDocument()
})

test('«Взять следующую работу» берёт работу, показывает её и переводит фокус на название', async () => {
  const assignment = makeAssignment()
  vi.mocked(queueApi.claimNext).mockResolvedValue(assignment)
  const { user } = open(makeQueueState({ available_count: 5 }))
  const claim = await screen.findByRole('button', { name: 'Взять следующую работу' })
  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(
    makeQueueState({ current: assignment, available_count: 4 }),
  )

  await user.click(claim)

  const title = await screen.findByRole('heading', { level: 2, name: 'Отчёт по практике' })
  expect(queueApi.claimNext).toHaveBeenCalledTimes(1)
  expect(queueApi.claimNext).toHaveBeenCalledWith('c1')
  expect(screen.queryByRole('button', { name: 'Взять следующую работу' })).not.toBeInTheDocument()
  await waitFor(() => expect(title).toHaveFocus())
})

test('уже взятая работа показана сразу после загрузки', async () => {
  open(makeQueueState({ current: makeAssignment(), available_count: 4 }))

  expect(
    await screen.findByRole('heading', { level: 2, name: 'Отчёт по практике' }),
  ).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Взять следующую работу' })).not.toBeInTheDocument()
})

test('очередь опустела к моменту взятия (404): пустое состояние без ошибки', async () => {
  vi.mocked(queueApi.claimNext).mockRejectedValue(new ApiError(404, 'Очередь пуста'))
  const { user } = open(makeQueueState({ done_count: 1, available_count: 1 }))
  const claim = await screen.findByRole('button', { name: 'Взять следующую работу' })
  // Что именно значит 404, решает перечитанное состояние очереди.
  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(
    makeQueueState({ done_count: 1, available_count: 0 }),
  )

  await user.click(claim)

  const heading = await screen.findByRole('heading', { name: 'Очередь пуста' })
  expect(queueApi.fetchQueueState).toHaveBeenCalledTimes(2)
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.queryByText('Очередь пуста', { selector: '.note' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Взять следующую работу' })).not.toBeInTheDocument()
  await waitFor(() => expect(heading).toHaveFocus())
})

test('404 при взятии, а участие в проверке отозвано: «Проверка не найдена»', async () => {
  vi.mocked(queueApi.claimNext).mockRejectedValue(new ApiError(404, 'Кампания не найдена'))
  const { user } = open(makeQueueState({ available_count: 1 }))
  const claim = await screen.findByRole('button', { name: 'Взять следующую работу' })
  vi.mocked(queueApi.fetchQueueState).mockRejectedValue(new ApiError(404, 'Кампания не найдена'))

  await user.click(claim)

  expect(await screen.findByRole('heading', { name: 'Проверка не найдена' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'К моим проверкам' })).toHaveAttribute('href', '/review')
  expect(screen.queryByRole('heading', { name: 'Очередь пуста' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Взять следующую работу' })).not.toBeInTheDocument()
})

test('409 при взятии, потому что проверку завершили: показано «завершена», а не тупик с ошибкой', async () => {
  vi.mocked(queueApi.claimNext).mockRejectedValue(new ApiError(409, 'Проверка уже завершена'))
  const { user } = open(makeQueueState({ done_count: 3, available_count: 1 }))
  const claim = await screen.findByRole('button', { name: 'Взять следующую работу' })
  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(
    makeQueueState({
      campaign: makeCampaign({ status: 'finished', finished_at: '2026-10-20T17:30:00' }),
      done_count: 3,
    }),
  )

  await user.click(claim)

  expect(
    await screen.findByText('Проверка завершена. Спасибо — ваших отзывов: 3.'),
  ).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Взять следующую работу' })).not.toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('другая ошибка взятия работы показана, кнопка снова доступна', async () => {
  vi.mocked(queueApi.claimNext).mockRejectedValue(new ApiError(409, 'Проверка уже завершена'))
  const { user } = open(makeQueueState({ available_count: 1 }))

  await user.click(await screen.findByRole('button', { name: 'Взять следующую работу' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Проверка уже завершена')
  expect(screen.getByRole('button', { name: 'Взять следующую работу' })).toBeEnabled()
})

test('пока работа берётся, кнопка отключена — второй запрос не уходит', async () => {
  let resolve!: (assignment: Assignment) => void
  vi.mocked(queueApi.claimNext).mockReturnValue(
    new Promise<Assignment>((done) => {
      resolve = done
    }),
  )
  const { user } = open(makeQueueState({ available_count: 2 }))

  await user.click(await screen.findByRole('button', { name: 'Взять следующую работу' }))

  const busy = await screen.findByRole('button', { name: 'Берём работу…' })
  expect(busy).toBeDisabled()
  await user.click(busy)
  expect(queueApi.claimNext).toHaveBeenCalledTimes(1)

  const assignment = makeAssignment()
  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(makeQueueState({ current: assignment }))
  resolve(assignment)
  expect(
    await screen.findByRole('heading', { level: 2, name: 'Отчёт по практике' }),
  ).toBeInTheDocument()
})
