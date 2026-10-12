import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'

import { createCampaign } from '../../api/campaigns'
import type { CampaignCreate } from '../../api/types'
import { CampaignForm } from './CampaignForm'

export function CampaignCreatePage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const create = useMutation({
    mutationFn: (values: CampaignCreate) => createCampaign(values),
    onSuccess: (campaign) => {
      queryClient.setQueryData(['campaign', campaign.id], campaign)
      void queryClient.invalidateQueries({ queryKey: ['campaigns'] })
      navigate(`/organizer/campaigns/${campaign.id}`)
    },
  })

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Новая кампания</h1>
          <p>Критерии, работы и участников вы добавите на следующем шаге.</p>
        </div>
      </div>
      <div className="sheet">
        <CampaignForm
          submitLabel="Создать кампанию"
          pendingLabel="Создаём…"
          pending={create.isPending}
          error={create.error}
          cancelTo="/organizer"
          onSubmit={(values) => create.mutate(values)}
        />
      </div>
    </>
  )
}
