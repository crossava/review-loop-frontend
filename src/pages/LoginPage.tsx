import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'

import { loginOrganizer } from '../api/auth'
import { useAuth } from '../auth/AuthContext'
import { homePath } from '../auth/session'
import { ErrorNote } from '../components/ErrorNote'
import { Field } from '../components/Field'
import { Gate } from '../components/Gate'

export function LoginPage() {
  const { session, signIn } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [secret, setSecret] = useState('')
  const [incomplete, setIncomplete] = useState(false)

  const login = useMutation({
    mutationFn: () => loginOrganizer(name.trim(), secret),
    onSuccess: (token) => {
      signIn({ token: token.access_token, reviewer: token.reviewer })
      navigate('/organizer', { replace: true })
    },
  })

  if (session) return <Navigate to={homePath(session.reviewer.role)} replace />

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const missing = !name.trim() ? 'name' : !secret ? 'secret' : null
    if (missing) {
      setIncomplete(true)
      event.currentTarget.querySelector<HTMLInputElement>(`[name="${missing}"]`)?.focus()
      return
    }
    setIncomplete(false)
    login.mutate()
  }

  return (
    <Gate>
      <form className="form" onSubmit={submit} noValidate>
        <div>
          <h2>Вход организатора</h2>
          <p className="muted">Создайте проверку, раздайте приглашения и получите таблицу.</p>
        </div>
        <Field
          label="Ваше имя"
          name="name"
          aria-invalid={incomplete && !name.trim()}
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="name"
          required
          hint="Так вас увидят в списке кампаний. Под одним именем — один кабинет."
        />
        <Field
          label="Секрет организатора"
          name="secret"
          aria-invalid={incomplete && !secret}
          type="password"
          value={secret}
          onChange={(event) => setSecret(event.target.value)}
          autoComplete="current-password"
          required
        />
        {incomplete && (!name.trim() || !secret) ? (
          <p className="note note--error" role="alert">
            Введите имя и секрет организатора.
          </p>
        ) : (
          <ErrorNote error={login.error} />
        )}
        <div className="form__actions">
          <button className="btn" type="submit" disabled={login.isPending}>
            {login.isPending ? 'Входим…' : 'Войти'}
          </button>
        </div>
        <p className="note">
          Проверяете работы? Откройте персональную ссылку из приглашения — отдельный вход не нужен.
        </p>
      </form>
    </Gate>
  )
}
