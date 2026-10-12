import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { acceptInvite, fetchInvite } from '../api/auth'
import type { Invite } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { ErrorNote } from '../components/ErrorNote'
import { Field } from '../components/Field'
import { Gate } from '../components/Gate'

const MODE_LABELS: Record<Invite['campaign_mode'], string> = {
  expert: 'экспертная проверка',
  p2p: 'взаимная проверка (peer-to-peer)',
}

function AcceptForm({ token, invite }: { token: string; invite: Invite }) {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState(invite.display_name)

  const accept = useMutation({
    mutationFn: () => acceptInvite(token, invite.joined ? undefined : name),
    onSuccess: (accepted) => {
      signIn({ token: accepted.access_token, reviewer: accepted.reviewer })
      navigate(`/review/${accepted.campaign_id}`, { replace: true })
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    accept.mutate()
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      <div>
        <p className="muted">Вас пригласили проверять работы</p>
        <h2>{invite.campaign_title}</h2>
        <p className="muted">Режим: {MODE_LABELS[invite.campaign_mode]}.</p>
      </div>
      {invite.campaign_status === 'draft' && (
        <p className="note">
          Проверка ещё не началась. Войти можно уже сейчас — работы появятся после запуска.
        </p>
      )}
      {invite.campaign_status === 'finished' && (
        <p className="note">Проверка завершена — новые работы не выдаются.</p>
      )}
      {!invite.joined && (
        <Field
          label="Как вас представить"
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="name"
          maxLength={200}
          hint="Имя увидит организатор рядом с вашими отзывами."
        />
      )}
      <ErrorNote error={accept.error} />
      <div className="form__actions">
        <button className="btn" type="submit" disabled={accept.isPending}>
          {accept.isPending
            ? 'Входим…'
            : invite.joined
              ? 'Продолжить проверку'
              : 'Войти и начать проверку'}
        </button>
      </div>
      <p className="field__hint">
        Эта ссылка — ваш личный вход. Сохраните её, чтобы вернуться, и никому не передавайте.
      </p>
    </form>
  )
}

export function InvitePage() {
  const { token = '' } = useParams()
  const invite = useQuery({ queryKey: ['invite', token], queryFn: () => fetchInvite(token) })

  return (
    <Gate>
      {invite.isPending && <p className="muted">Проверяем приглашение…</p>}
      {invite.isError && (
        <div className="form">
          <h2>Приглашение не открылось</h2>
          <ErrorNote error={invite.error} />
          <p className="muted">
            Проверьте, что ссылка скопирована целиком, или попросите организатора прислать её
            заново.
          </p>
          <p>
            <Link to="/">На главную</Link>
          </p>
        </div>
      )}
      {invite.data && <AcceptForm token={token} invite={invite.data} />}
    </Gate>
  )
}
