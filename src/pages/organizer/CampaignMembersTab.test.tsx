import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'

import * as campaignsApi from '../../api/campaigns'
import { ApiError } from '../../api/client'
import type { Campaign, Member } from '../../api/types'
import { makeCampaign, makeMember } from '../../test/fixtures'
import { organizer, renderAt } from '../../test/render'

vi.mock('../../api/campaigns')

const joined = makeMember({
  id: 'm2',
  display_name: 'Анна Смирнова',
  role: 'student',
  invite_token: 'tok-anna',
  joined_at: '2026-10-12T12:30:00',
})

function open(campaign: Campaign, members: Member[] = []) {
  vi.mocked(campaignsApi.fetchCampaign).mockResolvedValue(campaign)
  vi.mocked(campaignsApi.fetchMembers).mockResolvedValue(members)
  return renderAt('/organizer/campaigns/c1/members', { as: organizer })
}

const EMPTY = 'Участников пока нет. Создайте приглашение и отправьте ссылку проверяющему.'

beforeEach(() => {
  vi.mocked(campaignsApi.fetchCampaigns).mockResolvedValue([])
})

test('создание приглашения: строка со ссылкой вида /invite/<token>', async () => {
  const member = makeMember()
  vi.mocked(campaignsApi.addMember).mockResolvedValue(member)
  const { user } = open(makeCampaign())
  expect(await screen.findByText(EMPTY)).toBeInTheDocument()
  vi.mocked(campaignsApi.fetchMembers).mockResolvedValue([member])

  await user.type(screen.getByLabelText('Имя'), ' Иван Петрович ')
  await user.click(screen.getByRole('button', { name: 'Создать приглашение' }))

  const link = await screen.findByLabelText('Ссылка-приглашение: Иван Петрович')
  expect(link).toHaveValue('http://localhost:3000/invite/tok-ivan')
  expect(link).toHaveAttribute('readonly')
  expect(campaignsApi.addMember).toHaveBeenCalledTimes(1)
  expect(campaignsApi.addMember).toHaveBeenCalledWith('c1', 'Иван Петрович')
  const row = link.closest('tr')!
  expect(within(row).getByText('эксперт')).toBeInTheDocument()
  expect(within(row).getByText('приглашён')).toBeInTheDocument()
  expect(screen.getByLabelText('Имя')).toHaveValue('')
  expect(screen.getByLabelText('Имя')).toHaveFocus()
})

test('пустое имя не отправляется', async () => {
  const { user } = open(makeCampaign())

  await user.click(await screen.findByRole('button', { name: 'Создать приглашение' }))

  expect(screen.getByText('Введите имя проверяющего')).toBeInTheDocument()
  expect(screen.getByLabelText('Имя')).toHaveFocus()
  expect(campaignsApi.addMember).not.toHaveBeenCalled()
})

test('ошибка создания приглашения показана, имя не теряется', async () => {
  vi.mocked(campaignsApi.addMember).mockRejectedValue(
    new ApiError(409, 'Участник с таким именем уже есть'),
  )
  const { user } = open(makeCampaign())

  await user.type(await screen.findByLabelText('Имя'), 'Иван Петрович')
  await user.click(screen.getByRole('button', { name: 'Создать приглашение' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Участник с таким именем уже есть')
  expect(screen.getByLabelText('Имя')).toHaveValue('Иван Петрович')
})

test('«Скопировать ссылку» кладёт приглашение в буфер', async () => {
  const { user } = open(makeCampaign(), [makeMember()])

  await user.click(await screen.findByRole('button', { name: 'Скопировать ссылку' }))

  expect(await screen.findByRole('button', { name: 'Скопировано' })).toBeInTheDocument()
  expect(await navigator.clipboard.readText()).toBe('http://localhost:3000/invite/tok-ivan')
})

test('статус «вошёл» с датой, счётчик вошедших, «Удалить» только у не вошедших', async () => {
  open(makeCampaign(), [makeMember(), joined])

  expect(await screen.findByText('Вошли 1 из 2')).toBeInTheDocument()
  const annaRow = screen.getByText('Анна Смирнова').closest('tr')!
  expect(within(annaRow).getByText('студент')).toBeInTheDocument()
  expect(within(annaRow).getByText('вошёл 12.10.2026 12:30')).toBeInTheDocument()
  expect(within(annaRow).queryByRole('button', { name: /Удалить/ })).not.toBeInTheDocument()

  const ivanRow = screen.getByText('Иван Петрович').closest('tr')!
  expect(within(ivanRow).getByText('приглашён')).toBeInTheDocument()
  expect(
    within(ivanRow).getByRole('button', { name: 'Удалить: Иван Петрович' }),
  ).toBeInTheDocument()
})

test('удаление не вошедшего участника — после подтверждения', async () => {
  vi.mocked(campaignsApi.removeMember).mockResolvedValue(undefined)
  const { user } = open(makeCampaign(), [makeMember()])

  await user.click(await screen.findByRole('button', { name: 'Удалить: Иван Петрович' }))
  expect(campaignsApi.removeMember).not.toHaveBeenCalled()
  vi.mocked(campaignsApi.fetchMembers).mockResolvedValue([])
  await user.click(screen.getByRole('button', { name: 'Да, удалить' }))

  expect(await screen.findByText(EMPTY)).toBeInTheDocument()
  expect(campaignsApi.removeMember).toHaveBeenCalledWith('m1')
  expect(screen.getByLabelText('Имя')).toHaveFocus()
})

test('удаление при скрытой форме: фокус уходит на пояснение, а не теряется', async () => {
  vi.mocked(campaignsApi.removeMember).mockResolvedValue(undefined)
  const { user } = open(
    makeCampaign({ mode: 'p2p', status: 'active', started_at: '2026-10-12T11:00:00' }),
    [makeMember({ role: 'student' }), joined],
  )

  await user.click(await screen.findByRole('button', { name: 'Удалить: Иван Петрович' }))
  vi.mocked(campaignsApi.fetchMembers).mockResolvedValue([joined])
  await user.click(screen.getByRole('button', { name: 'Да, удалить' }))

  await waitFor(() => expect(screen.queryByText('Иван Петрович')).not.toBeInTheDocument())
  expect(
    screen.getByText('Проверка запущена: состав участников взаимной проверки зафиксирован.'),
  ).toHaveFocus()
})

test('отказ при удалении (409 — автор работы) показан над таблицей', async () => {
  vi.mocked(campaignsApi.removeMember).mockRejectedValue(
    new ApiError(409, 'Нельзя удалить автора работы — сначала удалите работу'),
  )
  const { user } = open(makeCampaign({ mode: 'p2p' }), [makeMember({ role: 'student' })])

  await user.click(await screen.findByRole('button', { name: 'Удалить: Иван Петрович' }))
  await user.click(screen.getByRole('button', { name: 'Да, удалить' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Нельзя удалить автора работы — сначала удалите работу',
  )
  expect(screen.getByText('Иван Петрович')).toBeInTheDocument()
})

test('черновик p2p: пояснение про авторов работ и форма', async () => {
  open(makeCampaign({ mode: 'p2p' }))

  expect(
    await screen.findByText(
      'Авторы работ добавляются автоматически на вкладке „Работы“. Здесь можно пригласить проверяющего без собственной работы.',
    ),
  ).toBeInTheDocument()
  expect(screen.getByLabelText('Имя')).toBeInTheDocument()
})

test('p2p после старта: формы нет, есть пояснение', async () => {
  open(makeCampaign({ mode: 'p2p', status: 'active', started_at: '2026-10-12T11:00:00' }), [
    joined,
  ])

  expect(await screen.findByText('Анна Смирнова')).toBeInTheDocument()
  expect(
    screen.getByText('Проверка запущена: состав участников взаимной проверки зафиксирован.'),
  ).toBeInTheDocument()
  expect(screen.queryByLabelText('Имя')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Создать приглашение' })).not.toBeInTheDocument()
})

test('в запущенной экспертной проверке приглашать можно', async () => {
  open(makeCampaign({ status: 'active', started_at: '2026-10-12T11:00:00' }))

  expect(await screen.findByLabelText('Имя')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Создать приглашение' })).toBeEnabled()
})

test('ошибка загрузки участников показана', async () => {
  vi.mocked(campaignsApi.fetchCampaign).mockResolvedValue(makeCampaign())
  vi.mocked(campaignsApi.fetchMembers).mockRejectedValue(
    new ApiError(0, 'Не удалось связаться с сервером'),
  )

  renderAt('/organizer/campaigns/c1/members', { as: organizer })

  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveTextContent('Не удалось связаться с сервером'),
  )
})
