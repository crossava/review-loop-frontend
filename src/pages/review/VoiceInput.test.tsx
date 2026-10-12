import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import {
  installMedia,
  installObjectUrls,
  removeMedia,
  removeObjectUrls,
} from '../../test/media'
import { VoiceInput, type VoiceValue } from './VoiceInput'

let urls: ReturnType<typeof installObjectUrls>

function setup(options: { initial?: VoiceValue | null; disabled?: boolean } = {}) {
  const onChange = vi.fn()
  function Harness() {
    const [value, setValue] = useState<VoiceValue | null>(options.initial ?? null)
    return (
      <VoiceInput
        value={value}
        disabled={options.disabled}
        onChange={(next) => {
          onChange(next)
          setValue(next)
        }}
      />
    )
  }
  render(<Harness />)
  return { onChange }
}

const mp3 = () => new File(['звук'], 'memo.mp3', { type: 'audio/mpeg' })
const fileField = () => screen.getByLabelText<HTMLInputElement>(/аудиофайл/i)

beforeEach(() => {
  urls = installObjectUrls()
})

afterEach(() => {
  vi.useRealTimers()
  removeMedia()
  removeObjectUrls()
})

test('нет записи: можно записать голосом или загрузить аудиофайл', () => {
  installMedia()
  setup()

  expect(screen.getByRole('group', { name: 'Голосовой комментарий' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Записать голосом' })).toBeEnabled()
  const field = screen.getByLabelText('или загрузите аудиофайл')
  expect(field).toHaveAttribute('type', 'file')
  expect(field).toHaveAttribute('accept', 'audio/*')
  expect(screen.getByText('Запись не сохраняется при обновлении страницы')).toBeInTheDocument()
  expect(document.querySelector('audio')).toBeNull()
})

test('идёт запись: штамп с длительностью, «Остановить и прикрепить» в фокусе, «Отменить запись»', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const media = installMedia()
  setup()

  await user.click(screen.getByRole('button', { name: 'Записать голосом' }))

  expect(await screen.findByText('идёт запись 00:00')).toHaveClass('stamp', 'stamp--due')
  expect(media.getUserMedia).toHaveBeenCalledWith({ audio: true })
  expect(screen.getByRole('button', { name: 'Остановить и прикрепить' })).toHaveFocus()
  expect(screen.getByRole('button', { name: 'Отменить запись' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Записать голосом' })).not.toBeInTheDocument()
  expect(screen.queryByLabelText(/аудиофайл/i)).not.toBeInTheDocument()

  act(() => {
    vi.advanceTimersByTime(3000)
  })

  expect(screen.getByText('идёт запись 00:03')).toBeInTheDocument()
})

test('«Остановить и прикрепить» отдаёт запись и показывает предпрослушивание', async () => {
  const user = userEvent.setup()
  const media = installMedia()
  const { onChange } = setup()
  await user.click(screen.getByRole('button', { name: 'Записать голосом' }))
  await screen.findByRole('button', { name: 'Остановить и прикрепить' })
  media.recorder().emit('голос')

  await user.click(screen.getByRole('button', { name: 'Остановить и прикрепить' }))

  await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1))
  const value = onChange.mock.calls[0]![0] as VoiceValue
  expect(value.name).toBe('voice.webm')
  expect(await value.blob.text()).toBe('голос')
  expect(media.tracks[0]!.stop).toHaveBeenCalled()
  const audio = document.querySelector('audio')!
  expect(audio).toHaveAttribute('controls')
  expect(audio.getAttribute('src')).toBe('blob:preview')
  expect(urls.create).toHaveBeenCalledWith(value.blob)
  await waitFor(() => expect(screen.getByRole('button', { name: 'Удалить запись' })).toHaveFocus())
  expect(screen.queryByRole('button', { name: 'Записать голосом' })).not.toBeInTheDocument()
})

test('«Отменить запись» ничего не прикрепляет и возвращает к началу', async () => {
  const user = userEvent.setup()
  const media = installMedia()
  const { onChange } = setup()
  await user.click(screen.getByRole('button', { name: 'Записать голосом' }))
  await screen.findByRole('button', { name: 'Отменить запись' })
  media.recorder().emit('голос')

  await user.click(screen.getByRole('button', { name: 'Отменить запись' }))

  const record = await screen.findByRole('button', { name: 'Записать голосом' })
  await waitFor(() => expect(record).toHaveFocus())
  expect(onChange).not.toHaveBeenCalled()
  expect(media.tracks[0]!.stop).toHaveBeenCalled()
  expect(document.querySelector('audio')).toBeNull()
})

test('загруженный аудиофайл прикрепляется: имя, размер, предпрослушивание', async () => {
  const user = userEvent.setup()
  installMedia()
  const { onChange } = setup()
  const file = mp3()

  await user.upload(fileField(), file)

  expect(onChange).toHaveBeenCalledTimes(1)
  expect(onChange).toHaveBeenCalledWith({ blob: file, name: 'memo.mp3' })
  expect(document.querySelector('audio')!.getAttribute('src')).toBe('blob:preview')
  expect(screen.getByText(/memo\.mp3/)).toBeInTheDocument()
  expect(screen.getByText(/1 КБ/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Удалить запись' })).toBeInTheDocument()
})

test('файл больше 25 МБ отклонён с сообщением у поля', async () => {
  const user = userEvent.setup()
  installMedia()
  const { onChange } = setup()
  const file = mp3()
  Object.defineProperty(file, 'size', { value: 25 * 1024 * 1024 + 1 })

  await user.upload(fileField(), file)

  expect(await screen.findByRole('alert')).toHaveTextContent('Файл больше 25 МБ')
  expect(fileField()).toHaveAttribute('aria-invalid', 'true')
  expect(onChange).not.toHaveBeenCalled()
  expect(document.querySelector('audio')).toBeNull()
})

test('не аудиофайл отклонён с сообщением у поля', async () => {
  const user = userEvent.setup({ applyAccept: false })
  installMedia()
  const { onChange } = setup()

  await user.upload(fileField(), new File(['%PDF'], 'report.pdf', { type: 'application/pdf' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Это не аудиофайл')
  expect(onChange).not.toHaveBeenCalled()

  await user.upload(fileField(), mp3())

  expect(onChange).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('файл без типа (так бывает с .m4a в Windows) получает тип по расширению', async () => {
  const user = userEvent.setup({ applyAccept: false })
  installMedia()
  const { onChange } = setup()

  await user.upload(fileField(), new File(['звук'], 'voice.m4a', { type: '' }))

  expect(onChange).toHaveBeenCalledTimes(1)
  const value = onChange.mock.calls[0]![0] as VoiceValue
  expect(value.name).toBe('voice.m4a')
  expect(value.blob.type).toBe('audio/mp4')
  expect(await value.blob.text()).toBe('звук')
})

test.each([
  ['a.MP3', 'audio/mpeg'],
  ['a.aac', 'audio/aac'],
  ['a.wav', 'audio/wav'],
  ['a.ogg', 'audio/ogg'],
  ['a.oga', 'audio/ogg'],
  ['a.opus', 'audio/ogg'],
  ['a.flac', 'audio/flac'],
  ['a.webm', 'audio/webm'],
  ['a.weba', 'audio/webm'],
])('файл %s без типа отправится как %s', async (name, type) => {
  const user = userEvent.setup({ applyAccept: false })
  installMedia()
  const { onChange } = setup()

  await user.upload(fileField(), new File(['звук'], name, { type: '' }))

  expect((onChange.mock.calls[0]![0] as VoiceValue).blob.type).toBe(type)
})

test('файл без типа и с незнакомым расширением отклонён', async () => {
  const user = userEvent.setup({ applyAccept: false })
  installMedia()
  const { onChange } = setup()

  await user.upload(fileField(), new File(['текст'], 'notes.txt', { type: '' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Это не аудиофайл')
  expect(onChange).not.toHaveBeenCalled()
})

test('пустая запись: сообщение у записи, а не у поля файла', async () => {
  const user = userEvent.setup()
  installMedia()
  const { onChange } = setup()
  await user.click(screen.getByRole('button', { name: 'Записать голосом' }))

  await user.click(await screen.findByRole('button', { name: 'Остановить и прикрепить' }))

  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Запись получилась пустой')
  expect(alert).toHaveClass('note--error')
  expect(fileField()).not.toHaveAttribute('aria-invalid')
  expect(onChange).not.toHaveBeenCalled()
  await waitFor(() => expect(screen.getByRole('button', { name: 'Записать голосом' })).toHaveFocus())
})

test('«Удалить запись» очищает значение и возвращает выбор способа', async () => {
  const user = userEvent.setup()
  installMedia()
  const { onChange } = setup({ initial: { blob: mp3(), name: 'memo.mp3' } })
  expect(document.querySelector('audio')).not.toBeNull()

  await user.click(screen.getByRole('button', { name: 'Удалить запись' }))

  expect(onChange).toHaveBeenCalledWith(null)
  expect(document.querySelector('audio')).toBeNull()
  expect(urls.revoke).toHaveBeenCalledWith('blob:preview')
  await waitFor(() => expect(screen.getByRole('button', { name: 'Записать голосом' })).toHaveFocus())
})

test('браузер не умеет записывать: только загрузка файла и объяснение', async () => {
  const user = userEvent.setup()
  const { onChange } = setup()

  expect(
    screen.getByText(
      'Браузер не умеет записывать звук — загрузите аудиофайл или напишите текстом',
    ),
  ).toHaveClass('note')
  expect(screen.queryByRole('button', { name: 'Записать голосом' })).not.toBeInTheDocument()

  const file = mp3()
  await user.upload(fileField(), file)

  expect(onChange).toHaveBeenCalledWith({ blob: file, name: 'memo.mp3' })
})

test('нет доступа к микрофону: сообщение, загрузка файла по-прежнему работает', async () => {
  const user = userEvent.setup()
  installMedia({ deny: 'NotAllowedError' })
  const { onChange } = setup()

  await user.click(screen.getByRole('button', { name: 'Записать голосом' }))

  const note = await screen.findByText(
    'Нет доступа к микрофону. Разрешите его в настройках браузера или загрузите аудиофайл.',
  )
  expect(note).toHaveClass('note--error')
  expect(screen.getByRole('button', { name: 'Записать голосом' })).toBeEnabled()

  const file = mp3()
  await user.upload(fileField(), file)

  expect(onChange).toHaveBeenCalledWith({ blob: file, name: 'memo.mp3' })
})

test('отключённый блок: ни записать, ни загрузить, ни удалить', () => {
  installMedia()
  setup({ disabled: true })

  expect(screen.getByRole('button', { name: 'Записать голосом' })).toBeDisabled()
  expect(fileField()).toBeDisabled()
})

test('запись, остановившаяся по лимиту, прикрепляется сама', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const media = installMedia()
  const { onChange } = setup()
  await user.click(screen.getByRole('button', { name: 'Записать голосом' }))
  await screen.findByRole('button', { name: 'Остановить и прикрепить' })
  media.recorder().emit('десять минут')

  await act(async () => {
    vi.advanceTimersByTime(601_000)
  })

  await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1))
  expect((onChange.mock.calls[0]![0] as VoiceValue).name).toBe('voice.webm')
  expect(await screen.findByRole('button', { name: 'Удалить запись' })).toBeInTheDocument()
})
