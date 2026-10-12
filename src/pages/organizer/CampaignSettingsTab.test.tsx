import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'

import * as campaignsApi from '../../api/campaigns'
import { ApiError } from '../../api/client'
import type { Campaign } from '../../api/types'
import { makeCampaign } from '../../test/fixtures'
import { organizer, renderAt } from '../../test/render'

vi.mock('../../api/campaigns')

const criteria: Campaign['criteria'] = [
  { id: 'k1', title: 'Структура', description: null, position: 0 },
  { id: 'k2', title: 'Выводы', description: 'Следуют ли из данных', position: 1 },
]

function open(campaign: Campaign) {
  vi.mocked(campaignsApi.fetchCampaign).mockResolvedValue(campaign)
  return renderAt('/organizer/campaigns/c1', { as: organizer })
}

beforeEach(() => {
  vi.mocked(campaignsApi.fetchCampaigns).mockResolvedValue([])
})

test('правка названия отправляет только title', async () => {
  const campaign = makeCampaign({ description: 'Осенний поток' })
  vi.mocked(campaignsApi.updateCampaign).mockResolvedValue({ ...campaign, title: 'Курсовые, 3 курс' })
  const { user } = open(campaign)

  const title = await screen.findByLabelText('Название')
  expect(title).toHaveValue('Курсовые работы, осень 2026')
  expect(screen.getByLabelText('Описание')).toHaveValue('Осенний поток')
  await user.clear(title)
  await user.type(title, 'Курсовые, 3 курс')
  await user.click(screen.getByRole('button', { name: 'Сохранить параметры' }))

  expect(await screen.findByText('Параметры сохранены')).toBeInTheDocument()
  expect(campaignsApi.updateCampaign).toHaveBeenCalledTimes(1)
  expect(campaignsApi.updateCampaign).toHaveBeenCalledWith('c1', { title: 'Курсовые, 3 курс' })
})

test('изменённые шкала и описание уходят вместе, очищенное описание — null', async () => {
  const campaign = makeCampaign({ description: 'Осенний поток' })
  vi.mocked(campaignsApi.updateCampaign).mockResolvedValue(campaign)
  const { user } = open(campaign)

  await user.clear(await screen.findByLabelText('Описание'))
  await user.clear(screen.getByLabelText('до'))
  await user.type(screen.getByLabelText('до'), '10')
  await user.click(screen.getByRole('button', { name: 'Сохранить параметры' }))

  await waitFor(() =>
    expect(campaignsApi.updateCampaign).toHaveBeenCalledWith('c1', {
      description: null,
      scale_max: 10,
    }),
  )
})

test('без изменений запрос не уходит', async () => {
  const { user } = open(makeCampaign())

  await user.click(await screen.findByRole('button', { name: 'Сохранить параметры' }))

  expect(screen.getByText('Изменений нет — сохранять нечего.')).toBeInTheDocument()
  expect(campaignsApi.updateCampaign).not.toHaveBeenCalled()
})

test('после старта режим, шкала, число проверок и время отключены, и это объяснено', async () => {
  open(makeCampaign({ status: 'active', started_at: '2026-10-12T11:00:00', criteria }))

  expect(
    await screen.findByText(
      'Проверка запущена: режим, шкала и число проверок зафиксированы. Название и описание менять можно.',
    ),
  ).toBeInTheDocument()
  expect(screen.getByLabelText('Название')).toBeEnabled()
  expect(screen.getByLabelText('Описание')).toBeEnabled()
  expect(screen.getByRole('radio', { name: 'Экспертная проверка' })).toBeDisabled()
  expect(screen.getByRole('radio', { name: 'Взаимная проверка (peer-to-peer)' })).toBeDisabled()
  expect(screen.getByLabelText('от')).toBeDisabled()
  expect(screen.getByLabelText('до')).toBeDisabled()
  expect(screen.getByLabelText('Сколько экспертов проверяют каждую работу')).toBeDisabled()
  expect(screen.getByLabelText('Время на одну работу, минут')).toBeDisabled()
})

test('гонка: сервер отклонил правку параметров (409) — текст показан, экран цел', async () => {
  vi.mocked(campaignsApi.updateCampaign).mockRejectedValue(
    new ApiError(409, 'После старта кампании можно менять только название и описание'),
  )
  const { user } = open(makeCampaign())

  await user.clear(await screen.findByLabelText('до'))
  await user.type(screen.getByLabelText('до'), '10')
  await user.click(screen.getByRole('button', { name: 'Сохранить параметры' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'После старта кампании можно менять только название и описание',
  )
  expect(screen.getByLabelText('до')).toHaveValue(10)
})

test('редактор критериев: добавить, переставить, убрать и сохранить в нужном порядке', async () => {
  const campaign = makeCampaign({ criteria })
  vi.mocked(campaignsApi.replaceCriteria).mockResolvedValue(campaign)
  const { user } = open(campaign)

  const editor = within(await screen.findByRole('region', { name: 'Критерии оценки' }))
  expect(editor.getAllByLabelText('Критерий').map((el) => (el as HTMLInputElement).value)).toEqual([
    'Структура',
    'Выводы',
  ])
  expect(editor.getAllByLabelText('Пояснение для проверяющего')[1]).toHaveValue(
    'Следуют ли из данных',
  )

  await user.click(editor.getByRole('button', { name: 'Добавить критерий' }))
  const added = editor.getAllByLabelText('Критерий')[2]!
  expect(added).toHaveFocus()
  await user.type(added, ' Оформление ')
  expect(
    editor.getByText(
      'Есть несохранённые изменения критериев — сохраните их до запуска проверки.',
    ),
  ).toBeInTheDocument()
  await user.click(editor.getByRole('button', { name: 'Выше, критерий 3' }))
  // фокус остаётся на перемещённой строке
  expect(editor.getByRole('button', { name: 'Выше, критерий 2' })).toHaveFocus()
  await user.click(editor.getByRole('button', { name: 'Убрать, критерий 1' }))
  // фокус переходит в следующий критерий
  expect(editor.getAllByLabelText('Критерий')[0]).toHaveFocus()
  expect(editor.getAllByLabelText('Критерий')[0]).toHaveValue(' Оформление ')
  await user.click(editor.getByRole('button', { name: 'Ниже, критерий 1' }))
  // строка стала последней: «Ниже» недоступна, фокус на её «Выше»
  expect(editor.getByRole('button', { name: 'Выше, критерий 2' })).toHaveFocus()
  await user.click(editor.getByRole('button', { name: 'Добавить критерий' }))
  await user.click(editor.getByRole('button', { name: 'Сохранить критерии' }))

  expect(await editor.findByText('Критерии сохранены')).toBeInTheDocument()
  expect(editor.queryByText(/Есть несохранённые изменения критериев/)).not.toBeInTheDocument()
  expect(campaignsApi.replaceCriteria).toHaveBeenCalledWith('c1', [
    { title: 'Выводы', description: 'Следуют ли из данных' },
    { title: 'Оформление', description: null },
  ])
})

test('после «Убрать» у последней строки фокус уходит на «Добавить критерий»', async () => {
  const { user } = open(makeCampaign({ criteria }))

  const editor = within(await screen.findByRole('region', { name: 'Критерии оценки' }))
  expect(editor.queryByText(/Есть несохранённые изменения критериев/)).not.toBeInTheDocument()
  await user.click(editor.getByRole('button', { name: 'Убрать, критерий 2' }))

  expect(editor.getAllByLabelText('Критерий')).toHaveLength(1)
  expect(editor.getByRole('button', { name: 'Добавить критерий' })).toHaveFocus()
})

test('«Выше» у второй строки: она стала первой, фокус на её «Ниже»', async () => {
  const { user } = open(makeCampaign({ criteria }))

  const editor = within(await screen.findByRole('region', { name: 'Критерии оценки' }))
  await user.click(editor.getByRole('button', { name: 'Выше, критерий 2' }))

  expect(editor.getAllByLabelText('Критерий')[0]).toHaveValue('Выводы')
  expect(editor.getByRole('button', { name: 'Ниже, критерий 1' })).toHaveFocus()
})

test('у крайних строк нельзя двигать за край', async () => {
  open(makeCampaign({ criteria }))

  const editor = within(await screen.findByRole('region', { name: 'Критерии оценки' }))
  expect(editor.getByRole('button', { name: 'Выше, критерий 1' })).toBeDisabled()
  expect(editor.getByRole('button', { name: 'Ниже, критерий 2' })).toBeDisabled()
  expect(editor.getByRole('button', { name: 'Ниже, критерий 1' })).toBeEnabled()
})

test('все критерии убраны — сохраняется пустой список', async () => {
  const campaign = makeCampaign({ criteria })
  vi.mocked(campaignsApi.replaceCriteria).mockResolvedValue({ ...campaign, criteria: [] })
  const { user } = open(campaign)

  const editor = within(await screen.findByRole('region', { name: 'Критерии оценки' }))
  await user.click(editor.getByRole('button', { name: 'Убрать, критерий 2' }))
  await user.click(editor.getByRole('button', { name: 'Убрать, критерий 1' }))
  await user.click(editor.getByRole('button', { name: 'Сохранить критерии' }))

  await waitFor(() => expect(campaignsApi.replaceCriteria).toHaveBeenCalledWith('c1', []))
})

test('отказ сервера при сохранении критериев (409) показан, строки на месте', async () => {
  vi.mocked(campaignsApi.replaceCriteria).mockRejectedValue(
    new ApiError(409, 'Критерии нельзя менять после старта кампании'),
  )
  const { user } = open(makeCampaign({ criteria }))

  const editor = within(await screen.findByRole('region', { name: 'Критерии оценки' }))
  await user.click(editor.getByRole('button', { name: 'Сохранить критерии' }))

  expect(await editor.findByRole('alert')).toHaveTextContent(
    'Критерии нельзя менять после старта кампании',
  )
  expect(editor.getAllByLabelText('Критерий')).toHaveLength(2)
})

test('после старта редактора нет, критерии показаны списком', async () => {
  open(makeCampaign({ status: 'active', started_at: '2026-10-12T11:00:00', criteria }))

  const section = within(await screen.findByRole('region', { name: 'Критерии оценки' }))
  expect(section.getByText('Критерии зафиксированы на момент запуска')).toBeInTheDocument()
  const items = section.getAllByRole('listitem')
  expect(items).toHaveLength(2)
  expect(items[0]).toHaveTextContent('Структура')
  expect(items[1]).toHaveTextContent('Выводы')
  expect(items[1]).toHaveTextContent('Следуют ли из данных')
  expect(section.queryByLabelText('Критерий')).not.toBeInTheDocument()
  expect(section.queryByRole('button')).not.toBeInTheDocument()
})
