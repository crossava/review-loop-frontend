import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { ChangeEvent, Ref } from 'react'

import { Field } from '../../components/Field'
import { Stamp } from '../../components/Stamp'
import { formatNumber } from '../../lib/format'
import { formatCountdown } from '../../lib/useCountdown'
import { MAX_RECORDING_SECONDS, useVoiceRecorder } from '../../lib/useVoiceRecorder'

/** Прикреплённый голосовой комментарий: запись с микрофона или загруженный файл. */
export type VoiceValue = { blob: Blob; name: string }

export type VoiceInputHandle = {
  /** Если запись идёт — остановить и прикрепить её. Возвращает то, что прикреплено. */
  finish: () => Promise<VoiceValue | null>
}

type VoiceInputProps = {
  value: VoiceValue | null
  onChange: (value: VoiceValue | null) => void
  disabled?: boolean
  ref?: Ref<VoiceInputHandle>
}

const MAX_FILE_BYTES = 25 * 1024 * 1024

/** Тип по расширению — для файлов, у которых браузер его не определил (часто в Windows). */
const TYPE_BY_EXTENSION: Record<string, string> = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/ogg',
  flac: 'audio/flac',
  webm: 'audio/webm',
  weba: 'audio/webm',
}

function recordingName(mimeType: string): string {
  if (mimeType.includes('mp4')) return 'voice.m4a'
  if (mimeType.includes('ogg')) return 'voice.ogg'
  return 'voice.webm'
}

/**
 * Файл в том виде, в каком его примет сервер (только audio/* и video/webm), или `null`.
 * Без типа файл ушёл бы как application/octet-stream и был бы отклонён.
 */
function asAudio(file: File): File | null {
  if (file.type) {
    return file.type.startsWith('audio/') || file.type === 'video/webm' ? file : null
  }
  const extension = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase()
  const type = extension ? TYPE_BY_EXTENSION[extension] : undefined
  return type ? new File([file], file.name, { type, lastModified: file.lastModified }) : null
}

function formatSize(bytes: number): string {
  const megabytes = bytes / (1024 * 1024)
  if (megabytes >= 0.1) return `${formatNumber(megabytes, 1)} МБ`
  return `${Math.max(1, Math.round(bytes / 1024))} КБ`
}

type FocusTarget = 'stop' | 'remove' | 'start' | null

/** Голосовой комментарий: запись с микрофона, а где её нет — загрузка аудиофайла. */
export function VoiceInput({ value, onChange, disabled = false, ref }: VoiceInputProps) {
  /** Что не так с выбранным файлом — показывается у поля файла. */
  const [problem, setProblem] = useState<string | null>(null)
  /** Что не так с записью — показывается у кнопки записи. */
  const [recordProblem, setRecordProblem] = useState<string | null>(null)
  const [duration, setDuration] = useState<number | null>(null)
  const [announcement, setAnnouncement] = useState('')

  const recordRef = useRef<HTMLButtonElement>(null)
  const stopRef = useRef<HTMLButtonElement>(null)
  const removeRef = useRef<HTMLButtonElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const wanted = useRef<FocusTarget>(null)

  function attach(blob: Blob, seconds: number): VoiceValue {
    const next = { blob, name: recordingName(blob.type) }
    setDuration(seconds)
    setProblem(null)
    setRecordProblem(null)
    setAnnouncement('Запись прикреплена')
    wanted.current = 'remove'
    onChange(next)
    return next
  }

  const recorder = useVoiceRecorder((blob) => attach(blob, MAX_RECORDING_SECONDS))
  const recording = recorder.status === 'recording'

  // Кнопка, на которой стоял фокус, сменяется другой — переводим фокус на её преемницу.
  useEffect(() => {
    if (!wanted.current) return
    const target = {
      stop: stopRef.current,
      remove: removeRef.current,
      start: recordRef.current ?? fileRef.current,
    }[wanted.current]
    if (!target) {
      // Запись не началась (нет доступа, нет микрофона) — переводить фокус некуда.
      if (recorder.status === 'denied' || recorder.status === 'error') wanted.current = null
      return
    }
    wanted.current = null
    target.focus()
  })

  async function record() {
    setProblem(null)
    setRecordProblem(null)
    setAnnouncement('')
    wanted.current = 'stop'
    await recorder.start()
  }

  async function stopAndAttach(): Promise<VoiceValue | null> {
    const seconds = recorder.seconds
    const blob = await recorder.stop()
    if (blob) return attach(blob, seconds)
    wanted.current = 'start'
    setRecordProblem('Запись получилась пустой. Попробуйте ещё раз или загрузите аудиофайл.')
    return null
  }

  function cancel() {
    wanted.current = 'start'
    recorder.cancel()
    setAnnouncement('Запись отменена')
  }

  function remove() {
    wanted.current = 'start'
    setDuration(null)
    setAnnouncement('Запись удалена')
    onChange(null)
  }

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    // Сбрасываем выбор: тот же файл можно выбрать снова после исправления.
    event.target.value = ''
    if (!file) return
    setRecordProblem(null)
    const audio = asAudio(file)
    if (!audio) {
      setProblem('Это не аудиофайл. Подойдут MP3, M4A, OGG, WAV и WebM.')
      return
    }
    if (file.size > MAX_FILE_BYTES) {
      setProblem('Файл больше 25 МБ. Выберите запись короче или напишите текстом.')
      return
    }
    setProblem(null)
    setDuration(null)
    setAnnouncement('Файл прикреплён')
    wanted.current = 'remove'
    onChange({ blob: audio, name: audio.name })
  }

  useImperativeHandle(ref, () => ({
    finish: async () => (recording ? stopAndAttach() : value),
  }))

  const blob = value?.blob
  const preview = useCallback(
    (node: HTMLAudioElement | null) => {
      if (!node || !blob) return
      const url = URL.createObjectURL(blob)
      node.src = url
      return () => URL.revokeObjectURL(url)
    },
    [blob],
  )

  const canRecord = recorder.status !== 'unsupported'

  return (
    <fieldset className="fieldset voice">
      <legend className="field__label">Голосовой комментарий</legend>

      {recording && (
        <div className="voice__row">
          <span role="timer">
            <Stamp tone="due">{`идёт запись ${formatCountdown(recorder.seconds)}`}</Stamp>
          </span>
          {/* Идущую запись можно остановить всегда, даже если форма уже отключена. */}
          <button ref={stopRef} type="button" className="btn" onClick={() => void stopAndAttach()}>
            Остановить и прикрепить
          </button>
          <button type="button" className="btn btn--quiet" onClick={cancel}>
            Отменить запись
          </button>
        </div>
      )}

      {!recording && value && (
        <div className="voice__attached">
          <audio ref={preview} className="audio" controls aria-label="Прослушать запись" />
          <p className="voice__meta">
            {duration === null ? value.name : `запись ${formatCountdown(duration)}`} ·{' '}
            {formatSize(value.blob.size)}
          </p>
          <div>
            <button
              ref={removeRef}
              type="button"
              className="btn btn--quiet btn--small"
              disabled={disabled}
              onClick={remove}
            >
              Удалить запись
            </button>
          </div>
        </div>
      )}

      {!recording && !value && (
        <>
          {recorder.status === 'unsupported' && (
            <p className="note">
              Браузер не умеет записывать звук — загрузите аудиофайл или напишите текстом
            </p>
          )}
          {recorder.status === 'denied' && (
            <p className="note note--error" role="alert">
              Нет доступа к микрофону. Разрешите его в настройках браузера или загрузите аудиофайл.
            </p>
          )}
          {recorder.status === 'error' && (
            <p className="note note--error" role="alert">
              Не удалось начать запись. Проверьте микрофон или загрузите аудиофайл.
            </p>
          )}
          {recordProblem && (
            <p className="note note--error" role="alert">
              {recordProblem}
            </p>
          )}
          {canRecord && (
            <div className="voice__row">
              <button
                ref={recordRef}
                type="button"
                className="btn btn--quiet"
                disabled={disabled}
                onClick={() => void record()}
              >
                Записать голосом
              </button>
              <span className="field__hint">до 10 минут</span>
            </div>
          )}
          <Field
            ref={fileRef}
            className="file-input"
            type="file"
            accept="audio/*"
            label={canRecord ? 'или загрузите аудиофайл' : 'Загрузите аудиофайл'}
            hint="Один файл до 25 МБ"
            error={problem ?? undefined}
            disabled={disabled}
            onChange={pick}
          />
        </>
      )}

      <p className="field__hint">Запись не сохраняется при обновлении страницы</p>
      <p className="visually-hidden" aria-live="polite">
        {recording ? 'Запись идёт' : announcement}
      </p>
    </fieldset>
  )
}
