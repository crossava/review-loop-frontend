import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useRef, useState } from 'react'
import type { FormEvent, RefObject } from 'react'

import {
  addUrlWork,
  deleteWork,
  downloadWorkFile,
  fetchWorks,
  uploadFileWork,
} from '../../api/campaigns'
import type { Campaign, Work } from '../../api/types'
import { ConfirmButton } from '../../components/ConfirmButton'
import { ErrorNote } from '../../components/ErrorNote'
import { Field } from '../../components/Field'
import { Loading } from '../../components/Loading'
import { saveBlob } from '../../lib/download'
import { formatDateTime, plural } from '../../lib/format'
import { useCampaign } from './useCampaign'

type Kind = 'url' | 'file'
type ErrorKey = 'title' | 'author' | 'url' | 'file'
type Errors = Partial<Record<ErrorKey, string>>

/** Почему добавлять работы нельзя; `null` — можно. */
function closedReason(campaign: Campaign): string | null {
  if (campaign.status === 'finished') return 'Кампания завершена — новые работы не принимаются.'
  if (campaign.mode === 'p2p' && campaign.status !== 'draft') {
    return 'Проверка запущена: работы уже распределены между студентами, добавить новые нельзя.'
  }
  return null
}

function useWorksRefresh(campaign: Campaign) {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['works', campaign.id] })
    void queryClient.invalidateQueries({ queryKey: ['results', campaign.id] })
    // В p2p автор работы становится участником.
    if (campaign.mode === 'p2p') {
      void queryClient.invalidateQueries({ queryKey: ['members', campaign.id] })
    }
  }
}

export function CampaignWorksTab() {
  const campaign = useCampaign()
  const closed = closedReason(campaign)
  const titleRef = useRef<HTMLInputElement>(null)

  return (
    <div className="stack stack--loose">
      {closed ? (
        <p className="note">{closed}</p>
      ) : (
        <section className="sheet" aria-labelledby="works-add">
          <h2 id="works-add">Добавить работу</h2>
          <AddWorkForm campaign={campaign} titleRef={titleRef} />
        </section>
      )}
      {/* Удалённая строка уносит с собой кнопку — фокус переводим в форму, а не теряем. */}
      <WorksList
        campaign={campaign}
        canAdd={!closed}
        onRemoved={() => titleRef.current?.focus()}
      />
    </div>
  )
}

type AddWorkFormProps = { campaign: Campaign; titleRef: RefObject<HTMLInputElement | null> }

function AddWorkForm({ campaign, titleRef }: AddWorkFormProps) {
  const id = useId()
  const refresh = useWorksRefresh(campaign)
  const authorRequired = campaign.mode === 'p2p'
  const [kind, setKind] = useState<Kind>('url')
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [url, setUrl] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [errors, setErrors] = useState<Errors>({})
  const fileRef = useRef<HTMLInputElement>(null)

  const add = useMutation({
    mutationFn: (): Promise<Work> => {
      const authorName = author.trim()
      if (kind === 'file' && file) {
        return uploadFileWork(campaign.id, {
          title: title.trim(),
          authorName: authorName || undefined,
          file,
        })
      }
      return addUrlWork(campaign.id, {
        title: title.trim(),
        url: url.trim(),
        author_name: authorName || null,
      })
    },
    onSuccess: () => {
      refresh()
      setTitle('')
      setAuthor('')
      setUrl('')
      setFile(null)
      if (fileRef.current) fileRef.current.value = ''
      titleRef.current?.focus()
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const found: Errors = {}
    if (!title.trim()) found.title = 'Введите название работы'
    if (authorRequired && !author.trim()) found.author = 'Укажите автора работы'
    if (kind === 'url' && !url.trim()) found.url = 'Вставьте ссылку на работу'
    if (kind === 'file' && !file) found.file = 'Выберите файл'
    setErrors(found)

    const first = (['title', 'author', 'url', 'file'] as const).find((key) => found[key])
    if (first) {
      event.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
      return
    }
    add.mutate()
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      <fieldset className="fieldset">
        <legend className="field__label">Как передать работу</legend>
        <div className="choices-inline">
          {(['url', 'file'] as const).map((value) => (
            <div className="choice" key={value}>
              <input
                type="radio"
                id={`${id}-kind-${value}`}
                name="kind"
                value={value}
                checked={kind === value}
                onChange={() => {
                  // Поле файла при переключении исчезает — вместе с ним сбрасываем и выбор,
                  // иначе невидимый файл уйдёт на сервер.
                  setKind(value)
                  setFile(null)
                  setErrors(({ title: titleError, author: authorError }) => ({
                    title: titleError,
                    author: authorError,
                  }))
                }}
              />
              <label htmlFor={`${id}-kind-${value}`}>{value === 'url' ? 'Ссылка' : 'Файл'}</label>
            </div>
          ))}
        </div>
      </fieldset>

      <Field
        ref={titleRef}
        label="Название работы"
        name="title"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        error={errors.title}
        required
      />
      <Field
        label="Автор"
        name="author"
        value={author}
        onChange={(event) => setAuthor(event.target.value)}
        error={errors.author}
        required={authorRequired}
        hint={
          authorRequired
            ? 'Автору будет создано приглашение — он получит чужие работы на проверку'
            : 'Необязательно'
        }
      />

      {kind === 'url' ? (
        <Field
          key="url"
          label="Ссылка на работу"
          name="url"
          type="url"
          inputMode="url"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          error={errors.url}
          hint="Например, документ Google Docs с доступом по ссылке"
          required
        />
      ) : (
        <Field
          key="file"
          ref={fileRef}
          className="file-input"
          label="Файл работы"
          name="file"
          type="file"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          error={errors.file}
          hint="Один файл размером до 25 МБ"
          required
        />
      )}

      <ErrorNote error={add.error} />
      {add.isSuccess && (
        <p className="note note--ok" role="status">
          Работа «{add.data.title}» добавлена
        </p>
      )}
      <div className="form__actions">
        <button className="btn" type="submit" disabled={add.isPending}>
          {add.isPending ? 'Добавляем…' : 'Добавить работу'}
        </button>
      </div>
    </form>
  )
}

type WorksListProps = { campaign: Campaign; canAdd: boolean; onRemoved: () => void }

function WorksList({ campaign, canAdd, onRemoved }: WorksListProps) {
  const refresh = useWorksRefresh(campaign)
  const works = useQuery({
    queryKey: ['works', campaign.id],
    queryFn: () => fetchWorks(campaign.id),
  })
  const canDelete = campaign.status === 'draft'

  const download = useMutation({
    mutationFn: (work: Work) => downloadWorkFile(work.id),
    onSuccess: ({ blob, fileName }, work) =>
      saveBlob(blob, fileName ?? work.file_name ?? 'work'),
  })
  const remove = useMutation({
    mutationFn: (work: Work) => deleteWork(work.id),
    onSuccess: () => {
      refresh()
      onRemoved()
    },
  })

  if (works.isPending) return <Loading />
  if (!works.data) return <ErrorNote error={works.error} />

  const list = works.data
  if (list.length === 0) {
    return (
      <div className="sheet empty">
        <p>
          {canAdd
            ? 'Работ пока нет. Добавьте первую — ссылкой или файлом.'
            : 'В этой кампании нет работ.'}
        </p>
      </div>
    )
  }

  return (
    <section className="stack" aria-labelledby="works-list">
      <div className="list-head">
        <h2 id="works-list">Список работ</h2>
        <p className="data">
          {list.length} {plural(list.length, ['работа', 'работы', 'работ'])}
        </p>
      </div>
      <ErrorNote error={download.error ?? remove.error} />
      <div className="sheet sheet--flush table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Работа</th>
              <th scope="col">Автор</th>
              <th scope="col">Материал</th>
              <th scope="col">Добавлена</th>
              {canDelete && (
                <th scope="col">
                  <span className="visually-hidden">Действия</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {list.map((work) => (
              <tr key={work.id}>
                <td className="table__title">{work.title}</td>
                <td>{work.author_name ?? '—'}</td>
                <td>
                  {work.kind === 'url' && work.url ? (
                    <a href={work.url} target="_blank" rel="noreferrer">
                      Открыть ссылку
                    </a>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--quiet btn--small btn--wrap"
                      disabled={download.isPending && download.variables?.id === work.id}
                      onClick={() => download.mutate(work)}
                    >
                      Скачать {work.file_name ?? 'файл'}
                    </button>
                  )}
                </td>
                <td className="data nowrap">{formatDateTime(work.created_at)}</td>
                {canDelete && (
                  <td className="table__actions">
                    <ConfirmButton
                      label="Удалить"
                      confirmLabel="Да, удалить"
                      about={work.title}
                      onConfirm={() => remove.mutate(work)}
                      pending={remove.isPending && remove.variables?.id === work.id}
                      danger
                      small
                    />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
