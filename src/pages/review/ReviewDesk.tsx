import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { isStatus } from '../../api/errors'
import { claimNext, fetchQueueState } from '../../api/queue'
import type { Assignment, QueueState } from '../../api/types'
import { CampaignStatus } from '../../components/CampaignStatus'
import { ErrorNote } from '../../components/ErrorNote'
import { Loading } from '../../components/Loading'
import { clearDraft } from '../../lib/draft'
import { plural } from '../../lib/format'
import { FeedbackForm } from './FeedbackForm'
import { WorkPanel } from './WorkPanel'

/** Куда перевести фокус после того, как экран перестроится. */
type FocusTarget = 'work' | 'next' | 'claim' | 'reclaim' | null

/** Выдача вместе со сроком: взяли заново с новым сроком — это уже другой ключ. */
const lockKeyOf = (assignment: Assignment) => `${assignment.id}|${assignment.lock_expires_at}`

export function ReviewDesk() {
  const { campaignId = '' } = useParams()
  const queryClient = useQueryClient()
  const queueKey = ['queue', campaignId]
  const queue = useQuery({
    queryKey: queueKey,
    queryFn: () => fetchQueueState(campaignId),
    // Проверяющий постоянно уходит во вкладку с работой и возвращается: перечитывать очередь
    // на каждом возврате незачем, а истёкшую выдачу это убрало бы с экрана без объяснения.
    refetchOnWindowFocus: false,
  })
  const [sent, setSent] = useState(false)
  const [expiredLock, setExpiredLock] = useState<string | null>(null)
  const [trustedLock, setTrustedLock] = useState<string | null>(null)

  const workTitleRef = useRef<HTMLHeadingElement>(null)
  const claimRef = useRef<HTMLButtonElement>(null)
  const emptyRef = useRef<HTMLHeadingElement>(null)
  const reclaimRef = useRef<HTMLButtonElement>(null)
  const feedbackRef = useRef<HTMLElement>(null)
  const feedbackId = useId()
  const wanted = useRef<FocusTarget>(null)

  const claim = useMutation({
    mutationFn: () => claimNext(campaignId),
    onSuccess: (assignment) => {
      const previous = queryClient.getQueryData<QueueState>(queueKey)?.current
      if (previous && previous.id !== assignment.id) {
        // Работа досталась другая — черновик прежней выдачи больше никому не нужен.
        clearDraft(previous.id)
      } else if (previous && previous.lock_expires_at === assignment.lock_expires_at) {
        // Та же выдача с тем же сроком: по серверу она жива, значит, спешат часы клиента.
        // Верим серверу; настоящий сигнал об истечении — 409 при отправке.
        setTrustedLock(lockKeyOf(assignment))
      }
      setSent(false)
      wanted.current = 'work'
      queryClient.setQueryData<QueueState>(
        queueKey,
        (old) => old && { ...old, current: assignment },
      )
      void queryClient.invalidateQueries({ queryKey: queueKey })
    },
    onError: (error) => {
      wanted.current = 'next'
      // 404 — очередь опустела или участие отозвано, 409 — проверку завершили. Что именно
      // произошло, знает сервер: перечитываем состояние, и экран перестраивается по нему.
      if (isStatus(error, 404) || isStatus(error, 409)) {
        void queryClient.invalidateQueries({ queryKey: queueKey })
      }
    },
  })

  // Кнопка, на которой стоял фокус, после действия исчезает — ведём фокус к следующему шагу.
  const busy = queue.isFetching || claim.isPending
  useEffect(() => {
    if (!wanted.current) return
    // Следующий шаг (кнопка или пустая очередь) определяется свежим состоянием очереди:
    // пока оно перечитывается, фокус не ставим — цель может смениться.
    if (wanted.current === 'next' && queue.isFetching) return
    const target = {
      work: workTitleRef.current,
      next: claimRef.current ?? emptyRef.current,
      claim: claimRef.current,
      reclaim: reclaimRef.current,
    }[wanted.current]
    if (!target) {
      // Запрос завершился, а цели на экране нет (например, проверка всё ещё не начата) —
      // не держим намерение, иначе фокус перескочит позже, без действия человека.
      if (!busy) wanted.current = null
      return
    }
    wanted.current = null
    target.focus()
  })

  function recheck() {
    // Если работ так и нет, фокус остаётся на нажатой кнопке.
    wanted.current = 'claim'
    void queue.refetch()
  }

  if (queue.isPending) return <Loading label="Загружаем очередь…" />

  // 404 важнее сохранённых данных: участие могли отозвать, пока экран был открыт.
  if (isStatus(queue.error, 404)) {
    return (
      <div className="sheet empty">
        <h1>Проверка не найдена</h1>
        <p>Возможно, ссылка ведёт на чужую проверку или её удалили.</p>
        <Link className="btn" to="/review">
          К моим проверкам
        </Link>
      </div>
    )
  }

  if (!queue.data) {
    return (
      <div className="stack">
        <ErrorNote error={queue.error} />
        <p>
          <Link to="/review">К моим проверкам</Link>
        </p>
      </div>
    )
  }

  const { campaign, current, done_count: done, available_count: available } = queue.data
  const minutes = campaign.lock_timeout_minutes
  const claimError = isStatus(claim.error, 404) ? null : claim.error
  // Срок привязан к конкретной выдаче: взяли работу заново — отметка «истекло» снимается сама.
  const lockKey = current ? lockKeyOf(current) : null
  const trusted = lockKey !== null && trustedLock === lockKey
  const expired = lockKey !== null && expiredLock === lockKey && !trusted

  /** Работа ушла со стола (возвращена или проверена): следующий шаг — взять новую. */
  function leaveWork(returned: boolean) {
    wanted.current = 'next'
    queryClient.setQueryData<QueueState>(
      queueKey,
      (old) =>
        old && {
          ...old,
          current: null,
          // Возвращённая работа снова ждёт в очереди; точные числа придут с сервера.
          available_count: old.available_count + (returned ? 1 : 0),
          done_count: old.done_count + (returned ? 0 : 1),
        },
    )
    void queryClient.invalidateQueries({ queryKey: queueKey })
  }

  return (
    <>
      <section className="campaign-head" aria-label="Проверка">
        <div className="campaign-head__main">
          <h1>{campaign.title}</h1>
          <p className="campaign-head__meta">
            <CampaignStatus status={campaign.status} />
            <span>
              проверено мной <span className="data">{done}</span>
            </span>
            <span>
              ждут проверки <span className="data">{available}</span>
            </span>
          </p>
        </div>
      </section>

      {campaign.status === 'draft' && (
        <div className="stack">
          <p className="note">
            Проверка ещё не началась. Работы появятся здесь, когда организатор её запустит.
          </p>
          <div>
            <button type="button" className="btn btn--quiet" onClick={recheck}>
              Обновить
            </button>
          </div>
        </div>
      )}

      {campaign.status === 'finished' && (
        <p className="note">Проверка завершена. Спасибо — ваших отзывов: {done}.</p>
      )}

      {campaign.status === 'active' && current && (
        <div className="desk">
          <WorkPanel
            key={current.id}
            assignment={current}
            titleRef={workTitleRef}
            serverControlled={trusted}
            onExpire={() => {
              // Поле, в котором стоял фокус, сейчас отключится — ведём к следующему шагу.
              if (feedbackRef.current?.contains(document.activeElement)) {
                wanted.current = 'reclaim'
              }
              setExpiredLock(lockKey)
            }}
            onReleased={() => {
              clearDraft(current.id)
              setSent(false)
              leaveWork(true)
            }}
          />
          <section ref={feedbackRef} className="sheet desk__feedback" aria-labelledby={feedbackId}>
            <h2 id={feedbackId}>Отзыв</h2>
            {expired && (
              <div className="stack">
                <p className="note note--error">
                  Время на эту работу вышло, она вернулась в очередь. Если работа снова достанется
                  вам, оценки и текст подставятся из черновика.
                </p>
                <div>
                  <button
                    ref={reclaimRef}
                    type="button"
                    className="btn"
                    disabled={claim.isPending}
                    onClick={() => claim.mutate()}
                  >
                    {claim.isPending ? 'Берём работу…' : 'Взять работу заново'}
                  </button>
                </div>
                <ErrorNote error={claimError} />
              </div>
            )}
            <FeedbackForm
              key={current.id}
              assignmentId={current.id}
              campaign={campaign}
              disabled={expired}
              onSubmitted={() => {
                setSent(true)
                leaveWork(false)
                void queryClient.invalidateQueries({ queryKey: ['my-campaigns'] })
              }}
              onRefreshQueue={() => {
                wanted.current = 'next'
                void queue.refetch()
              }}
            />
          </section>
        </div>
      )}

      {campaign.status === 'active' && !current && (
        <div className="stack">
          {sent && (
            <p className="note note--ok" role="status">
              Отзыв отправлен.
            </p>
          )}
          {available > 0 ? (
            <div className="sheet desk-next">
              <button
                ref={claimRef}
                type="button"
                className="btn btn--large"
                disabled={claim.isPending}
                onClick={() => claim.mutate()}
              >
                {claim.isPending ? 'Берём работу…' : 'Взять следующую работу'}
              </button>
              <p>
                На проверку одной работы — {minutes}{' '}
                {plural(minutes, ['минута', 'минуты', 'минут'])}. Если не успеете, работа вернётся
                в очередь.
              </p>
              <ErrorNote error={claimError} />
            </div>
          ) : (
            <div className="sheet empty">
              <h2 ref={emptyRef} tabIndex={-1}>
                {done > 0 ? 'Очередь пуста' : 'Работ для вас пока нет'}
              </h2>
              <p>
                {done > 0
                  ? 'Все доступные вам работы проверены или сейчас у других проверяющих.'
                  : 'Они появятся здесь, когда организатор добавит работы в проверку.'}
              </p>
              <button type="button" className="btn btn--quiet" onClick={recheck}>
                {queue.isFetching ? 'Проверяем…' : 'Проверить ещё раз'}
              </button>
            </div>
          )}
        </div>
      )}
    </>
  )
}
