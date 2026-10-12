import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { isStatus } from '../../api/errors'
import { claimNext, fetchQueueState } from '../../api/queue'
import type { QueueState } from '../../api/types'
import { CampaignStatus } from '../../components/CampaignStatus'
import { ErrorNote } from '../../components/ErrorNote'
import { Loading } from '../../components/Loading'
import { plural } from '../../lib/format'

/** Куда перевести фокус после того, как экран перестроится. */
type FocusTarget = 'work' | 'next' | 'claim' | null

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

  const workTitleRef = useRef<HTMLHeadingElement>(null)
  const claimRef = useRef<HTMLButtonElement>(null)
  const emptyRef = useRef<HTMLHeadingElement>(null)
  const wanted = useRef<FocusTarget>(null)

  const claim = useMutation({
    mutationFn: () => claimNext(campaignId),
    onSuccess: (assignment) => {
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
      // «Очередь пуста» — не сбой: работу успели забрать, показываем пустое состояние.
      if (isStatus(error, 404)) {
        queryClient.setQueryData<QueueState>(
          queueKey,
          (old) => old && { ...old, current: null, available_count: 0 },
        )
      }
    },
  })

  // Кнопка, на которой стоял фокус, после действия исчезает — ведём фокус к следующему шагу.
  const busy = queue.isFetching || claim.isPending
  useEffect(() => {
    if (!wanted.current) return
    const target = {
      work: workTitleRef.current,
      next: claimRef.current ?? emptyRef.current,
      claim: claimRef.current,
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

  if (!queue.data) {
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
          <section className="sheet desk__work" aria-labelledby="work-title">
            <h2 id="work-title" ref={workTitleRef} tabIndex={-1}>
              {current.work.title}
            </h2>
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
