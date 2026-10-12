import { useMutation } from '@tanstack/react-query'
import { useId, useState } from 'react'
import type { FormEvent } from 'react'

import { replaceCriteria } from '../../api/campaigns'
import type { Campaign } from '../../api/types'
import { ErrorNote } from '../../components/ErrorNote'
import { useCampaignSync } from './useCampaign'

type Row = { key: number; title: string; description: string }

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
  const [addedKey, setAddedKey] = useState<number | null>(null)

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
      setAddedKey(null)
      setRows(rowsOf(saved))
    },
  })

  function change(next: Row[]) {
    setRows(next)
    if (!save.isIdle) save.reset()
  }

  function edit(key: number, patch: Partial<Row>) {
    change(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  }

  function move(index: number, shift: -1 | 1) {
    const row = rows[index]
    if (!row) return
    const next = rows.filter((item) => item !== row)
    next.splice(index + shift, 0, row)
    change(next)
  }

  function add() {
    const row = blankRow()
    setAddedKey(row.key)
    change([...rows, row])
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
                      autoFocus={row.key === addedKey}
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
                    aria-label={`Выше, критерий ${n}`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    Выше
                  </button>
                  <button
                    type="button"
                    className="btn btn--quiet btn--small"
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
                    onClick={() => change(rows.filter((item) => item.key !== row.key))}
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
        <button type="button" className="btn btn--quiet" onClick={add}>
          Добавить критерий
        </button>
      </div>

      <ErrorNote error={save.error} />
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
