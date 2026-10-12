import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'

import { updateCampaign } from '../../api/campaigns'
import type { Campaign, CampaignCreate, CampaignUpdate } from '../../api/types'
import { CampaignForm } from './CampaignForm'
import { CriteriaEditor } from './CriteriaEditor'
import { useCampaign, useCampaignSync } from './useCampaign'

const FROZEN_AFTER_START = [
  'mode',
  'scale_min',
  'scale_max',
  'n_reviews_per_work',
  'lock_timeout_minutes',
] as const

/** Только то, что организатор действительно изменил. */
function changesOf(campaign: Campaign, values: CampaignCreate, frozen: boolean): CampaignUpdate {
  const changes: CampaignUpdate = {}
  if (values.title !== campaign.title) changes.title = values.title
  if ((values.description ?? null) !== (campaign.description || null)) {
    changes.description = values.description ?? null
  }
  if (frozen) return changes
  for (const key of FROZEN_AFTER_START) {
    if (values[key] !== campaign[key]) Object.assign(changes, { [key]: values[key] })
  }
  return changes
}

export function CampaignSettingsTab() {
  const campaign = useCampaign()
  const sync = useCampaignSync()
  const frozen = campaign.status !== 'draft'
  const [unchanged, setUnchanged] = useState(false)

  const save = useMutation({
    mutationFn: (changes: CampaignUpdate) => updateCampaign(campaign.id, changes),
    onSuccess: sync,
  })

  function submit(values: CampaignCreate) {
    const changes = changesOf(campaign, values, frozen)
    if (Object.keys(changes).length === 0) {
      save.reset()
      setUnchanged(true)
      return
    }
    save.mutate(changes)
  }

  const criteria = [...campaign.criteria].sort((a, b) => a.position - b.position)

  return (
    <div className="stack stack--loose">
      <section className="sheet" aria-labelledby="settings-params">
        <h2 id="settings-params">Параметры</h2>
        <CampaignForm
          key={campaign.id}
          initial={campaign}
          frozen={frozen}
          submitLabel="Сохранить параметры"
          pendingLabel="Сохраняем…"
          pending={save.isPending}
          error={save.error}
          onSubmit={submit}
          onEdit={() => {
            setUnchanged(false)
            if (!save.isIdle) save.reset()
          }}
          notice={
            unchanged ? (
              <p className="note" role="status">
                Изменений нет — сохранять нечего.
              </p>
            ) : save.isSuccess ? (
              <p className="note note--ok" role="status">
                Параметры сохранены
              </p>
            ) : null
          }
        />
      </section>

      <section className="sheet" aria-labelledby="settings-criteria">
        <h2 id="settings-criteria">Критерии оценки</h2>
        {frozen ? (
          <div className="stack">
            <p className="note">Критерии зафиксированы на момент запуска</p>
            <ol className="criteria-list">
              {criteria.map((criterion) => (
                <li key={criterion.id}>
                  <strong>{criterion.title}</strong>
                  {criterion.description && <p className="muted">{criterion.description}</p>}
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <CriteriaEditor key={campaign.id} campaign={campaign} />
        )}
      </section>
    </div>
  )
}
