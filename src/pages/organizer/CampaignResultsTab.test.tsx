import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import * as campaignsApi from '../../api/campaigns'
import { ApiError } from '../../api/client'
import type { Campaign, Results } from '../../api/types'
import * as download from '../../lib/download'
import { makeCampaign, makeResults, makeReview, makeWorkResult } from '../../test/fixtures'
import { organizer, renderAt } from '../../test/render'

vi.mock('../../api/campaigns')
vi.mock('../../lib/download')

const criteria: Campaign['criteria'] = [
  { id: 'k1', title: 'Структура', description: null, position: 0 },
  { id: 'k2', title: 'Выводы', description: null, position: 1 },
]

const active = makeCampaign({
  status: 'active',
  started_at: '2026-10-12T11:00:00',
  n_reviews_per_work: 2,
  criteria,
})

const reviewed = makeWorkResult({
  reviews_count: 2,
  overall: { count: 2, mean: 4.3333, stddev: 0.4714, minimum: 4, maximum: 4.6667 },
  criteria: [
    { criterion_id: 'k1', title: 'Структура', count: 2, mean: 4.5, stddev: 0.5, minimum: 4, maximum: 5 },
    { criterion_id: 'k2', title: 'Выводы', count: 2, mean: 4.1667, stddev: 0.2, minimum: 4, maximum: 4.3 },
  ],
  reviews: [
    makeReview({
      scores: [
        { criterion_id: 'k1', value: 4 },
        { criterion_id: 'k2', value: 5 },
      ],
      average: 4.5,
    }),
    makeReview({
      feedback_id: 'f2',
      reviewer_name: 'Ольга Сергеевна',
      kind: 'voice',
      text: null,
      transcript: 'Выводы не следуют из данных.',
      has_audio: true,
      average: 4,
      scores: [
        { criterion_id: 'k1', value: 5 },
        { criterion_id: 'k2', value: 3 },
      ],
    }),
  ],
})

const waiting = makeWorkResult({
  work: {
    id: 'w2',
    title: 'Курсовая',
    kind: 'file',
    url: null,
    file_name: 'report.pdf',
    author_name: null,
  },
})

function resultsOf(campaign: Campaign, patch: Partial<Results> = {}): Results {
  return makeResults({
    campaign,
    summary: {
      works_total: 5,
      works_reviewed: 3,
      reviews_done: 7,
      reviews_in_progress: 1,
      reviews_expected: 10,
      members_total: 4,
      members_joined: 2,
    },
    works: [reviewed, waiting],
    ...patch,
  })
}

function open(campaign: Campaign, results: Results = resultsOf(campaign)) {
  vi.mocked(campaignsApi.fetchCampaign).mockResolvedValue(campaign)
  vi.mocked(campaignsApi.fetchResults).mockResolvedValue(results)
  return renderAt('/organizer/campaigns/c1/results', { as: organizer })
}

beforeEach(() => {
  vi.mocked(campaignsApi.fetchCampaigns).mockResolvedValue([])
  URL.createObjectURL = vi.fn(() => 'blob:audio-1')
  URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
  vi.useRealTimers()
})

test('сводка считается из summary', async () => {
  open(active)

  const list = await screen.findByRole('list', { name: 'Ход проверки' })
  const items = within(list)
    .getAllByRole('listitem')
    .map((item) => item.textContent)
  expect(items).toEqual([
    'Проверено работ: 3 из 5',
    'Отзывов: 7 из 10',
    'В работе: 1',
    'Вошли: 2 из 4 участников',
  ])
  // Счётчики — обычный текст с моноширинными числами; штамп остаётся за событиями выдачи.
  expect(list.querySelector('.stamp')).toBeNull()
  expect(within(list).getByText('3 из 5')).toHaveClass('data')
  expect(campaignsApi.fetchResults).toHaveBeenCalledWith('c1')
})

test('под названием проверенной работы — формуляр: штамп «проверено» с датой и имя проверяющего', async () => {
  const later = {
    ...reviewed,
    reviews: [reviewed.reviews[0]!, { ...reviewed.reviews[1]!, created_at: '2026-10-14T09:30:00' }],
  }
  open(active, resultsOf(active, { works: [later, waiting] }))

  const table = within(await screen.findByRole('table', { name: 'Результаты по работам' }))
  const row = table.getByText('Отчёт по практике').closest('tr')!
  const trail = within(within(row).getByRole('list', { name: 'Формуляр проверки' }))
  const entries = trail.getAllByRole('listitem').map((item) => item.textContent)
  expect(entries).toEqual([
    'проверено 13.10 14:05 Иван Петрович',
    'проверено 14.10 09:30 Ольга Сергеевна',
  ])
  expect(trail.getByText('проверено 13.10 14:05')).toHaveClass('stamp', 'stamp--returned')
  expect(trail.getByText('Иван Петрович')).not.toHaveClass('stamp')

  const empty = table.getByText('Курсовая').closest('tr')!
  expect(within(empty).queryByRole('list')).not.toBeInTheDocument()
  expect(within(empty).getByText('ждёт')).toHaveClass('stamp--waiting')
})

test('строка работы: средние по критериям с запятой, без отзывов — прочерки', async () => {
  open(active)

  const table = within(await screen.findByRole('table', { name: 'Результаты по работам' }))
  expect(table.getAllByRole('columnheader').map((th) => th.textContent)).toEqual([
    'Работа',
    'Отзывов',
    'Структура',
    'Выводы',
    'Средний балл',
    'Разброс',
  ])

  const row = within(table.getByText('Отчёт по практике').closest('tr')!)
  expect(row.getByText('Анна Смирнова')).toBeInTheDocument()
  expect(row.getByText('2')).toBeInTheDocument()
  expect(row.getByText('проверено')).toBeInTheDocument()
  expect(row.getByText('4,50')).toBeInTheDocument()
  expect(row.getByText('4,17')).toBeInTheDocument()
  expect(row.getByText('4,33')).toBeInTheDocument()
  expect(row.getByText('0,47')).toBeInTheDocument()

  const empty = within(table.getByText('Курсовая').closest('tr')!)
  expect(empty.getByText('0')).toBeInTheDocument()
  expect(empty.getByText('ждёт')).toBeInTheDocument()
  expect(empty.getAllByText('—')).toHaveLength(4)
  expect(screen.queryByText(/NaN|null|undefined/)).not.toBeInTheDocument()
  // блок отзывов есть только у работы с отзывами
  expect(screen.getAllByText(/^Отзывы \(/)).toHaveLength(1)
})

test('штамп хода: в экспертной — «идёт», пока отзывов меньше нужного; в p2p хватает одного', async () => {
  const one = { ...reviewed, reviews_count: 1, reviews: reviewed.reviews.slice(0, 1) }
  const view = open(active, resultsOf(active, { works: [one] }))

  const row = (await screen.findByText('Отчёт по практике')).closest('tr')!
  expect(within(row).getByText('идёт')).toBeInTheDocument()
  view.unmount()

  const p2p = { ...active, mode: 'p2p' as const }
  open(p2p, resultsOf(p2p, { works: [one] }))

  const p2pRow = (await screen.findByText('Отчёт по практике')).closest('tr')!
  expect(within(p2pRow).getByText('проверено')).toBeInTheDocument()
})

test('раскрытие отзывов показывает имя, оценки, текст и расшифровку', async () => {
  const { user } = open(active)

  const toggle = await screen.findByText('Отзывы (2)')
  const details = toggle.closest('details')!
  expect(details).not.toHaveAttribute('open')
  await user.click(toggle)
  expect(details).toHaveAttribute('open')

  const [first, second] = within(details).getAllByRole('article')
  const one = within(first!)
  expect(one.getByText('Иван Петрович')).toBeInTheDocument()
  expect(one.getByText('13.10.2026 14:05')).toBeInTheDocument()
  expect(one.getByText('Структура').parentElement).toHaveTextContent('Структура: 4')
  expect(one.getByText('Выводы').parentElement).toHaveTextContent('Выводы: 5')
  expect(one.getByText('Средний балл').parentElement).toHaveTextContent('Средний балл: 4,50')
  expect(one.getByText('Хорошая структура, но выводы слабые.')).toBeInTheDocument()
  expect(one.queryByText('Расшифровка')).not.toBeInTheDocument()
  expect(one.queryByRole('button', { name: 'Прослушать запись' })).not.toBeInTheDocument()

  const two = within(second!)
  expect(two.getByText('Ольга Сергеевна')).toBeInTheDocument()
  expect(two.getByText('Расшифровка')).toBeInTheDocument()
  expect(two.getByText('Выводы не следуют из данных.')).toBeInTheDocument()
  expect(two.getByRole('button', { name: 'Прослушать запись' })).toBeInTheDocument()
})

test('«Скачать xlsx» сохраняет файл с именем из ответа', async () => {
  const blob = new Blob(['xlsx'])
  vi.mocked(campaignsApi.downloadResultsXlsx).mockResolvedValue({
    blob,
    fileName: 'Курсовые работы.xlsx',
  })
  const { user } = open(active)

  await user.click(await screen.findByRole('button', { name: 'Скачать xlsx' }))

  await waitFor(() => expect(download.saveBlob).toHaveBeenCalledWith(blob, 'Курсовые работы.xlsx'))
  expect(campaignsApi.downloadResultsXlsx).toHaveBeenCalledWith('c1')
})

test('без имени в ответе файл называется results.xlsx; ошибка выгрузки показана', async () => {
  const blob = new Blob(['xlsx'])
  vi.mocked(campaignsApi.downloadResultsXlsx)
    .mockResolvedValueOnce({ blob, fileName: null })
    .mockRejectedValue(new ApiError(0, 'Не удалось связаться с сервером'))
  const { user } = open(active)

  await user.click(await screen.findByRole('button', { name: 'Скачать xlsx' }))
  await waitFor(() => expect(download.saveBlob).toHaveBeenCalledWith(blob, 'results.xlsx'))

  await user.click(screen.getByRole('button', { name: 'Скачать xlsx' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось связаться с сервером')
  expect(download.saveBlob).toHaveBeenCalledTimes(1)
})

test('«Прослушать запись» запрашивает аудио и показывает плеер', async () => {
  const blob = new Blob(['ogg'])
  vi.mocked(campaignsApi.downloadFeedbackAudio).mockResolvedValue({ blob, fileName: null })
  const { user, unmount } = open(active)

  await user.click(await screen.findByText('Отзывы (2)'))
  await user.click(screen.getByRole('button', { name: 'Прослушать запись' }))

  const audio = await screen.findByLabelText<HTMLAudioElement>('Запись отзыва')
  expect(audio.tagName).toBe('AUDIO')
  expect(audio).toHaveAttribute('src', 'blob:audio-1')
  expect(audio).toHaveAttribute('controls')
  expect(campaignsApi.downloadFeedbackAudio).toHaveBeenCalledWith('f2')
  expect(URL.createObjectURL).toHaveBeenCalledWith(blob)
  expect(screen.queryByRole('button', { name: 'Прослушать запись' })).not.toBeInTheDocument()

  unmount()
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:audio-1')
})

test('ошибка загрузки аудио показана рядом с кнопкой', async () => {
  vi.mocked(campaignsApi.downloadFeedbackAudio).mockRejectedValue(
    new ApiError(404, 'Запись не найдена'),
  )
  const { user } = open(active)

  await user.click(await screen.findByText('Отзывы (2)'))
  await user.click(screen.getByRole('button', { name: 'Прослушать запись' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Запись не найдена')
  expect(screen.getByRole('button', { name: 'Прослушать запись' })).toBeEnabled()
})

test('ошибка загрузки результатов — alert', async () => {
  vi.mocked(campaignsApi.fetchCampaign).mockResolvedValue(active)
  vi.mocked(campaignsApi.fetchResults).mockRejectedValue(
    new ApiError(0, 'Не удалось связаться с сервером'),
  )

  renderAt('/organizer/campaigns/c1/results', { as: organizer })

  expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось связаться с сервером')
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})

test('без работ — пустое состояние', async () => {
  const draft = makeCampaign({ criteria })
  open(draft, makeResults({ campaign: draft }))

  expect(
    await screen.findByText(
      'Результаты появятся, когда в кампании будут работы и первые отзывы.',
    ),
  ).toBeInTheDocument()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})

test('в завершённой кампании автообновления нет', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const finished = { ...active, status: 'finished' as const, finished_at: '2026-10-20T17:30:00' }
  open(finished)

  expect(await screen.findByText('Отчёт по практике')).toBeInTheDocument()
  await act(async () => {
    await vi.advanceTimersByTimeAsync(20000)
  })

  expect(campaignsApi.fetchResults).toHaveBeenCalledTimes(1)
})

test('в активной кампании результаты перечитываются сами', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  open(active)

  expect(await screen.findByText('Отчёт по практике')).toBeInTheDocument()
  expect(campaignsApi.fetchResults).toHaveBeenCalledTimes(1)
  await act(async () => {
    await vi.advanceTimersByTimeAsync(20000)
  })

  expect(vi.mocked(campaignsApi.fetchResults).mock.calls.length).toBeGreaterThanOrEqual(2)
})
