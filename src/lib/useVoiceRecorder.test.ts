import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'

import { FakeMediaRecorder, installMedia, removeMedia } from '../test/media'
import { MAX_RECORDING_SECONDS, useVoiceRecorder } from './useVoiceRecorder'

afterEach(() => {
  vi.useRealTimers()
  removeMedia()
})

test('start просит микрофон и начинает запись в первом поддерживаемом формате', async () => {
  const media = installMedia()
  FakeMediaRecorder.supported = new Set(['audio/webm', 'audio/mp4'])
  const { result } = renderHook(() => useVoiceRecorder())
  expect(result.current.status).toBe('idle')

  await act(() => result.current.start())

  expect(media.getUserMedia).toHaveBeenCalledWith({ audio: true })
  expect(result.current.status).toBe('recording')
  expect(media.recorder().state).toBe('recording')
  expect(media.recorder().mimeType).toBe('audio/webm')
})

test('stop возвращает Blob из собранных кусков и отпускает микрофон', async () => {
  const media = installMedia()
  const { result } = renderHook(() => useVoiceRecorder())
  await act(() => result.current.start())
  media.recorder().emit('раз-')
  media.recorder().emit('два')

  let blob: Blob | null = null
  await act(async () => {
    blob = await result.current.stop()
  })

  expect(blob).toBeInstanceOf(Blob)
  expect(await blob!.text()).toBe('раз-два')
  expect(blob!.type).toBe('audio/webm;codecs=opus')
  expect(media.tracks[0]!.stop).toHaveBeenCalledTimes(1)
  expect(result.current.status).toBe('idle')
  expect(result.current.seconds).toBe(0)
})

test('stop без записи возвращает null', async () => {
  installMedia()
  const { result } = renderHook(() => useVoiceRecorder())

  let blob: Blob | null = new Blob()
  await act(async () => {
    blob = await result.current.stop()
  })

  expect(blob).toBeNull()
})

test('seconds считает длительность записи', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  installMedia()
  const { result } = renderHook(() => useVoiceRecorder())
  await act(() => result.current.start())
  expect(result.current.seconds).toBe(0)

  act(() => {
    vi.advanceTimersByTime(3000)
  })

  expect(result.current.seconds).toBe(3)
})

test('cancel прекращает запись и ничего не отдаёт', async () => {
  const media = installMedia()
  const onAutoStop = vi.fn()
  const { result } = renderHook(() => useVoiceRecorder(onAutoStop))
  await act(() => result.current.start())
  media.recorder().emit('черновик')

  act(() => result.current.cancel())

  expect(result.current.status).toBe('idle')
  expect(media.recorder().state).toBe('inactive')
  expect(media.tracks[0]!.stop).toHaveBeenCalledTimes(1)
  expect(onAutoStop).not.toHaveBeenCalled()
})

test('отказ в доступе к микрофону → denied', async () => {
  installMedia({ deny: 'NotAllowedError' })
  const { result } = renderHook(() => useVoiceRecorder())

  await act(() => result.current.start())

  expect(result.current.status).toBe('denied')
  expect(FakeMediaRecorder.instances).toHaveLength(0)
})

test('микрофона нет или он занят → error', async () => {
  installMedia({ deny: 'NotFoundError' })
  const { result } = renderHook(() => useVoiceRecorder())

  await act(() => result.current.start())

  expect(result.current.status).toBe('error')
})

test('нет MediaRecorder или mediaDevices → unsupported, start ничего не делает', async () => {
  const { result } = renderHook(() => useVoiceRecorder())

  expect(result.current.status).toBe('unsupported')
  await act(() => result.current.start())
  expect(result.current.status).toBe('unsupported')
})

test('автостоп по лимиту в 10 минут: запись отдаётся через onAutoStop', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const media = installMedia()
  const onAutoStop = vi.fn()
  const { result } = renderHook(() => useVoiceRecorder(onAutoStop))
  await act(() => result.current.start())
  media.recorder().emit('длинная запись')
  expect(MAX_RECORDING_SECONDS).toBe(600)

  act(() => {
    vi.advanceTimersByTime(599_000)
  })
  expect(result.current.status).toBe('recording')
  expect(onAutoStop).not.toHaveBeenCalled()

  await act(async () => {
    vi.advanceTimersByTime(2000)
  })

  expect(result.current.status).toBe('idle')
  expect(media.recorder().state).toBe('inactive')
  expect(media.tracks[0]!.stop).toHaveBeenCalledTimes(1)
  expect(onAutoStop).toHaveBeenCalledTimes(1)
  expect(await (onAutoStop.mock.calls[0]![0] as Blob).text()).toBe('длинная запись')
})

test('ошибка записи: собранное отдаётся через onAutoStop, микрофон отпущен', async () => {
  const media = installMedia()
  const onAutoStop = vi.fn()
  const { result } = renderHook(() => useVoiceRecorder(onAutoStop))
  await act(() => result.current.start())
  media.recorder().emit('до сбоя')

  await act(async () => {
    media.recorder().onerror?.()
  })

  expect(result.current.status).toBe('idle')
  expect(media.recorder().state).toBe('inactive')
  expect(media.tracks[0]!.stop).toHaveBeenCalledTimes(1)
  expect(onAutoStop).toHaveBeenCalledTimes(1)
  expect(await (onAutoStop.mock.calls[0]![0] as Blob).text()).toBe('до сбоя')
})

test('микрофон отключили, записать ничего не успели → error', async () => {
  const media = installMedia()
  const onAutoStop = vi.fn()
  const { result } = renderHook(() => useVoiceRecorder(onAutoStop))
  await act(() => result.current.start())

  await act(async () => {
    media.tracks[0]!.end()
  })

  expect(result.current.status).toBe('error')
  expect(result.current.seconds).toBe(0)
  expect(media.recorder().state).toBe('inactive')
  expect(onAutoStop).not.toHaveBeenCalled()
})

test('микрофон отключили посреди записи: записанное не теряется', async () => {
  const media = installMedia()
  const onAutoStop = vi.fn()
  const { result } = renderHook(() => useVoiceRecorder(onAutoStop))
  await act(() => result.current.start())
  media.recorder().emit('полфразы')

  await act(async () => {
    media.tracks[0]!.end()
  })

  expect(result.current.status).toBe('idle')
  expect(onAutoStop).toHaveBeenCalledTimes(1)
})

test('при размонтировании запись прекращается и микрофон отпускается', async () => {
  const media = installMedia()
  const { result, unmount } = renderHook(() => useVoiceRecorder())
  await act(() => result.current.start())

  unmount()

  expect(media.recorder().state).toBe('inactive')
  expect(media.tracks[0]!.stop).toHaveBeenCalledTimes(1)
})

test('повторный start во время записи не открывает второй микрофон', async () => {
  const media = installMedia()
  const { result } = renderHook(() => useVoiceRecorder())
  await act(() => result.current.start())

  await act(() => result.current.start())

  expect(media.getUserMedia).toHaveBeenCalledTimes(1)
  expect(FakeMediaRecorder.instances).toHaveLength(1)
})
