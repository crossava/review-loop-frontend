import { useId, useState } from 'react'

import type { Criterion } from '../../api/types'

/** До скольких значений шкала рисуется радиокнопками; длиннее — числовое поле. */
const MAX_RADIOS = 11

type ScoreScaleProps = {
  criterion: Criterion
  /** Имя контролов критерия — по нему форма находит первый неоценённый. */
  name: string
  min: number
  max: number
  /** `null` — оценка не поставлена. Сервис её не подсказывает и не предзаполняет. */
  value: number | null
  onChange: (value: number | null) => void
  /** Показать, что оценки не хватает (после попытки отправить). */
  missing?: boolean
  disabled?: boolean
}

/** Оценка по одному критерию: нативные радиокнопки в `fieldset` с `legend`. */
export function ScoreScale({
  criterion,
  name,
  min,
  max,
  value,
  onChange,
  missing = false,
  disabled = false,
}: ScoreScaleProps) {
  const id = useId()
  const hintId = criterion.description ? `${id}-hint` : undefined
  const errorId = `${id}-error`
  const [raw, setRaw] = useState(value === null ? '' : String(value))

  const asNumberField = max - min + 1 > MAX_RADIOS
  const outOfRange = asNumberField && raw.trim() !== '' && value === null
  let error: string | null = null
  if (outOfRange) error = `Целое число от ${min} до ${max}`
  else if (missing && value === null) error = 'Оценка не поставлена'

  function typed(next: string) {
    setRaw(next)
    const parsed = /^-?\d+$/.test(next.trim()) ? Number(next) : null
    onChange(parsed !== null && parsed >= min && parsed <= max ? parsed : null)
  }

  return (
    <fieldset
      className="fieldset score"
      aria-describedby={hintId}
      aria-required="true"
      aria-invalid={error ? true : undefined}
    >
      <legend className="score__title">{criterion.title}</legend>
      {criterion.description && (
        <p className="field__hint" id={hintId}>
          {criterion.description}
        </p>
      )}
      {asNumberField ? (
        <div className="field">
          <label className="field__label" htmlFor={`${id}-value`}>
            Оценка от {min} до {max}
          </label>
          <input
            className="input input--short data"
            id={`${id}-value`}
            type="number"
            inputMode="numeric"
            name={name}
            min={min}
            max={max}
            step="1"
            value={raw}
            disabled={disabled}
            aria-required="true"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => typed(event.target.value)}
          />
        </div>
      ) : (
        <div className="score__scale">
          {Array.from({ length: max - min + 1 }, (_, index) => min + index).map((option) => (
            <label className="score__option" key={option}>
              <input
                type="radio"
                name={name}
                value={option}
                checked={value === option}
                disabled={disabled}
                aria-describedby={error ? errorId : undefined}
                onChange={() => onChange(option)}
              />
              <span className="data">{option}</span>
            </label>
          ))}
        </div>
      )}
      {error && (
        <span className="field__error" id={errorId}>
          {error}
        </span>
      )}
    </fieldset>
  )
}
