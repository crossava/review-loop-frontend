import { useId, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link } from 'react-router-dom'

import type { Campaign, CampaignCreate, CampaignMode } from '../../api/types'
import { ErrorNote } from '../../components/ErrorNote'
import { Field } from '../../components/Field'
import { MODE_LABELS } from '../../lib/labels'

type Draft = {
  title: string
  description: string
  mode: CampaignMode
  scaleMin: string
  scaleMax: string
  reviews: string
  minutes: string
}

type ErrorKey = 'title' | 'scale' | 'reviews' | 'minutes'
type Errors = Partial<Record<ErrorKey, string>>

const MODES: { value: CampaignMode; hint: string }[] = [
  { value: 'expert', hint: 'Эксперты разбирают общую очередь работ' },
  { value: 'p2p', hint: 'Каждый студент получает чужие работы, свою — никогда' },
]

const REVIEWS_LABEL: Record<CampaignMode, string> = {
  expert: 'Сколько экспертов проверяют каждую работу',
  p2p: 'Сколько чужих работ получает каждый студент',
}

/** Имя поля, в которое уходит фокус при ошибке. */
const FOCUS_NAME: Record<ErrorKey, string> = {
  title: 'title',
  scale: 'scale_min',
  reviews: 'n_reviews_per_work',
  minutes: 'lock_timeout_minutes',
}

const AT_LEAST_ONE = 'Укажите целое число не меньше 1'

function draftOf(campaign?: Campaign): Draft {
  return {
    title: campaign?.title ?? '',
    description: campaign?.description ?? '',
    mode: campaign?.mode ?? 'expert',
    scaleMin: String(campaign?.scale_min ?? 1),
    scaleMax: String(campaign?.scale_max ?? 5),
    reviews: String(campaign?.n_reviews_per_work ?? 1),
    minutes: String(campaign?.lock_timeout_minutes ?? 30),
  }
}

function toInt(text: string): number | null {
  const trimmed = text.trim()
  return /^-?\d+$/.test(trimmed) ? Number(trimmed) : null
}

function validate(draft: Draft, frozen: boolean): Errors {
  const errors: Errors = {}
  if (!draft.title.trim()) errors.title = 'Введите название кампании'
  if (frozen) return errors

  const min = toInt(draft.scaleMin)
  const max = toInt(draft.scaleMax)
  if (min === null || max === null) errors.scale = 'Укажите границы шкалы целыми числами'
  else if (min >= max) errors.scale = 'Нижняя граница шкалы должна быть меньше верхней'

  const reviews = toInt(draft.reviews)
  if (reviews === null || reviews < 1) errors.reviews = AT_LEAST_ONE
  const minutes = toInt(draft.minutes)
  if (minutes === null || minutes < 1) errors.minutes = AT_LEAST_ONE
  return errors
}

type CampaignFormProps = {
  /** Кампания для правки; без неё форма создаёт новую. */
  initial?: Campaign
  /** Проверка уже запущена: режим, шкала, число проверок и время не меняются. */
  frozen?: boolean
  submitLabel: string
  pendingLabel: string
  pending: boolean
  error: unknown
  /** Сообщение над кнопками (например, об успешном сохранении). */
  notice?: ReactNode
  cancelTo?: string
  onSubmit: (values: CampaignCreate) => void
  onEdit?: () => void
}

/** Параметры кампании — общая форма для создания и правки. */
export function CampaignForm({
  initial,
  frozen = false,
  submitLabel,
  pendingLabel,
  pending,
  error,
  notice,
  cancelTo,
  onSubmit,
  onEdit,
}: CampaignFormProps) {
  const [draft, setDraft] = useState(() => draftOf(initial))
  const [errors, setErrors] = useState<Errors>({})
  const id = useId()

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
    onEdit?.()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const found = validate(draft, frozen)
    setErrors(found)
    const first = (Object.keys(FOCUS_NAME) as ErrorKey[]).find((key) => found[key])
    if (first) {
      event.currentTarget.querySelector<HTMLElement>(`[name="${FOCUS_NAME[first]}"]`)?.focus()
      return
    }
    onSubmit({
      title: draft.title.trim(),
      description: draft.description.trim() || null,
      mode: draft.mode,
      scale_min: Number(draft.scaleMin),
      scale_max: Number(draft.scaleMax),
      n_reviews_per_work: Number(draft.reviews),
      lock_timeout_minutes: Number(draft.minutes),
    })
  }

  const scaleErrorId = errors.scale ? `${id}-scale-error` : undefined

  return (
    <form className="form" onSubmit={submit} noValidate>
      <Field
        label="Название"
        name="title"
        value={draft.title}
        onChange={(event) => set('title', event.target.value)}
        error={errors.title}
        required
      />
      <div className="field">
        <label className="field__label" htmlFor={`${id}-description`}>
          Описание
        </label>
        <textarea
          className="textarea textarea--short"
          id={`${id}-description`}
          name="description"
          value={draft.description}
          onChange={(event) => set('description', event.target.value)}
          aria-describedby={`${id}-description-hint`}
        />
        <span className="field__hint" id={`${id}-description-hint`}>
          Необязательно.
        </span>
      </div>

      {frozen && (
        <p className="note">
          Проверка запущена: режим, шкала и число проверок зафиксированы. Название и описание менять
          можно.
        </p>
      )}

      <fieldset className="fieldset" disabled={frozen}>
        <legend className="field__label">Режим</legend>
        {MODES.map(({ value, hint }) => (
          <div className="choice" key={value}>
            <input
              type="radio"
              id={`${id}-mode-${value}`}
              name="mode"
              value={value}
              checked={draft.mode === value}
              onChange={() => set('mode', value)}
              aria-describedby={`${id}-mode-${value}-hint`}
            />
            <label htmlFor={`${id}-mode-${value}`}>{MODE_LABELS[value]}</label>
            <span className="field__hint" id={`${id}-mode-${value}-hint`}>
              {hint}
            </span>
          </div>
        ))}
      </fieldset>

      <fieldset className="fieldset" disabled={frozen}>
        <legend className="field__label">Шкала оценок</legend>
        <div className="field-pair">
          <div className="field">
            <label className="field__hint" htmlFor={`${id}-scale-min`}>
              от
            </label>
            <input
              className="input data"
              id={`${id}-scale-min`}
              name="scale_min"
              type="number"
              inputMode="numeric"
              min={0}
              max={1000}
              value={draft.scaleMin}
              onChange={(event) => set('scaleMin', event.target.value)}
              aria-invalid={errors.scale ? true : undefined}
              aria-describedby={scaleErrorId}
            />
          </div>
          <div className="field">
            <label className="field__hint" htmlFor={`${id}-scale-max`}>
              до
            </label>
            <input
              className="input data"
              id={`${id}-scale-max`}
              name="scale_max"
              type="number"
              inputMode="numeric"
              min={0}
              max={1000}
              value={draft.scaleMax}
              onChange={(event) => set('scaleMax', event.target.value)}
              aria-invalid={errors.scale ? true : undefined}
              aria-describedby={scaleErrorId}
            />
          </div>
        </div>
        {errors.scale && (
          <span className="field__error" id={scaleErrorId} role="alert">
            {errors.scale}
          </span>
        )}
      </fieldset>

      <Field
        className="input input--short data"
        label={REVIEWS_LABEL[draft.mode]}
        name="n_reviews_per_work"
        type="number"
        inputMode="numeric"
        min={1}
        max={50}
        value={draft.reviews}
        onChange={(event) => set('reviews', event.target.value)}
        error={errors.reviews}
        disabled={frozen}
      />
      <Field
        className="input input--short data"
        label="Время на одну работу, минут"
        name="lock_timeout_minutes"
        type="number"
        inputMode="numeric"
        min={1}
        max={1440}
        value={draft.minutes}
        onChange={(event) => set('minutes', event.target.value)}
        error={errors.minutes}
        disabled={frozen}
      />

      <ErrorNote error={error} />
      {notice}
      <div className="form__actions">
        <button className="btn" type="submit" disabled={pending}>
          {pending ? pendingLabel : submitLabel}
        </button>
        {cancelTo && (
          <Link className="btn btn--quiet" to={cancelTo}>
            Отмена
          </Link>
        )}
      </div>
    </form>
  )
}
