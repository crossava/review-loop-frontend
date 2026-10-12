import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { useOutletContext } from 'react-router-dom'

import type { Campaign } from '../../api/types'

/** Кампания, загруженная `CampaignLayout`, — для вкладок внутри него. */
export function useCampaign(): Campaign {
  return useOutletContext<Campaign>()
}

/** После правки кампании: сразу показать ответ сервера и перечитать её и список. */
export function useCampaignSync(): (campaign: Campaign) => void {
  const queryClient = useQueryClient()
  return useCallback(
    (campaign: Campaign) => {
      queryClient.setQueryData(['campaign', campaign.id], campaign)
      void queryClient.invalidateQueries({ queryKey: ['campaign', campaign.id] })
      void queryClient.invalidateQueries({ queryKey: ['campaigns'] })
    },
    [queryClient],
  )
}
