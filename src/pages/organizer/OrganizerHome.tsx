import { useQuery } from '@tanstack/react-query'

import { fetchCampaigns } from '../../api/campaigns'
import { ErrorNote } from '../../components/ErrorNote'

export function OrganizerHome() {
  const campaigns = useQuery({ queryKey: ['campaigns'], queryFn: fetchCampaigns })

  return (
    <>
      <div className="page-head">
        <h1>Кампании</h1>
      </div>
      <ErrorNote error={campaigns.error} />
      {campaigns.data?.length === 0 && (
        <div className="sheet empty">
          <h2>Пока ни одной проверки</h2>
          <p>Кампания — это один запуск проверки: работы, критерии и проверяющие.</p>
        </div>
      )}
    </>
  )
}
