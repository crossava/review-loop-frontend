import { useMutation } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'

import { replaceCriteria } from '../../api/campaigns'
import type { Campaign } from '../../api/types'
import { ErrorNote } from '../../components/ErrorNote'
import { useCampaignSync } from './useCampaign'

type Row = { key: number; title: string; description: string }

/** Куда перевести фокус после перестройки списка: элемент строки или кнопка добавления. */
type FocusTarget = { key: number; part: 'title' | 'up' | 'down' } | 'add'

let lastKey = 0
const blankRow = (): Row => ({ key: ++lastKey, title: '', description: '' })

function rowsOf(campaign: Campaign): Row[] {
  const rows = [...campaign.criteria]
    .sort((a, b) => a.position - b.position)
    .map((criterion) => ({
      key: ++lastKey,
      title: criterion.title,
      description: criterion.description ?? '',
    }))
  return rows.length > 0 ? rows : [blankRow()]
}

/** Список критериев черновика: порядок строк — порядок, в котором их увидит проверяющий. */
export function CriteriaEditor({ campaign }: { campaign: Campaign }) {
  const sync = useCampaignSync()
  const id = useId()
  const [rows, setRows] = useState(() => rowsOf(campaign))
  const [dirty, setDirty] = useState(false)
  const addRef = useRef<HTMLButtonElement>(null)
  const focusNext = useRef<FocusTarget | null>(null)

  // Строки переставляются и исчезают вместе с кнопкой, на которой был фокус, —
  // после каждой перестройки ставим его туда, где пользователь продолжит работу.
  useEffect(() => {
    const target = focusNext.current
    if (!target) return
    focusNext.current = null
    if (target === 'add') addRef.current?.focus()
    else document.getElementById(`${id}-${target.key}-${target.part}`)?.focus()
  }, [rows, id])

  const save = useMutation({
    mutationFn: () =>
      replaceCriteria(
        campaign.id,
        rows
          .filter((row) => row.title.trim())
          .map((row) => ({
            title: row.title.trim(),
            description: row.description.trim() || null,
          })),
      ),
    onSuccess: (saved) => {
      sync(saved)
      setRows(rowsOf(saved))
      setDirty(false)
    },
  })

  function change(next: Row[], focus?: FocusTarget) {
    if (focus) focusNext.current = focus
    setRows(next)
    setDirty(true)
    if (!save.isIdle) save.reset()
  }

  function edit(key: number, patch: Partial<Row>) {
    change(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  }

  function move(index: number, shift: -1 | 1) {
    const row = rows[index]
    if (!row) return
    const next = rows.filter((item) => item !== row)
    const moved = index + shift
    next.splice(moved, 0, row)
    // Та же кнопка, если строкой ещё можно двигать в ту же сторону; иначе — встречная.
    const canRepeat = shift === -1 ? moved > 0 : moved < next.length - 1
    const part = (shift === -1) === canRepeat ? 'up' : 'down'
    change(next, { key: row.key, part })
  }

  function remove(index: number) {
    const next = rows.filter((_, position) => position !== index)
    const follower = next[index]
    change(next, follower ? { key: follower.key, part: 'title' } : 'add')
  }

  function add() {
    const row = blankRow()
    change([...rows, row], { key: row.key, part: 'title' })
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <form className="stack" onSubmit={submit} noValidate>
      {rows.length === 0 ? (
        <p className="muted">Критериев нет. Без них проверку не запустить.</p>
      ) : (
        <ol className="criteria">
          {rows.map((row, index) => {
            const n = index + 1
            return (
              <li className="criteria__row" key={row.key}>
                <span className="criteria__n data" aria-hidden="true">
                  {n}
                </span>
                <div className="criteria__fields" role="group" aria-label={`Критерий ${n}`}>
                  <div className="field">
                    <label className="field__label" htmlFor={`${id}-${row.key}-title`}>
                      Критерий
                    </label>
                    <input
                      className="input"
                      id={`${id}-${row.key}-title`}
                      value={row.title}
                      onChange={(event) => edit(row.key, { title: event.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label className="field__label" htmlFor={`${id}-${row.key}-description`}>
                      Пояснение для проверяющего
                    </label>
                    <input
                      className="input"
                      id={`${id}-${row.key}-description`}
                      value={row.description}
                      onChange={(event) => edit(row.key, { description: event.target.value })}
                    />
                  </div>
                </div>
                <div className="criteria__actions">
                  <button
                    type="button"
                    className="btn btn--quiet btn--small"
                    id={`${id}-${row.key}-up`}
                    aria-label={`Выше, критерий ${n}`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    Выше
                  </button>
                  <button
                    type="button"
                    className="btn btn--quiet btn--small"
                    id={`${id}-${row.key}-down`}
                    aria-label={`Ниже, критерий ${n}`}
                    disabled={index === rows.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    Ниже
                  </button>
                  <button
                    type="button"
                    className="btn btn--danger btn--small"
                    aria-label={`Убрать, критерий ${n}`}
                    onClick={() => remove(index)}
                  >
                    Убрать
                  </button>
                </div>
              </li>
            )
          })}
        </ol>
      )}

      <div>
        <button ref={addRef} type="button" className="btn btn--quiet" onClick={add}>
          Добавить критерий
        </button>
      </div>

      <ErrorNote error={save.error} />
      {dirty && (
        <p className="note">
          Есть несохранённые изменения критериев — сохраните их до запуска проверки.
        </p>
      )}
      {save.isSuccess && (
        <p className="note note--ok" role="status">
          Критерии сохранены
        </p>
      )}
      <div className="form__actions">
        <button className="btn" type="submit" disabled={save.isPending}>
          {save.isPending ? 'Сохраняем…' : 'Сохранить критерии'}
        </button>
      </div>
    </form>
  )
}
