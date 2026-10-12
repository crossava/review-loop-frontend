import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { useCountdown } from './useCountdown'

const inSeconds = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString()

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
})

afterEach(() => {
  vi.useRealTimers()
})

test('показывает остаток как ММ:СС и уменьшает его каждую секунду', () => {
  const at = inSeconds(24 * 60 + 7)
  const { result } = renderHook(() => useCountdown(at))

  expect(result.current.label).toBe('24:07')
  expect(result.current.secondsLeft).toBe(24 * 60 + 7)
  expect(result.current.expired).toBe(false)

  act(() => {
    vi.advanceTimersByTime(1000)
  })
  expect(result.current.label).toBe('24:06')

  act(() => {
    vi.advanceTimersByTime(60_000)
  })
  expect(result.current.label).toBe('23:06')
})

test('минуты и секунды дополняются нулями', () => {
  const at = inSeconds(65)
  const { result } = renderHook(() => useCountdown(at))

  expect(result.current.label).toBe('01:05')
})

test('срок в прошлом: 00:00 и expired', () => {
  const at = inSeconds(-90)
  const { result } = renderHook(() => useCountdown(at))

  expect(result.current).toEqual({ secondsLeft: 0, expired: true, label: '00:00' })
})

test('срок истекает на глазах: expired становится true, время не уходит в минус', () => {
  const at = inSeconds(2)
  const { result } = renderHook(() => useCountdown(at))
  expect(result.current.expired).toBe(false)

  act(() => {
    vi.advanceTimersByTime(3000)
  })

  expect(result.current).toEqual({ secondsLeft: 0, expired: true, label: '00:00' })
})

test('без срока отсчёта нет и он не истёк', () => {
  const { result } = renderHook(() => useCountdown(null))

  expect(result.current.expired).toBe(false)
  expect(result.current.secondsLeft).toBe(0)
})

test('новый срок запускает отсчёт заново', () => {
  const { result, rerender } = renderHook(({ at }) => useCountdown(at), {
    initialProps: { at: inSeconds(1) },
  })
  act(() => {
    vi.advanceTimersByTime(2000)
  })
  expect(result.current.expired).toBe(true)

  rerender({ at: inSeconds(600) })

  expect(result.current.expired).toBe(false)
  expect(result.current.label).toBe('10:00')
  act(() => {
    vi.advanceTimersByTime(1000)
  })
  expect(result.current.label).toBe('09:59')
})
