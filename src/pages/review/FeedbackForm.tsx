import { useMutation } from '@tanstack/react-query'
import { useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'

import { isStatus } from '../../api/errors'
import { submitFeedback } from '../../api/queue'
import type { FeedbackDraft } from '../../api/queue'
import type { Campaign } from '../../api/types'
import { ErrorNote } from '../../components/ErrorNote'
import { clearDraft, loadDraft, saveDraft } from '../../lib/draft'
import { ScoreScale } from './ScoreScale'
import { VoiceInput } from './VoiceInput'
import type { VoiceInputHandle, VoiceValue } from './VoiceInput'

type Scores = Record<string, number>

type FeedbackFormProps = {
  assignmentId: string
  /** Критерии и шкала берутся из кампании. */
  campaign: Campaign
  /** Срок выдачи истёк: форма видна, но изменить и отправить её нельзя. */
  disabled?: boolean
  onSubmitted: () => void
  /** Сервер ответил 409 — состояние очереди устарело, его нужно перечитать. */
  onRefreshQueue: () => void
}

const fieldName = (criterionId: string) => `score-${criterionId}`

/** Из черновика берётся только то, что подходит нынешним критериям и шкале. */
function restore(assignmentId: string, campaign: Campaign): { scores: Scores; text: string } {
  const draft = loadDraft(assignmentId)
  if (!draft) return { scores: {}, text: '' }
  const scores: Scores = {}
  for (const { id } of campaign.criteria) {
    const value = draft.scores[id]
    if (
      value !== undefined &&
      Number.isInteger(value) &&
      value >= campaign.scale_min &&
      value <= campaign.scale_max
    ) {
      scores[id] = value
    }
  }
  return { scores, text: draft.text }
}

/** Отзыв на взятую работу: оценка по каждому критерию и комментарий. */
export function FeedbackForm({
  assignmentId,
  campaign,
  disabled = false,
  onSubmitted,
  onRefreshQueue,
}: FeedbackFormProps) {
  const id = useId()
  const criteria = [...campaign.criteria].sort((a, b) => a.position - b.position)
  const [initial] = useState(() => restore(assignmentId, campaign))
  const [scores, setScores] = useState<Scores>(initial.scores)
  const [text, setText] = useState(initial.text)
  // Сообщения проверки появляются после первой попытки отправить и гаснут по мере исправления.
  const [checked, setChecked] = useState(false)
  const [voice, setVoice] = useState<VoiceValue | null>(null)
  const commentRef = useRef<HTMLTextAreaElement>(null)
  const voiceRef = useRef<VoiceInputHandle>(null)
  /** Идёт остановка записи перед отправкой. */
  const [finalising, setFinalising] = useState(false)
  /** Самые свежие оценки и текст — их читает отправка после остановки записи. */
  const latest = useRef(initial)
  /** Второе нажатие «Отправить» до перерисовки не должно запустить вторую отправку. */
  const guard = useRef(false)

  const submit = useMutation({
    mutationFn: (draft: FeedbackDraft) => submitFeedback(assignmentId, draft),
    onSuccess: () => {
      clearDraft(assignmentId)
      onSubmitted()
    },
  })

  function rate(criterionId: string, value: number | null) {
    const next = { ...latest.current.scores }
    if (value === null) delete next[criterionId]
    else next[criterionId] = value
    latest.current = { ...latest.current, scores: next }
    setScores(next)
    saveDraft(assignmentId, latest.current)
  }

  function write(next: string) {
    latest.current = { ...latest.current, text: next }
    setText(next)
    saveDraft(assignmentId, latest.current)
  }

  const firstUnrated = criteria.find((criterion) => scores[criterion.id] === undefined)
  const hasComment = text.trim() !== ''
  const scoresMissing = checked && firstUnrated !== undefined
  // Комментарий обязателен в одном из видов: текстом или голосом. Сообщение — одно за раз:
  // пока не хватает оценок, о комментарии не напоминаем.
  const commentMissing = checked && !firstUnrated && !hasComment && !voice
  const busy = finalising || submit.isPending

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled || busy || guard.current) return
    setChecked(true)
    if (firstUnrated) {
      event.currentTarget
        .querySelector<HTMLElement>(`[name="${fieldName(firstUnrated.id)}"]`)
        ?.focus()
      return
    }
    // Если запись ещё идёт, отправка сначала останавливает и прикладывает её — голос не теряется.
    // На это время форма заперта, а оценки и текст читаются уже после остановки записи.
    guard.current = true
    setFinalising(true)
    let attached: VoiceValue | null
    try {
      attached = (await voiceRef.current?.finish()) ?? null
    } finally {
      guard.current = false
      setFinalising(false)
    }
    const current = latest.current
    if (!current.text.trim() && !attached) {
      commentRef.current?.focus()
      return
    }
    submit.mutate({
      scores: current.scores,
      text: current.text.trim(),
      audio: attached?.blob ?? null,
      ...(attached && { audioName: attached.name }),
    })
  }

  const commentId = `${id}-comment`
  const commentHint = `${commentId}-hint`
  const commentError = `${commentId}-error`

  return (
    <form className="feedback" onSubmit={(event) => void onSubmit(event)} noValidate>
      {criteria.map((criterion) => (
        <ScoreScale
          key={criterion.id}
          criterion={criterion}
          name={fieldName(criterion.id)}
          min={campaign.scale_min}
          max={campaign.scale_max}
          value={scores[criterion.id] ?? null}
          onChange={(value) => rate(criterion.id, value)}
          missing={checked}
          disabled={disabled || finalising}
        />
      ))}

      <div className="field">
        <label className="field__label" htmlFor={commentId}>
          Комментарий
        </label>
        <textarea
          ref={commentRef}
          className="textarea"
          id={commentId}
          name="text"
          value={text}
          disabled={disabled}
          readOnly={finalising}
          aria-describedby={commentMissing ? `${commentHint} ${commentError}` : commentHint}
          aria-invalid={commentMissing ? true : undefined}
          onChange={(event) => write(event.target.value)}
        />
        <span className="field__hint" id={commentHint}>
          Что получилось, что стоит доработать
        </span>
        {commentMissing && (
          <span className="field__error" id={commentError} role="alert">
            Добавьте комментарий — текстом или голосом
          </span>
        )}
      </div>

      <VoiceInput ref={voiceRef} value={voice} onChange={setVoice} disabled={disabled} />

      {scoresMissing && (
        <p className="note note--error" role="alert">
          Поставьте оценку по каждому критерию
        </p>
      )}
      <ErrorNote error={submit.error} />
      <div className="form__actions">
        <button className="btn" type="submit" disabled={disabled || busy}>
          {busy ? 'Отправляем…' : 'Отправить отзыв'}
        </button>
        {isStatus(submit.error, 409) && (
          <button type="button" className="btn btn--quiet" onClick={onRefreshQueue}>
            Обновить очередь
          </button>
        )}
      </div>
    </form>
  )
}
