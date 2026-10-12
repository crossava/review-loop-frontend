import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

import { fetchCampaigns } from '../../api/campaigns'
import { CampaignStatus } from '../../components/CampaignStatus'
import { ErrorNote } from '../../components/ErrorNote'
import { Loading } from '../../components/Loading'
import { formatDateTime } from '../../lib/format'
import { MODE_LABELS } from '../../lib/labels'

export function OrganizerHome() {
  const campaigns = useQuery({ queryKey: ['campaigns'], queryFn: fetchCampaigns })
  const list = campaigns.data

  return (
    <>
      <div className="page-head">
        <h1>Кампании</h1>
        {list && list.length > 0 && (
          <Link className="btn" to="/organizer/new">
            Новая кампания
          </Link>
        )}
      </div>
      {campaigns.isPending && <Loading />}
      <ErrorNote error={campaigns.error} />
      {list?.length === 0 && (
        <div className="sheet empty">
          <h2>Пока ни одной проверки</h2>
          <p>Кампания — это один запуск проверки: работы, критерии и проверяющие.</p>
          <Link className="btn" to="/organizer/new">
            Новая кампания
          </Link>
        </div>
      )}
      {list && list.length > 0 && (
        <div className="sheet sheet--flush table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Название</th>
                <th scope="col">Режим</th>
                <th scope="col">Статус</th>
                <th scope="col">Создана</th>
              </tr>
            </thead>
            <tbody>
              {list.map((campaign) => (
                <tr key={campaign.id}>
                  <td>
                    <Link className="table__title" to={`/organizer/campaigns/${campaign.id}`}>
                      {campaign.title}
                    </Link>
                  </td>
                  <td>{MODE_LABELS[campaign.mode]}</td>
                  <td>
                    <CampaignStatus status={campaign.status} />
                  </td>
                  <td className="data nowrap">{formatDateTime(campaign.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
