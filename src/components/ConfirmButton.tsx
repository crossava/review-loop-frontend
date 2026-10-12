import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'

type ConfirmButtonProps = {
  label: string
  confirmLabel: string
  onConfirm: () => void
  danger?: boolean
  pending?: boolean
  small?: boolean
  /** К чему относится действие — когда одинаковых кнопок на экране несколько (строки таблицы). */
  about?: string
}

/**
 * Действие в две ступени без модального окна: первый клик спрашивает,
 * второй («Да, …») выполняет. Escape и «Отмена» возвращают исходную кнопку.
 */
export function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  danger = false,
  pending = false,
  small = false,
  about,
}: ConfirmButtonProps) {
  const [armed, setArmed] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef(false)

  useEffect(() => {
    if (armed) {
      cancelRef.current?.focus()
    } else if (returnFocus.current) {
      returnFocus.current = false
      triggerRef.current?.focus()
    }
  }, [armed])

  function disarm() {
    returnFocus.current = true
    setArmed(false)
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation()
      disarm()
    }
  }

  const size = small ? ' btn--small' : ''

  if (!armed) {
    return (
      <button
        ref={triggerRef}
        type="button"
        className={`btn ${danger ? 'btn--danger' : 'btn--quiet'}${size}`}
        disabled={pending}
        aria-label={about ? `${label}: ${about}` : undefined}
        onClick={() => setArmed(true)}
      >
        {label}
      </button>
    )
  }

  return (
    <span
      className="confirm"
      role="group"
      aria-label={about ? `${label}: ${about}` : label}
      onKeyDown={onKeyDown}
    >
      <button
        type="button"
        // Красный — только на шаге, который действительно разрушает.
        className={`btn${danger ? ' btn--danger-confirm' : ''}${size}`}
        onClick={() => {
          disarm()
          onConfirm()
        }}
      >
        {confirmLabel}
      </button>
      <button ref={cancelRef} type="button" className={`btn btn--quiet${size}`} onClick={disarm}>
        Отмена
      </button>
    </span>
  )
}
