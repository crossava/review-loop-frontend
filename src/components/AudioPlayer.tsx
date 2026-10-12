import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

import { downloadFeedbackAudio } from '../api/campaigns'
import { ErrorNote } from './ErrorNote'

/** Голосовой отзыв: запись загружается по требованию и проигрывается на месте. */
export function AudioPlayer({ feedbackId }: { feedbackId: string }) {
  const [src, setSrc] = useState<string | null>(null)
  const objectUrl = useRef<string | null>(null)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
      objectUrl.current = null
    }
  }, [])

  const load = useMutation({
    mutationFn: () => downloadFeedbackAudio(feedbackId),
    onSuccess: ({ blob }) => {
      if (!mounted.current) return
      const url = URL.createObjectURL(blob)
      objectUrl.current = url
      setSrc(url)
    },
  })

  if (src) {
    return <audio className="audio" controls autoPlay src={src} aria-label="Запись отзыва" />
  }

  return (
    <div className="stack">
      <div>
        <button
          type="button"
          className="btn btn--quiet btn--small"
          disabled={load.isPending}
          onClick={() => load.mutate()}
        >
          {load.isPending ? 'Загружаем запись…' : 'Прослушать запись'}
        </button>
      </div>
      <ErrorNote error={load.error} />
    </div>
  )
}
