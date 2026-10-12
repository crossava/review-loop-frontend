import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import * as authApi from '../../api/auth'
import { ApiError } from '../../api/client'
import * as queueApi from '../../api/queue'
import type { Campaign, Feedback } from '../../api/types'
import { makeAssignment, makeCampaign, makeQueueState } from '../../test/fixtures'
import {
  installMedia,
  installObjectUrls,
  removeMedia,
  removeObjectUrls,
} from '../../test/media'
import { expert, renderAt } from '../../test/render'
import { FeedbackForm } from './FeedbackForm'

vi.mock('../../api/auth')
vi.mock('../../api/campaigns')
vi.mock('../../api/queue')

const DRAFT_KEY = 'reviewloop.draft.a1'
const campaign = makeQueueState().campaign
const feedback: Feedback = {
  id: 'f1',
  assignment_id: 'a1',
  kind: 'text',
  text: 'Хорошая работа',
  transcript: null,
  has_audio: false,
  scores: [],
  created_at: '2026-10-12T12:30:00Z',
}

function renderForm(options: { campaign?: Campaign; disabled?: boolean } = {}) {
  const onSubmitted = vi.fn()
  const onRefreshQueue = vi.fn()
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  const view = render(
    <QueryClientProvider client={client}>
      <FeedbackForm
        assignmentId="a1"
        campaign={options.campaign ?? campaign}
        disabled={options.disabled}
        onSubmitted={onSubmitted}
        onRefreshQueue={onRefreshQueue}
      />
    </QueryClientProvider>,
  )
  return { ...view, onSubmitted, onRefreshQueue, user: userEvent.setup() }
}

const scale = (name: string) => within(screen.getByRole('group', { name }))

/** Рабочее место со взятой работой — для сценариев, где важен весь экран. */
function openDesk(lockExpiresAt?: string) {
  const assignment = makeAssignment(lockExpiresAt ? { lock_expires_at: lockExpiresAt } : {})
  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(
    makeQueueState({ current: assignment, available_count: 4 }),
  )
  return renderAt('/review/c1', { as: expert })
}

beforeEach(() => {
  vi.mocked(authApi.fetchMyCampaigns).mockResolvedValue([])
})

afterEach(() => {
  vi.useRealTimers()
  removeMedia()
  removeObjectUrls()
})

test('у каждого критерия шкала от минимума до максимума, изначально пустая', () => {
  renderForm()

  for (const name of ['Структура', 'Выводы']) {
    const radios = scale(name).getAllByRole('radio')
    expect(radios.map((radio) => radio.getAttribute('value'))).toEqual(['1', '2', '3', '4', '5'])
    for (const radio of radios) expect(radio).not.toBeChecked()
  }
  expect(scale('Структура').getByRole('radio', { name: '3' })).toBeInTheDocument()
  expect(screen.getByRole('group', { name: 'Структура' })).toHaveAccessibleDescription(
    'Логика изложения и оформление',
  )
  expect(screen.getByLabelText('Комментарий')).toHaveValue('')
  expect(screen.getByText('Что получилось, что стоит доработать')).toBeInTheDocument()
})

test('критерии идут по порядку position', () => {
  renderForm({
    campaign: makeCampaign({
      status: 'active',
      criteria: [
        { id: 'k2', title: 'Выводы', description: null, position: 1 },
        { id: 'k1', title: 'Структура', description: null, position: 0 },
      ],
    }),
  })

  const legends = [...document.querySelectorAll('legend')].map((legend) => legend.textContent)
  expect(legends).toEqual(['Структура', 'Выводы', 'Голосовой комментарий'])
})

test('шкала длиннее 11 значений — числовое поле вместо радиокнопок', () => {
  renderForm({ campaign: { ...campaign, scale_min: 0, scale_max: 100 } })

  const field = scale('Структура').getByRole('spinbutton', { name: 'Оценка от 0 до 100' })
  expect(field).toHaveAttribute('min', '0')
  expect(field).toHaveAttribute('max', '100')
  expect(field).toHaveAttribute('step', '1')
  expect(field).toHaveValue(null)
  expect(screen.queryByRole('radio')).not.toBeInTheDocument()
})

test('шкала из 11 значений остаётся радиокнопками', () => {
  renderForm({ campaign: { ...campaign, scale_min: 0, scale_max: 10 } })

  expect(scale('Выводы').getAllByRole('radio')).toHaveLength(11)
  expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument()
})

test('отправка передаёт оценки по id критериев и текст', async () => {
  vi.mocked(queueApi.submitFeedback).mockResolvedValue(feedback)
  const { user, onSubmitted } = renderForm()

  await user.click(scale('Структура').getByRole('radio', { name: '4' }))
  await user.click(scale('Выводы').getByRole('radio', { name: '5' }))
  await user.type(screen.getByLabelText('Комментарий'), 'Хорошая работа')
  await user.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  await waitFor(() => expect(onSubmitted).toHaveBeenCalledTimes(1))
  expect(queueApi.submitFeedback).toHaveBeenCalledTimes(1)
  expect(queueApi.submitFeedback).toHaveBeenCalledWith('a1', {
    scores: { k1: 4, k2: 5 },
    text: 'Хорошая работа',
    audio: null,
  })
  expect(localStorage.getItem(DRAFT_KEY)).toBeNull()
})

test('числовая шкала: значение уходит числом, вне диапазона — не принимается', async () => {
  vi.mocked(queueApi.submitFeedback).mockResolvedValue(feedback)
  const { user } = renderForm({
    campaign: {
      ...campaign,
      scale_min: 0,
      scale_max: 100,
      criteria: [{ id: 'k1', title: 'Структура', description: null, position: 0 }],
    },
  })
  const field = screen.getByRole('spinbutton', { name: 'Оценка от 0 до 100' })
  await user.type(screen.getByLabelText('Комментарий'), 'Текст')

  await user.type(field, '150')
  await user.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  expect(screen.getByText('Целое число от 0 до 100')).toBeInTheDocument()
  expect(await screen.findByRole('alert')).toHaveTextContent('Поставьте оценку по каждому критерию')
  expect(field).toHaveFocus()
  expect(queueApi.submitFeedback).not.toHaveBeenCalled()

  await user.clear(field)
  await user.type(field, '85')
  await user.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  await waitFor(() =>
    expect(queueApi.submitFeedback).toHaveBeenCalledWith('a1', {
      scores: { k1: 85 },
      text: 'Текст',
      audio: null,
    }),
  )
})

test('не все критерии оценены: сообщение, фокус на первом неоценённом, запрос не уходит', async () => {
  const { user } = renderForm()

  await user.click(scale('Структура').getByRole('radio', { name: '4' }))
  await user.type(screen.getByLabelText('Комментарий'), 'Хорошая работа')
  await user.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Поставьте оценку по каждому критерию')
  expect(scale('Выводы').getByRole('radio', { name: '1' })).toHaveFocus()
  expect(scale('Выводы').getByText('Оценка не поставлена')).toBeInTheDocument()
  expect(scale('Структура').queryByText('Оценка не поставлена')).not.toBeInTheDocument()
  expect(queueApi.submitFeedback).not.toHaveBeenCalled()

  await user.click(scale('Выводы').getByRole('radio', { name: '2' }))

  expect(screen.queryByText('Оценка не поставлена')).not.toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('нет комментария: сообщение и фокус в поле, запрос не уходит', async () => {
  const { user } = renderForm()

  await user.click(scale('Структура').getByRole('radio', { name: '4' }))
  await user.click(scale('Выводы').getByRole('radio', { name: '5' }))
  await user.type(screen.getByLabelText('Комментарий'), '   ')
  await user.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  const comment = screen.getByLabelText('Комментарий')
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Добавьте комментарий — текстом или голосом',
  )
  expect(comment).toHaveFocus()
  expect(comment).toHaveAttribute('aria-invalid', 'true')
  expect(queueApi.submitFeedback).not.toHaveBeenCalled()
})

test('черновик пишется при вводе и восстанавливается при повторном открытии', async () => {
  const { user, unmount } = renderForm()

  await user.click(scale('Структура').getByRole('radio', { name: '2' }))
  await user.type(screen.getByLabelText('Комментарий'), 'Слабые выводы')

  expect(JSON.parse(localStorage.getItem(DRAFT_KEY)!)).toEqual({
    scores: { k1: 2 },
    text: 'Слабые выводы',
  })

  unmount()
  renderForm()

  expect(scale('Структура').getByRole('radio', { name: '2' })).toBeChecked()
  for (const radio of scale('Выводы').getAllByRole('radio')) expect(radio).not.toBeChecked()
  expect(screen.getByLabelText('Комментарий')).toHaveValue('Слабые выводы')
})

test('оценки из черновика вне шкалы или по чужим критериям не подставляются', () => {
  localStorage.setItem(DRAFT_KEY, JSON.stringify({ scores: { k1: 9, zzz: 3 }, text: 'Текст' }))

  renderForm()

  for (const radio of screen.getAllByRole('radio')) expect(radio).not.toBeChecked()
  expect(screen.getByLabelText('Комментарий')).toHaveValue('Текст')
})

test('пока отзыв отправляется, кнопка отключена — второй запрос не уходит', async () => {
  let resolve!: (value: Feedback) => void
  vi.mocked(queueApi.submitFeedback).mockReturnValue(
    new Promise<Feedback>((done) => {
      resolve = done
    }),
  )
  const { user, onSubmitted } = renderForm()
  await user.click(scale('Структура').getByRole('radio', { name: '4' }))
  await user.click(scale('Выводы').getByRole('radio', { name: '5' }))
  await user.type(screen.getByLabelText('Комментарий'), 'Хорошая работа')

  await user.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  const busy = await screen.findByRole('button', { name: 'Отправляем…' })
  expect(busy).toBeDisabled()
  await user.click(busy)
  expect(queueApi.submitFeedback).toHaveBeenCalledTimes(1)

  resolve(feedback)
  await waitFor(() => expect(onSubmitted).toHaveBeenCalledTimes(1))
})

test('ошибка сервера показана, введённое и черновик на месте, «Обновить очередь» нет', async () => {
  vi.mocked(queueApi.submitFeedback).mockRejectedValue(
    new ApiError(0, 'Не удалось связаться с сервером'),
  )
  const { user, onSubmitted } = renderForm()
  await user.click(scale('Структура').getByRole('radio', { name: '4' }))
  await user.click(scale('Выводы').getByRole('radio', { name: '5' }))
  await user.type(screen.getByLabelText('Комментарий'), 'Хорошая работа')

  await user.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось связаться с сервером')
  expect(screen.queryByRole('button', { name: 'Обновить очередь' })).not.toBeInTheDocument()
  expect(screen.getByLabelText('Комментарий')).toHaveValue('Хорошая работа')
  expect(screen.getByRole('button', { name: 'Отправить отзыв' })).toBeEnabled()
  expect(localStorage.getItem(DRAFT_KEY)).not.toBeNull()
  expect(onSubmitted).not.toHaveBeenCalled()
})

test('ошибка 409: текст сервера и кнопка «Обновить очередь»', async () => {
  vi.mocked(queueApi.submitFeedback).mockRejectedValue(
    new ApiError(409, 'Срок проверки истёк, возьмите работу заново'),
  )
  const { user, onRefreshQueue } = renderForm()
  await user.click(scale('Структура').getByRole('radio', { name: '4' }))
  await user.click(scale('Выводы').getByRole('radio', { name: '5' }))
  await user.type(screen.getByLabelText('Комментарий'), 'Хорошая работа')

  await user.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Срок проверки истёк, возьмите работу заново',
  )
  expect(localStorage.getItem(DRAFT_KEY)).not.toBeNull()

  await user.click(screen.getByRole('button', { name: 'Обновить очередь' }))

  expect(onRefreshQueue).toHaveBeenCalledTimes(1)
})

test('с аудиофайлом текст необязателен: отзыв уходит с записью', async () => {
  installObjectUrls()
  vi.mocked(queueApi.submitFeedback).mockResolvedValue({ ...feedback, kind: 'voice' })
  const { user, onSubmitted } = renderForm()
  const file = new File(['звук'], 'memo.mp3', { type: 'audio/mpeg' })
  await user.click(scale('Структура').getByRole('radio', { name: '4' }))
  await user.click(scale('Выводы').getByRole('radio', { name: '5' }))

  await user.upload(screen.getByLabelText(/аудиофайл/i), file)
  await user.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  await waitFor(() => expect(onSubmitted).toHaveBeenCalledTimes(1))
  expect(screen.queryByText('Добавьте комментарий — текстом или голосом')).not.toBeInTheDocument()
  expect(queueApi.submitFeedback).toHaveBeenCalledWith('a1', {
    scores: { k1: 4, k2: 5 },
    text: '',
    audio: file,
    audioName: 'memo.mp3',
  })
})

test('отправка во время записи останавливает её и прикладывает к отзыву', async () => {
  installObjectUrls()
  const media = installMedia()
  vi.mocked(queueApi.submitFeedback).mockResolvedValue({ ...feedback, kind: 'voice' })
  const { user, onSubmitted } = renderForm()
  await user.click(scale('Структура').getByRole('radio', { name: '4' }))
  await user.click(scale('Выводы').getByRole('radio', { name: '5' }))
  await user.click(screen.getByRole('button', { name: 'Записать голосом' }))
  await screen.findByRole('button', { name: 'Остановить и прикрепить' })
  media.recorder().emit('голос')

  await user.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  await waitFor(() => expect(onSubmitted).toHaveBeenCalledTimes(1))
  expect(media.recorder().state).toBe('inactive')
  expect(media.tracks[0]!.stop).toHaveBeenCalled()
  expect(queueApi.submitFeedback).toHaveBeenCalledTimes(1)
  const [assignmentId, sent] = vi.mocked(queueApi.submitFeedback).mock.calls[0]!
  expect(assignmentId).toBe('a1')
  expect(sent.scores).toEqual({ k1: 4, k2: 5 })
  expect(sent.text).toBe('')
  expect(sent.audioName).toBe('voice.webm')
  expect(await sent.audio!.text()).toBe('голос')
})

test('идёт запись, но оценок не хватает: запись продолжается, запрос не уходит', async () => {
  const media = installMedia()
  const { user } = renderForm()
  await user.click(screen.getByRole('button', { name: 'Записать голосом' }))
  await screen.findByRole('button', { name: 'Остановить и прикрепить' })

  await user.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  expect(await screen.findByText('Поставьте оценку по каждому критерию')).toBeInTheDocument()
  expect(media.recorder().state).toBe('recording')
  expect(queueApi.submitFeedback).not.toHaveBeenCalled()
})

test('ошибка сервера не теряет прикреплённую запись', async () => {
  installObjectUrls()
  vi.mocked(queueApi.submitFeedback).mockRejectedValue(
    new ApiError(0, 'Не удалось связаться с сервером'),
  )
  const { user } = renderForm()
  await user.click(scale('Структура').getByRole('radio', { name: '4' }))
  await user.click(scale('Выводы').getByRole('radio', { name: '5' }))
  await user.upload(
    screen.getByLabelText(/аудиофайл/i),
    new File(['звук'], 'memo.mp3', { type: 'audio/mpeg' }),
  )

  await user.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось связаться с сервером')
  expect(document.querySelector('audio')).not.toBeNull()
  expect(screen.getByRole('button', { name: 'Удалить запись' })).toBeInTheDocument()
})

test('аудиофайл без типа уходит с типом по расширению', async () => {
  installObjectUrls()
  vi.mocked(queueApi.submitFeedback).mockResolvedValue({ ...feedback, kind: 'voice' })
  const { onSubmitted } = renderForm()
  const user = userEvent.setup({ applyAccept: false })
  await user.click(scale('Структура').getByRole('radio', { name: '4' }))
  await user.click(scale('Выводы').getByRole('radio', { name: '5' }))

  await user.upload(
    screen.getByLabelText(/аудиофайл/i),
    new File(['звук'], 'voice.m4a', { type: '' }),
  )
  await user.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  await waitFor(() => expect(onSubmitted).toHaveBeenCalledTimes(1))
  const [, sent] = vi.mocked(queueApi.submitFeedback).mock.calls[0]!
  expect(sent.audio!.type).toBe('audio/mp4')
  expect(sent.audioName).toBe('voice.m4a')
  expect(await sent.audio!.text()).toBe('звук')
})

test('ничего не заполнено: одно сообщение — про оценки, про комментарий позже', async () => {
  const { user } = renderForm()

  await user.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  const alerts = await screen.findAllByRole('alert')
  expect(alerts).toHaveLength(1)
  expect(alerts[0]).toHaveTextContent('Поставьте оценку по каждому критерию')
  expect(screen.queryByText('Добавьте комментарий — текстом или голосом')).not.toBeInTheDocument()
  expect(screen.getByLabelText('Комментарий')).not.toHaveAttribute('aria-invalid')

  await user.click(scale('Структура').getByRole('radio', { name: '4' }))
  await user.click(scale('Выводы').getByRole('radio', { name: '5' }))
  await user.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Добавьте комментарий — текстом или голосом',
  )
})

test('оценка обязательна: группа помечена, а без оценки после отправки — ещё и ошибочной', async () => {
  const { user } = renderForm()
  const structure = screen.getByRole('group', { name: 'Структура' })
  const conclusions = screen.getByRole('group', { name: 'Выводы' })
  expect(structure).toHaveAttribute('aria-required', 'true')
  expect(conclusions).not.toHaveAttribute('aria-invalid')

  await user.click(scale('Структура').getByRole('radio', { name: '4' }))
  await user.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  expect(conclusions).toHaveAttribute('aria-invalid', 'true')
  expect(structure).not.toHaveAttribute('aria-invalid')
})

test('пока запись дописывается при отправке, форма заперта, а введённое уходит целиком', async () => {
  installObjectUrls()
  const media = installMedia()
  vi.mocked(queueApi.submitFeedback).mockResolvedValue({ ...feedback, kind: 'voice' })
  const { user, onSubmitted } = renderForm()
  await user.click(scale('Структура').getByRole('radio', { name: '4' }))
  await user.click(scale('Выводы').getByRole('radio', { name: '5' }))
  await user.type(screen.getByLabelText('Комментарий'), 'Текст')
  await user.click(screen.getByRole('button', { name: 'Записать голосом' }))
  await screen.findByRole('button', { name: 'Остановить и прикрепить' })
  // Браузер завершает запись не мгновенно: событие stop придёт позже.
  const recorder = media.recorder()
  recorder.stop = () => {
    recorder.state = 'inactive'
  }

  await user.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  await waitFor(() => expect(screen.getByLabelText('Комментарий')).toHaveAttribute('readonly'))
  for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Отправляем…' })).toBeDisabled()
  expect(queueApi.submitFeedback).not.toHaveBeenCalled()

  await act(async () => {
    recorder.emit('голос')
    recorder.onstop?.()
  })

  await waitFor(() => expect(onSubmitted).toHaveBeenCalledTimes(1))
  const [, sent] = vi.mocked(queueApi.submitFeedback).mock.calls[0]!
  expect(sent.scores).toEqual({ k1: 4, k2: 5 })
  expect(sent.text).toBe('Текст')
  expect(await sent.audio!.text()).toBe('голос')
})

test('отключённая форма: ни оценки, ни текст, ни отправка недоступны', () => {
  localStorage.setItem(DRAFT_KEY, JSON.stringify({ scores: { k1: 4 }, text: 'Начал писать' }))

  renderForm({ disabled: true })

  for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled()
  expect(scale('Структура').getByRole('radio', { name: '4' })).toBeChecked()
  expect(screen.getByLabelText('Комментарий')).toBeDisabled()
  expect(screen.getByLabelText('Комментарий')).toHaveValue('Начал писать')
  expect(screen.getByRole('button', { name: 'Отправить отзыв' })).toBeDisabled()
})

test('на рабочем месте: после отправки — «Отзыв отправлен», черновика нет, фокус на следующей работе', async () => {
  vi.mocked(queueApi.submitFeedback).mockResolvedValue(feedback)
  const { user } = openDesk()
  await screen.findByRole('group', { name: 'Структура' })
  await user.click(scale('Структура').getByRole('radio', { name: '4' }))
  await user.click(scale('Выводы').getByRole('radio', { name: '5' }))
  await user.type(screen.getByLabelText('Комментарий'), 'Хорошая работа')
  expect(localStorage.getItem(DRAFT_KEY)).not.toBeNull()
  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(
    makeQueueState({ done_count: 1, available_count: 4 }),
  )

  await user.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  expect(await screen.findByText('Отзыв отправлен.')).toHaveClass('note--ok')
  expect(queueApi.submitFeedback).toHaveBeenCalledWith('a1', {
    scores: { k1: 4, k2: 5 },
    text: 'Хорошая работа',
    audio: null,
  })
  expect(localStorage.getItem(DRAFT_KEY)).toBeNull()
  expect(screen.queryByRole('heading', { name: 'Отчёт по практике' })).not.toBeInTheDocument()
  const next = screen.getByRole('button', { name: 'Взять следующую работу' })
  await waitFor(() => expect(next).toHaveFocus())
})

test('на рабочем месте: последняя работа проверена — «Отзыв отправлен» и пустая очередь в фокусе', async () => {
  vi.mocked(queueApi.submitFeedback).mockResolvedValue(feedback)
  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(
    makeQueueState({ current: makeAssignment(), available_count: 0 }),
  )
  const { user } = renderAt('/review/c1', { as: expert })
  await screen.findByRole('group', { name: 'Структура' })
  await user.click(scale('Структура').getByRole('radio', { name: '4' }))
  await user.click(scale('Выводы').getByRole('radio', { name: '5' }))
  await user.type(screen.getByLabelText('Комментарий'), 'Хорошая работа')
  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(
    makeQueueState({ done_count: 1, available_count: 0 }),
  )

  await user.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  const heading = await screen.findByRole('heading', { name: 'Очередь пуста' })
  expect(screen.getByText('Отзыв отправлен.')).toBeInTheDocument()
  await waitFor(() => expect(heading).toHaveFocus())
})

test('на рабочем месте: возврат работы стирает её черновик', async () => {
  vi.mocked(queueApi.releaseAssignment).mockResolvedValue(undefined)
  const { user } = openDesk()
  await user.type(await screen.findByLabelText('Комментарий'), 'Начал писать')
  expect(localStorage.getItem(DRAFT_KEY)).not.toBeNull()
  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(makeQueueState({ available_count: 5 }))

  await user.click(screen.getByRole('button', { name: 'Вернуть в очередь' }))
  await user.click(screen.getByRole('button', { name: 'Да, вернуть' }))

  await screen.findByRole('button', { name: 'Взять следующую работу' })
  expect(localStorage.getItem(DRAFT_KEY)).toBeNull()
  expect(screen.queryByText('Отзыв отправлен.')).not.toBeInTheDocument()
})

test('на рабочем месте: 409 при отправке — «Обновить очередь» перечитывает очередь', async () => {
  vi.mocked(queueApi.submitFeedback).mockRejectedValue(new ApiError(409, 'Проверка уже завершена'))
  const { user } = openDesk()
  await screen.findByRole('group', { name: 'Структура' })
  await user.click(scale('Структура').getByRole('radio', { name: '4' }))
  await user.click(scale('Выводы').getByRole('radio', { name: '5' }))
  await user.type(screen.getByLabelText('Комментарий'), 'Хорошая работа')
  await user.click(screen.getByRole('button', { name: 'Отправить отзыв' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Проверка уже завершена')
  vi.mocked(queueApi.fetchQueueState).mockResolvedValue(
    makeQueueState({
      campaign: makeCampaign({ status: 'finished', finished_at: '2026-10-20T17:30:00' }),
      done_count: 2,
    }),
  )

  await user.click(screen.getByRole('button', { name: 'Обновить очередь' }))

  expect(
    await screen.findByText('Проверка завершена. Спасибо — ваших отзывов: 2.'),
  ).toBeInTheDocument()
  expect(localStorage.getItem(DRAFT_KEY)).not.toBeNull()
})

test('на рабочем месте: срок истёк — форма отключена, черновик цел, отправить нельзя', async () => {
  // Человек успел поставить оценку и начать текст — это уже лежит в черновике.
  localStorage.setItem(DRAFT_KEY, JSON.stringify({ scores: { k1: 4 }, text: 'Не успел' }))
  vi.useFakeTimers({ shouldAdvanceTime: true })
  openDesk(new Date(Date.now() + 20_000).toISOString())
  const comment = await screen.findByLabelText('Комментарий')
  expect(comment).toBeEnabled()
  act(() => comment.focus())

  act(() => {
    vi.advanceTimersByTime(21_000)
  })

  expect(
    await screen.findByText(
      'Время на эту работу вышло, она вернулась в очередь. Если работа снова достанется вам, оценки и текст подставятся из черновика.',
    ),
  ).toBeInTheDocument()
  expect(comment).toBeDisabled()
  expect(comment).toHaveValue('Не успел')
  for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Отправить отзыв' })).toBeDisabled()
  expect(JSON.parse(localStorage.getItem(DRAFT_KEY)!)).toEqual({
    scores: { k1: 4 },
    text: 'Не успел',
  })
  expect(queueApi.submitFeedback).not.toHaveBeenCalled()
  // Поле, в котором стоял фокус, отключилось — фокус переходит к следующему шагу.
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Взять работу заново' })).toHaveFocus(),
  )
})
