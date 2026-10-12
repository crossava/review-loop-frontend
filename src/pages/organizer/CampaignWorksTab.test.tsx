import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'

import * as campaignsApi from '../../api/campaigns'
import { ApiError } from '../../api/client'
import type { Campaign, Work } from '../../api/types'
import * as download from '../../lib/download'
import { makeCampaign, makeWork } from '../../test/fixtures'
import { organizer, renderAt } from '../../test/render'

vi.mock('../../api/campaigns')
vi.mock('../../lib/download')

const fileWork = makeWork({
  id: 'w2',
  title: 'Курсовая',
  kind: 'file',
  url: null,
  file_name: 'report.pdf',
  author_name: null,
})

function open(campaign: Campaign, works: Work[] = []) {
  vi.mocked(campaignsApi.fetchCampaign).mockResolvedValue(campaign)
  vi.mocked(campaignsApi.fetchWorks).mockResolvedValue(works)
  return renderAt('/organizer/campaigns/c1/works', { as: organizer })
}

const activeAt = { status: 'active', started_at: '2026-10-12T11:00:00' } as const

beforeEach(() => {
  vi.mocked(campaignsApi.fetchCampaigns).mockResolvedValue([])
  vi.mocked(campaignsApi.fetchMembers).mockResolvedValue([])
})

test('добавление по ссылке: аргументы вызова, список перечитан, форма очищена', async () => {
  const added = makeWork()
  vi.mocked(campaignsApi.addUrlWork).mockResolvedValue(added)
  const { user } = open(makeCampaign())
  expect(await screen.findByText('Работ пока нет. Добавьте первую — ссылкой или файлом.')).toBeInTheDocument()
  vi.mocked(campaignsApi.fetchWorks).mockResolvedValue([added])

  expect(screen.getByRole('radio', { name: 'Ссылка' })).toBeChecked()
  await user.type(screen.getByLabelText('Название работы'), ' Отчёт по практике ')
  await user.type(screen.getByLabelText('Автор'), 'Анна Смирнова')
  await user.type(screen.getByLabelText('Ссылка на работу'), 'https://docs.example.org/report')
  await user.click(screen.getByRole('button', { name: 'Добавить работу' }))

  const link = await screen.findByRole('link', { name: 'Открыть ссылку' })
  expect(link).toHaveAttribute('href', 'https://docs.example.org/report')
  expect(link).toHaveAttribute('target', '_blank')
  expect(link).toHaveAttribute('rel', 'noreferrer')
  expect(campaignsApi.addUrlWork).toHaveBeenCalledTimes(1)
  expect(campaignsApi.addUrlWork).toHaveBeenCalledWith('c1', {
    title: 'Отчёт по практике',
    url: 'https://docs.example.org/report',
    author_name: 'Анна Смирнова',
  })
  expect(campaignsApi.fetchWorks).toHaveBeenCalledTimes(2)
  expect(screen.getByLabelText('Название работы')).toHaveValue('')
  expect(screen.getByLabelText('Автор')).toHaveValue('')
  expect(screen.getByLabelText('Ссылка на работу')).toHaveValue('')
  expect(screen.getByLabelText('Название работы')).toHaveFocus()
})

test('в экспертной проверке автор необязателен', async () => {
  vi.mocked(campaignsApi.addUrlWork).mockResolvedValue(makeWork({ author_name: null }))
  const { user } = open(makeCampaign())

  await user.type(await screen.findByLabelText('Название работы'), 'Отчёт')
  await user.type(screen.getByLabelText('Ссылка на работу'), 'https://docs.example.org/report')
  await user.click(screen.getByRole('button', { name: 'Добавить работу' }))

  await waitFor(() =>
    expect(campaignsApi.addUrlWork).toHaveBeenCalledWith('c1', {
      title: 'Отчёт',
      url: 'https://docs.example.org/report',
      author_name: null,
    }),
  )
})

test('загрузка файла: в запрос уходит выбранный файл', async () => {
  vi.mocked(campaignsApi.uploadFileWork).mockResolvedValue(fileWork)
  const file = new File(['%PDF'], 'report.pdf', { type: 'application/pdf' })
  const { user } = open(makeCampaign())

  await user.click(await screen.findByRole('radio', { name: 'Файл' }))
  expect(screen.queryByLabelText('Ссылка на работу')).not.toBeInTheDocument()
  expect(screen.getByText(/до 25 МБ/)).toBeInTheDocument()
  await user.type(screen.getByLabelText('Название работы'), 'Курсовая')
  await user.type(screen.getByLabelText('Автор'), 'Олег')
  await user.upload(screen.getByLabelText('Файл работы'), file)
  await user.click(screen.getByRole('button', { name: 'Добавить работу' }))

  await waitFor(() => expect(campaignsApi.uploadFileWork).toHaveBeenCalledTimes(1))
  const [campaignId, fields] = vi.mocked(campaignsApi.uploadFileWork).mock.calls[0]!
  expect(campaignId).toBe('c1')
  expect(fields.title).toBe('Курсовая')
  expect(fields.authorName).toBe('Олег')
  expect(fields.file).toBe(file)
  expect(campaignsApi.addUrlWork).not.toHaveBeenCalled()
  await waitFor(() =>
    expect(screen.getByLabelText<HTMLInputElement>('Файл работы').files).toHaveLength(0),
  )
})

test('p2p без автора — ошибка у поля, запрос не уходит', async () => {
  const { user } = open(makeCampaign({ mode: 'p2p' }))

  expect(
    await screen.findByText(
      'Автору будет создано приглашение — он получит чужие работы на проверку',
    ),
  ).toBeInTheDocument()
  await user.type(screen.getByLabelText('Название работы'), 'Эссе')
  await user.type(screen.getByLabelText('Ссылка на работу'), 'https://docs.example.org/essay')
  await user.click(screen.getByRole('button', { name: 'Добавить работу' }))

  expect(screen.getByText('Укажите автора работы')).toBeInTheDocument()
  expect(screen.getByLabelText('Автор')).toHaveAttribute('aria-invalid', 'true')
  expect(screen.getByLabelText('Автор')).toHaveFocus()
  expect(campaignsApi.addUrlWork).not.toHaveBeenCalled()
})

test('без названия, ссылки или файла запрос не уходит', async () => {
  const { user } = open(makeCampaign())

  await user.click(await screen.findByRole('button', { name: 'Добавить работу' }))
  expect(screen.getByText('Введите название работы')).toBeInTheDocument()
  expect(screen.getByText('Вставьте ссылку на работу')).toBeInTheDocument()

  await user.click(screen.getByRole('radio', { name: 'Файл' }))
  await user.click(screen.getByRole('button', { name: 'Добавить работу' }))
  expect(screen.getByText('Выберите файл')).toBeInTheDocument()

  expect(campaignsApi.addUrlWork).not.toHaveBeenCalled()
  expect(campaignsApi.uploadFileWork).not.toHaveBeenCalled()
})

test('файл больше лимита (413): сообщение сервера показано, поля не очищены', async () => {
  vi.mocked(campaignsApi.uploadFileWork).mockRejectedValue(
    new ApiError(413, 'Файл больше 25 МБ'),
  )
  const file = new File(['x'], 'huge.zip', { type: 'application/zip' })
  const { user } = open(makeCampaign())

  await user.click(await screen.findByRole('radio', { name: 'Файл' }))
  await user.type(screen.getByLabelText('Название работы'), 'Архив')
  await user.upload(screen.getByLabelText('Файл работы'), file)
  await user.click(screen.getByRole('button', { name: 'Добавить работу' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Файл больше 25 МБ')
  expect(screen.getByLabelText('Название работы')).toHaveValue('Архив')
  expect(screen.getByLabelText<HTMLInputElement>('Файл работы').files?.[0]).toBe(file)
  expect(screen.getByRole('button', { name: 'Добавить работу' })).toBeEnabled()
})

test('таблица: счётчик, автор, дата; файл скачивается через saveBlob', async () => {
  const blob = new Blob(['%PDF'])
  vi.mocked(campaignsApi.downloadWorkFile).mockResolvedValue({ blob, fileName: 'report.pdf' })
  const { user } = open(makeCampaign(), [makeWork(), fileWork])

  expect(await screen.findByText('2 работы')).toBeInTheDocument()
  const first = screen.getByText('Отчёт по практике').closest('tr')!
  expect(within(first).getByText('Анна Смирнова')).toBeInTheDocument()
  expect(within(first).getByText('12.10.2026 10:15')).toBeInTheDocument()
  const second = screen.getByText('Курсовая').closest('tr')!
  expect(within(second).getByText('—')).toBeInTheDocument()

  await user.click(within(second).getByRole('button', { name: 'Скачать report.pdf' }))

  await waitFor(() => expect(download.saveBlob).toHaveBeenCalledWith(blob, 'report.pdf'))
  expect(campaignsApi.downloadWorkFile).toHaveBeenCalledWith('w2')
})

test('ошибка скачивания показана', async () => {
  vi.mocked(campaignsApi.downloadWorkFile).mockRejectedValue(new ApiError(404, 'Файл не найден'))
  const { user } = open(makeCampaign(), [fileWork])

  await user.click(await screen.findByRole('button', { name: 'Скачать report.pdf' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Файл не найден')
  expect(download.saveBlob).not.toHaveBeenCalled()
})

test('удаление работы — только после подтверждения', async () => {
  vi.mocked(campaignsApi.deleteWork).mockResolvedValue(undefined)
  const { user } = open(makeCampaign(), [makeWork()])

  await user.click(await screen.findByRole('button', { name: 'Удалить: Отчёт по практике' }))
  expect(campaignsApi.deleteWork).not.toHaveBeenCalled()
  vi.mocked(campaignsApi.fetchWorks).mockResolvedValue([])
  await user.click(screen.getByRole('button', { name: 'Да, удалить' }))

  expect(await screen.findByText('Работ пока нет. Добавьте первую — ссылкой или файлом.')).toBeInTheDocument()
  expect(campaignsApi.deleteWork).toHaveBeenCalledWith('w1')
  expect(screen.getByLabelText('Название работы')).toHaveFocus()
})

test('файл, выбранный до переключения на «Ссылка» и обратно, не отправляется', async () => {
  const file = new File(['%PDF'], 'report.pdf', { type: 'application/pdf' })
  const { user } = open(makeCampaign())

  await user.click(await screen.findByRole('radio', { name: 'Файл' }))
  await user.upload(screen.getByLabelText('Файл работы'), file)
  await user.click(screen.getByRole('radio', { name: 'Ссылка' }))
  await user.click(screen.getByRole('radio', { name: 'Файл' }))
  expect(screen.getByLabelText<HTMLInputElement>('Файл работы').files).toHaveLength(0)
  await user.type(screen.getByLabelText('Название работы'), 'Курсовая')
  await user.click(screen.getByRole('button', { name: 'Добавить работу' }))

  expect(screen.getByText('Выберите файл')).toBeInTheDocument()
  expect(campaignsApi.uploadFileWork).not.toHaveBeenCalled()
})

test('ошибка «Выберите файл» снимается при переключении способа', async () => {
  const { user } = open(makeCampaign())

  await user.click(await screen.findByRole('radio', { name: 'Файл' }))
  await user.click(screen.getByRole('button', { name: 'Добавить работу' }))
  expect(screen.getByText('Выберите файл')).toBeInTheDocument()
  await user.click(screen.getByRole('radio', { name: 'Ссылка' }))
  await user.click(screen.getByRole('radio', { name: 'Файл' }))

  expect(screen.queryByText('Выберите файл')).not.toBeInTheDocument()
})

test('в запущенной p2p формы нет и объяснено почему', async () => {
  open(makeCampaign({ mode: 'p2p', ...activeAt }), [makeWork()])

  expect(await screen.findByText('Отчёт по практике')).toBeInTheDocument()
  expect(
    screen.getByText(
      'Проверка запущена: работы уже распределены между студентами, добавить новые нельзя.',
    ),
  ).toBeInTheDocument()
  expect(screen.queryByLabelText('Название работы')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Добавить работу' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Удалить/ })).not.toBeInTheDocument()
})

test('в запущенной экспертной форма есть, а «Удалить» нет', async () => {
  open(makeCampaign(activeAt), [makeWork()])

  expect(await screen.findByText('Отчёт по практике')).toBeInTheDocument()
  expect(screen.getByLabelText('Название работы')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Добавить работу' })).toBeEnabled()
  expect(screen.queryByRole('button', { name: /Удалить/ })).not.toBeInTheDocument()
})

test('в завершённой кампании работы не добавляются', async () => {
  open(makeCampaign({ status: 'finished', finished_at: '2026-10-20T17:30:00' }), [makeWork()])

  expect(
    await screen.findByText('Кампания завершена — новые работы не принимаются.'),
  ).toBeInTheDocument()
  expect(screen.queryByLabelText('Название работы')).not.toBeInTheDocument()
})

test('ошибка загрузки списка работ показана', async () => {
  vi.mocked(campaignsApi.fetchCampaign).mockResolvedValue(makeCampaign())
  vi.mocked(campaignsApi.fetchWorks).mockRejectedValue(
    new ApiError(0, 'Не удалось связаться с сервером'),
  )

  renderAt('/organizer/campaigns/c1/works', { as: organizer })

  expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось связаться с сервером')
})
