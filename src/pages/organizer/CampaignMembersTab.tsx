import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import type { FormEvent, RefObject } from 'react'

import { addMember, fetchMembers, removeMember } from '../../api/campaigns'
import type { Campaign, Member } from '../../api/types'
import { ConfirmButton } from '../../components/ConfirmButton'
import { CopyButton } from '../../components/CopyButton'
import { ErrorNote } from '../../components/ErrorNote'
import { Field } from '../../components/Field'
import { Loading } from '../../components/Loading'
import { Stamp } from '../../components/Stamp'
import { formatDateTime } from '../../lib/format'
import { ROLE_LABELS } from '../../lib/labels'
import { useCampaign } from './useCampaign'

/** Почему приглашать нельзя; `null` — можно. */
function closedReason(campaign: Campaign): string | null {
  if (campaign.status === 'finished') {
    return 'Кампания завершена — новые участники не добавляются.'
  }
  if (campaign.mode === 'p2p' && campaign.status !== 'draft') {
    return 'Проверка запущена: состав участников взаимной проверки зафиксирован.'
  }
  return null
}

function useMembersRefresh(campaignId: string) {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['members', campaignId] })
    void queryClient.invalidateQueries({ queryKey: ['results', campaignId] })
  }
}

export function CampaignMembersTab() {
  const campaign = useCampaign()
  const closed = closedReason(campaign)
  const nameRef = useRef<HTMLInputElement>(null)
  const closedRef = useRef<HTMLParagraphElement>(null)

  return (
    <div className="stack stack--loose">
      {closed ? (
        <p className="note" ref={closedRef} tabIndex={-1}>
          {closed}
        </p>
      ) : (
        <section className="sheet" aria-labelledby="members-invite">
          <h2 id="members-invite">Пригласить проверяющего</h2>
          <InviteForm campaign={campaign} nameRef={nameRef} />
        </section>
      )}
      {/* Удалённая строка уносит с собой кнопку — фокус переводим на то, что останется. */}
      <MembersList
        campaign={campaign}
        canInvite={!closed}
        onRemoved={() => (nameRef.current ?? closedRef.current)?.focus()}
      />
    </div>
  )
}

type InviteFormProps = { campaign: Campaign; nameRef: RefObject<HTMLInputElement | null> }

function InviteForm({ campaign, nameRef }: InviteFormProps) {
  const refresh = useMembersRefresh(campaign.id)
  const [name, setName] = useState('')
  const [missing, setMissing] = useState(false)

  const invite = useMutation({
    mutationFn: () => addMember(campaign.id, name.trim()),
    onSuccess: () => {
      refresh()
      setName('')
      nameRef.current?.focus()
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) {
      setMissing(true)
      nameRef.current?.focus()
      return
    }
    setMissing(false)
    invite.mutate()
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      {campaign.mode === 'p2p' && (
        <p className="note">
          Авторы работ добавляются автоматически на вкладке „Работы“. Здесь можно пригласить
          проверяющего без собственной работы.
        </p>
      )}
      <Field
        ref={nameRef}
        label="Имя"
        name="display_name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={missing && !name.trim() ? 'Введите имя проверяющего' : undefined}
        hint="Проверяющий сможет поправить его при входе по ссылке."
        autoComplete="off"
        required
      />
      <ErrorNote error={invite.error} />
      {invite.isSuccess && (
        <p className="note note--ok" role="status">
          Приглашение для «{invite.data.display_name}» создано — ссылка в таблице ниже
        </p>
      )}
      <div className="form__actions">
        <button className="btn" type="submit" disabled={invite.isPending}>
          {invite.isPending ? 'Создаём…' : 'Создать приглашение'}
        </button>
      </div>
    </form>
  )
}

type MembersListProps = { campaign: Campaign; canInvite: boolean; onRemoved: () => void }

function MembersList({ campaign, canInvite, onRemoved }: MembersListProps) {
  const refresh = useMembersRefresh(campaign.id)
  const members = useQuery({
    queryKey: ['members', campaign.id],
    queryFn: () => fetchMembers(campaign.id),
  })
  const remove = useMutation({
    mutationFn: (member: Member) => removeMember(member.id),
    onSuccess: () => {
      refresh()
      onRemoved()
    },
  })

  if (members.isPending) return <Loading />
  if (!members.data) return <ErrorNote error={members.error} />

  const list = members.data
  if (list.length === 0) {
    return (
      <div className="sheet empty">
        <p>
          {canInvite
            ? 'Участников пока нет. Создайте приглашение и отправьте ссылку проверяющему.'
            : 'В этой кампании нет участников.'}
        </p>
      </div>
    )
  }

  const joined = list.filter((member) => member.joined_at).length
  return (
    <section className="stack" aria-labelledby="members-list">
      <div className="list-head">
        <h2 id="members-list">Участники</h2>
        <p className="data">
          Вошли {joined} из {list.length}
        </p>
      </div>
      <ErrorNote error={remove.error} />
      <div className="sheet sheet--flush table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Участник</th>
              <th scope="col">Роль</th>
              <th scope="col">Приглашение</th>
              <th scope="col">Статус</th>
              <th scope="col">
                <span className="visually-hidden">Действия</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.map((member) => (
              <MemberRow
                key={member.id}
                member={member}
                onRemove={() => remove.mutate(member)}
                removing={remove.isPending && remove.variables?.id === member.id}
              />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

type MemberRowProps = { member: Member; onRemove: () => void; removing: boolean }

function MemberRow({ member, onRemove, removing }: MemberRowProps) {
  const linkRef = useRef<HTMLInputElement>(null)
  const link = `${window.location.origin}/invite/${member.invite_token}`

  return (
    <tr>
      <td className="table__title">{member.display_name}</td>
      <td>{ROLE_LABELS[member.role]}</td>
      <td>
        <div className="invite">
          <input
            ref={linkRef}
            className="input data invite__link"
            aria-label={`Ссылка-приглашение: ${member.display_name}`}
            value={link}
            readOnly
            onFocus={(event) => event.currentTarget.select()}
          />
          <CopyButton text={link} label="Скопировать ссылку" fieldRef={linkRef} />
        </div>
      </td>
      <td>
        {member.joined_at ? (
          <Stamp tone="returned">вошёл {formatDateTime(member.joined_at)}</Stamp>
        ) : (
          <Stamp tone="waiting">приглашён</Stamp>
        )}
      </td>
      <td className="table__actions">
        {!member.joined_at && (
          <ConfirmButton
            label="Удалить"
            confirmLabel="Да, удалить"
            about={member.display_name}
            onConfirm={onRemove}
            pending={removing}
            danger
            small
          />
        )}
      </td>
    </tr>
  )
}
