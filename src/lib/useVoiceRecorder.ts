import { useCallback, useEffect, useRef, useState } from 'react'

export type RecorderStatus = 'idle' | 'recording' | 'unsupported' | 'denied' | 'error'

/** Дольше запись не идёт: останавливается сама. */
export const MAX_RECORDING_SECONDS = 10 * 60

/** Форматы по убыванию предпочтения; берётся первый, который умеет браузер. */
const MIME_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']

type Session = {
  recorder: MediaRecorder
  stream: MediaStream
  chunks: Blob[]
  timer: ReturnType<typeof setInterval>
  mimeType: string
}

function canRecord(): boolean {
  return (
    typeof MediaRecorder !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function'
  )
}

function releaseMicrophone(stream: MediaStream): void {
  for (const track of stream.getTracks()) track.stop()
}

/**
 * Запись голоса с микрофона поверх MediaRecorder.
 * `onAutoStop` получает запись, если она остановилась сама по лимиту длительности.
 */
export function useVoiceRecorder(onAutoStop?: (blob: Blob) => void) {
  const [status, setStatus] = useState<RecorderStatus>(() => (canRecord() ? 'idle' : 'unsupported'))
  const [seconds, setSeconds] = useState(0)
  const session = useRef<Session | null>(null)
  const starting = useRef(false)
  const mounted = useRef(true)
  const autoStop = useRef(onAutoStop)

  useEffect(() => {
    autoStop.current = onAutoStop
  })

  /** Остановить запись и отпустить микрофон; `keep` — собрать ли записанное. */
  const finish = useCallback((keep: boolean): Promise<Blob | null> => {
    const current = session.current
    if (!current) return Promise.resolve(null)
    session.current = null
    clearInterval(current.timer)
    return new Promise((resolve) => {
      const done = () => {
        releaseMicrophone(current.stream)
        const blob = keep ? new Blob(current.chunks, { type: current.mimeType }) : null
        resolve(blob && blob.size > 0 ? blob : null)
      }
      if (current.recorder.state === 'inactive') {
        done()
        return
      }
      // Последний кусок записи браузер отдаёт перед событием stop.
      current.recorder.onstop = done
      current.recorder.stop()
    })
  }, [])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      void finish(false)
    }
  }, [finish])

  const reset = useCallback(() => {
    if (!mounted.current) return
    setStatus('idle')
    setSeconds(0)
  }, [])

  const start = useCallback(async (): Promise<void> => {
    if (!canRecord()) {
      setStatus('unsupported')
      return
    }
    if (session.current || starting.current) return
    starting.current = true
    let stream: MediaStream | null = null
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!mounted.current) {
        releaseMicrophone(stream)
        return
      }
      const mimeType = MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type))
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      const chunks: Blob[] = []
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data)
      }
      // Запись оборвалась сама (сбой, микрофон отключили, доступ отозвали): записанное не теряем.
      const interrupted = () => {
        if (session.current?.recorder !== recorder) return
        void finish(true).then((blob) => {
          if (!mounted.current) return
          if (blob) {
            reset()
            autoStop.current?.(blob)
          } else {
            setSeconds(0)
            setStatus('error')
          }
        })
      }
      recorder.onerror = interrupted
      for (const track of stream.getTracks()) track.addEventListener('ended', interrupted)
      recorder.start()

      const startedAt = Date.now()
      const timer = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000)
        if (elapsed < MAX_RECORDING_SECONDS) {
          setSeconds(elapsed)
          return
        }
        void finish(true).then((blob) => {
          reset()
          if (blob && mounted.current) autoStop.current?.(blob)
        })
      }, 1000)
      session.current = {
        recorder,
        stream,
        chunks,
        timer,
        mimeType: recorder.mimeType || mimeType || 'audio/webm',
      }
      setSeconds(0)
      setStatus('recording')
    } catch (error) {
      if (stream) releaseMicrophone(stream)
      const name = (error as { name?: string } | null)?.name
      if (mounted.current) {
        setStatus(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'error')
      }
    } finally {
      starting.current = false
    }
  }, [finish, reset])

  const stop = useCallback(async (): Promise<Blob | null> => {
    // Без идущей записи статус не трогаем: «нет доступа» должно остаться на экране.
    if (!session.current) return null
    const blob = await finish(true)
    reset()
    return blob
  }, [finish, reset])

  const cancel = useCallback((): void => {
    if (!session.current) return
    void finish(false)
    reset()
  }, [finish, reset])

  return { status, seconds, start, stop, cancel }
}
