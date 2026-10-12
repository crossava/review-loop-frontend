import { messageOf } from '../api/errors'

/** Сообщение об ошибке запроса. Ничего не рисует, если ошибки нет. */
export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null
  return (
    <p className="note note--error" role="alert">
      {messageOf(error)}
    </p>
  )
}
