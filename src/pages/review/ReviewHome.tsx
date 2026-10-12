import { useQuery } from '@tanstack/react-query'
import { Link, Navigate } from 'react-router-dom'

import { fetchMyCampaigns } from '../../api/auth'
import { CampaignStatus } from '../../components/CampaignStatus'
import { ErrorNote } from '../../components/ErrorNote'
import { Loading } from '../../components/Loading'
import { MODE_LABELS } from '../../lib/labels'

export function ReviewHome() {
  const campaigns = useQuery({ queryKey: ['my-campaigns'], queryFn: fetchMyCampaigns })
  const list = campaigns.data

  // Единственная идущая проверка — сразу рабочее место, без лишнего шага через список.
  const only = list?.length === 1 ? list[0]?.campaign : undefined
  if (only?.status === 'active') {
    return <Navigate to={`/review/${only.id}`} replace />
  }

  return (
    <>
      <div className="page-head">
        <h1>Мои проверки</h1>
      </div>
      {campaigns.isPending && <Loading />}
      <ErrorNote error={campaigns.error} />
      {list?.length === 0 && (
        <div className="sheet empty">
          <h2>Назначенных проверок нет</h2>
          <p>Они появятся здесь, когда вы откроете ссылку-приглашение от организатора.</p>
        </div>
      )}
      {list && list.length > 0 && (
        <div className="sheet sheet--flush table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Проверка</th>
                <th scope="col">Режим</th>
                <th scope="col">Статус</th>
                <th scope="col" className="num">
                  Проверено мной
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map(({ campaign, done_count }) => (
                <tr key={campaign.id}>
                  <td>
                    <Link className="table__title" to={`/review/${campaign.id}`}>
                      {campaign.title}
                    </Link>
                  </td>
                  <td>{MODE_LABELS[campaign.mode]}</td>
                  <td>
                    <CampaignStatus status={campaign.status} />
                  </td>
                  <td className="num">{done_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
