import { useQuery } from '@tanstack/react-query'

import { fetchMyCampaigns } from '../../api/auth'
import { ErrorNote } from '../../components/ErrorNote'

export function ReviewHome() {
  const campaigns = useQuery({ queryKey: ['my-campaigns'], queryFn: fetchMyCampaigns })

  return (
    <>
      <div className="page-head">
        <h1>Мои проверки</h1>
      </div>
      <ErrorNote error={campaigns.error} />
      {campaigns.data?.length === 0 && (
        <div className="sheet empty">
          <h2>Назначенных проверок нет</h2>
          <p>Они появятся здесь, когда вы откроете ссылку-приглашение от организатора.</p>
        </div>
      )}
    </>
  )
}
