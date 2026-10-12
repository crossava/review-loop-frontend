import { useEffect, useState } from 'react'

export type Countdown = { secondsLeft: number; expired: boolean; label: string }

const two = (value: number) => String(value).padStart(2, '0')

/** Остаток как `ММ:СС`; отрицательное время — `00:00`. */
export function formatCountdown(seconds: number): string {
  const left = Math.max(0, Math.ceil(seconds))
  return `${two(Math.floor(left / 60))}:${two(left % 60)}`
}

/**
 * Обратный отсчёт до `expiresAt` с шагом в секунду.
 * Без срока (`null`) отсчёта нет: `expired = false`, `secondsLeft = 0`.
 */
export function useCountdown(expiresAt: string | null): Countdown {
  const [now, setNow] = useState(() => Date.now())
  const target = expiresAt ? new Date(expiresAt).getTime() : null

  useEffect(() => {
    if (target === null || Number.isNaN(target)) return
    const sync = () => {
      const current = Date.now()
      setNow(current)
      // После срока тикать незачем.
      if (current >= target) clearInterval(timer)
    }
    const timer = setInterval(sync, 1000)
    // Новый срок (работу взяли заново) — сверяем часы сразу, не дожидаясь следующего тика.
    sync()
    return () => clearInterval(timer)
  }, [target])

  if (target === null || Number.isNaN(target)) {
    return { secondsLeft: 0, expired: false, label: formatCountdown(0) }
  }
  const secondsLeft = Math.max(0, Math.ceil((target - now) / 1000))
  return { secondsLeft, expired: now >= target, label: formatCountdown(secondsLeft) }
}
