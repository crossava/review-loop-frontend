import { screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'

import * as campaignsApi from '../../api/campaigns'
import { ApiError } from '../../api/client'
import { makeCampaign } from '../../test/fixtures'
import { organizer, renderAt } from '../../test/render'

vi.mock('../../api/campaigns')

type User = ReturnType<typeof renderAt>['user']

beforeEach(() => {
  vi.mocked(campaignsApi.fetchCampaigns).mockResolvedValue([])
  vi.mocked(campaignsApi.fetchCampaign).mockResolvedValue(makeCampaign({ id: 'c9' }))
})

async function retype(user: User, label: string, value: string) {
  const input = screen.getByLabelText(label)
  await user.clear(input)
  await user.type(input, value)
}

test('отправляет ровно введённые значения и открывает страницу кампании', async () => {
  vi.mocked(campaignsApi.createCampaign).mockResolvedValue(makeCampaign({ id: 'c9' }))
  const { user, router } = renderAt('/organizer/new', { as: organizer })

  expect(screen.getByRole('heading', { name: 'Новая кампания' })).toBeInTheDocument()
  await user.type(screen.getByLabelText('Название'), '  Эссе, группа Б ')
  await user.type(screen.getByLabelText('Описание'), 'Проверяем до пятницы')
  await user.click(screen.getByRole('radio', { name: 'Взаимная проверка (peer-to-peer)' }))
  await retype(user, 'от', '0')
  await retype(user, 'до', '10')
  await retype(user, 'Сколько чужих работ получает каждый студент', '2')
  await retype(user, 'Время на одну работу, минут', '45')
  await user.click(screen.getByRole('button', { name: 'Создать кампанию' }))

  await waitFor(() => expect(router.state.location.pathname).toBe('/organizer/campaigns/c9'))
  expect(campaignsApi.createCampaign).toHaveBeenCalledTimes(1)
  expect(campaignsApi.createCampaign).toHaveBeenCalledWith({
    title: 'Эссе, группа Б',
    description: 'Проверяем до пятницы',
    mode: 'p2p',
    scale_min: 0,
    scale_max: 10,
    n_reviews_per_work: 2,
    lock_timeout_minutes: 45,
  })
})

test('по умолчанию — экспертная проверка, шкала 1–5, одна проверка, 30 минут', async () => {
  vi.mocked(campaignsApi.createCampaign).mockResolvedValue(makeCampaign({ id: 'c9' }))
  const { user } = renderAt('/organizer/new', { as: organizer })

  await user.type(screen.getByLabelText('Название'), 'Курсовые')
  await user.click(screen.getByRole('button', { name: 'Создать кампанию' }))

  await waitFor(() =>
    expect(campaignsApi.createCampaign).toHaveBeenCalledWith({
      title: 'Курсовые',
      description: null,
      mode: 'expert',
      scale_min: 1,
      scale_max: 5,
      n_reviews_per_work: 1,
      lock_timeout_minutes: 30,
    }),
  )
})

test('шкала «от» не меньше «до» — ошибка у поля, запрос не уходит', async () => {
  const { user } = renderAt('/organizer/new', { as: organizer })

  await user.type(screen.getByLabelText('Название'), 'Курсовые')
  await retype(user, 'от', '5')
  await retype(user, 'до', '5')
  await user.click(screen.getByRole('button', { name: 'Создать кампанию' }))

  expect(screen.getByText('Нижняя граница шкалы должна быть меньше верхней')).toBeInTheDocument()
  expect(screen.getByLabelText('от')).toHaveAttribute('aria-invalid', 'true')
  expect(screen.getByLabelText('от')).toHaveFocus()
  expect(campaignsApi.createCampaign).not.toHaveBeenCalled()
})

test('пустое название и число проверок меньше 1 — ошибки у полей', async () => {
  const { user } = renderAt('/organizer/new', { as: organizer })

  await retype(user, 'Сколько экспертов проверяют каждую работу', '0')
  await user.click(screen.getByRole('button', { name: 'Создать кампанию' }))

  expect(screen.getByText('Введите название кампании')).toBeInTheDocument()
  expect(screen.getByLabelText('Название')).toHaveAttribute('aria-invalid', 'true')
  expect(screen.getByLabelText('Название')).toHaveFocus()
  expect(screen.getByLabelText('Сколько экспертов проверяют каждую работу')).toHaveAttribute(
    'aria-invalid',
    'true',
  )
  expect(campaignsApi.createCampaign).not.toHaveBeenCalled()
})

test('подпись числа проверок зависит от выбранного режима', async () => {
  const { user } = renderAt('/organizer/new', { as: organizer })

  expect(screen.getByRole('radio', { name: 'Экспертная проверка' })).toBeChecked()
  expect(screen.getByLabelText('Сколько экспертов проверяют каждую работу')).toHaveValue(1)
  expect(screen.getByText('Эксперты разбирают общую очередь работ')).toBeInTheDocument()
  expect(
    screen.getByText('Каждый студент получает чужие работы, свою — никогда'),
  ).toBeInTheDocument()

  await user.click(screen.getByRole('radio', { name: 'Взаимная проверка (peer-to-peer)' }))

  expect(screen.getByLabelText('Сколько чужих работ получает каждый студент')).toHaveValue(1)
  expect(
    screen.queryByLabelText('Сколько экспертов проверяют каждую работу'),
  ).not.toBeInTheDocument()
})

test('ошибка сервера показана, введённое не теряется', async () => {
  vi.mocked(campaignsApi.createCampaign).mockRejectedValue(
    new ApiError(422, 'title: слишком длинное название'),
  )
  const { user, router } = renderAt('/organizer/new', { as: organizer })

  await user.type(screen.getByLabelText('Название'), 'Курсовые')
  await user.click(screen.getByRole('button', { name: 'Создать кампанию' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('title: слишком длинное название')
  expect(screen.getByLabelText('Название')).toHaveValue('Курсовые')
  expect(screen.getByRole('button', { name: 'Создать кампанию' })).toBeEnabled()
  expect(router.state.location.pathname).toBe('/organizer/new')
})

test('«Отмена» возвращает к списку кампаний', async () => {
  const { user, router } = renderAt('/organizer/new', { as: organizer })

  await user.click(screen.getByRole('link', { name: 'Отмена' }))

  await waitFor(() => expect(router.state.location.pathname).toBe('/organizer'))
  expect(campaignsApi.createCampaign).not.toHaveBeenCalled()
})
