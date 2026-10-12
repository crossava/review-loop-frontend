import { useMutation } from '@tanstack/react-query'
import { useEffect, useId, useRef } from 'react'
import type { Ref } from 'react'

import { downloadWorkFile } from '../../api/campaigns'
import { releaseAssignment } from '../../api/queue'
import type { Assignment } from '../../api/types'
import { ConfirmButton } from '../../components/ConfirmButton'
import { ErrorNote } from '../../components/ErrorNote'
import { Stamp } from '../../components/Stamp'
import { saveBlob } from '../../lib/download'
import { useCountdown } from '../../lib/useCountdown'

const FIVE_MINUTES = 5 * 60

type WorkPanelProps = {
  assignment: Assignment
  /** Заголовок работы — сюда рабочее место переводит фокус после взятия. */
  titleRef?: Ref<HTMLHeadingElement>
  /**
   * Часы клиента показали «истекло», а сервер вернул ту же выдачу с тем же сроком:
   * отсчёт не ведём, срок проверит сервер при отправке.
   */
  serverControlled?: boolean
  /** Срок выдачи истёк (вызывается один раз на срок). */
  onExpire: () => void
  /** Работа возвращена в очередь. */
  onReleased: () => void
}

/** Взятая работа: название, штамп срока, материал и возврат в очередь. */
export function WorkPanel({
  assignment,
  titleRef,
  serverControlled = false,
  onExpire,
  onReleased,
}: WorkPanelProps) {
  const titleId = useId()
  const { work } = assignment
  const deadline = assignment.lock_expires_at
  // Сервер подтвердил, что выдача жива, хотя по часам клиента срок прошёл: часам не верим.
  const countdown = useCountdown(serverControlled ? null : deadline)
  const { secondsLeft, label } = countdown
  const expired = !serverControlled && countdown.expired
  const running = deadline !== null && !serverControlled && !expired
  const soon = running && secondsLeft < FIVE_MINUTES

  const expire = useRef(onExpire)
  useEffect(() => {
    expire.current = onExpire
  })
  useEffect(() => {
    if (expired) expire.current()
  }, [expired, deadline])

  const download = useMutation({
    mutationFn: () => downloadWorkFile(work.id),
    onSuccess: ({ blob, fileName }) => saveBlob(blob, fileName ?? work.file_name ?? 'work'),
  })
  const release = useMutation({
    mutationFn: () => releaseAssignment(assignment.id),
    onSuccess: onReleased,
  })

  let announcement = ''
  if (expired) announcement = 'Время на эту работу вышло'
  else if (soon) announcement = 'Осталось меньше 5 минут'

  return (
    <section className="sheet desk__work" aria-labelledby={titleId}>
      <div className="work__head">
        <h2 id={titleId} ref={titleRef} tabIndex={-1}>
          {work.title}
        </h2>
        {serverControlled && <Stamp>срок контролирует сервер</Stamp>}
        {!serverControlled && deadline !== null && (
          <span role="timer">
            <Stamp tone={expired || soon ? 'due' : 'out'}>
              {expired ? 'время вышло' : `осталось ${label}`}
            </Stamp>
          </span>
        )}
      </div>
      {/* Отсчёт не зачитывается каждую секунду — только две отметки. */}
      <p className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </p>

      {work.kind === 'url' && work.url ? (
        <div className="work__material">
          <a className="btn" href={work.url} target="_blank" rel="noreferrer">
            Открыть работу
          </a>
          <p className="work__address">
            <span className="work__url">{work.url}</span>
            <span>Откроется в новой вкладке</span>
          </p>
        </div>
      ) : (
        <div className="work__material">
          <button
            type="button"
            className="btn btn--wrap"
            disabled={download.isPending}
            onClick={() => download.mutate()}
          >
            {download.isPending ? 'Скачиваем…' : `Скачать ${work.file_name ?? 'файл'}`}
          </button>
          <ErrorNote error={download.error} />
        </div>
      )}

      {!expired && (
        <div className="work__foot">
          <p>Не можете проверить эту работу — верните её, и она достанется другому.</p>
          <div>
            <ConfirmButton
              label="Вернуть в очередь"
              confirmLabel="Да, вернуть"
              onConfirm={() => release.mutate()}
              pending={release.isPending}
            />
          </div>
          <ErrorNote error={release.error} />
        </div>
      )}
    </section>
  )
}
