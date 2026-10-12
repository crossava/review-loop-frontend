import { useMutation, useQuery } from '@tanstack/react-query'
import { Fragment } from 'react'

import { downloadResultsXlsx, fetchResults } from '../../api/campaigns'
import type { Campaign, Criterion, Results, Review, WorkResult } from '../../api/types'
import { AudioPlayer } from '../../components/AudioPlayer'
import { ErrorNote } from '../../components/ErrorNote'
import { Loading } from '../../components/Loading'
import { Stamp, type StampTone } from '../../components/Stamp'
import { saveBlob } from '../../lib/download'
import { formatDateTime, formatNumber, formatShortDateTime } from '../../lib/format'
import { useCampaign } from './useCampaign'

const REFRESH_MS = 15_000

function progressOf(count: number, campaign: Campaign): { label: string; tone: StampTone } {
  if (count === 0) return { label: 'ждёт', tone: 'waiting' }
  // В p2p число отзывов на работу не гарантировано — достаточно одного.
  const needed = campaign.mode === 'expert' ? campaign.n_reviews_per_work : 1
  return count >= needed
    ? { label: 'проверено', tone: 'returned' }
    : { label: 'идёт', tone: 'out' }
}

export function CampaignResultsTab() {
  const campaign = useCampaign()
  const results = useQuery({
    queryKey: ['results', campaign.id],
    queryFn: () => fetchResults(campaign.id),
    refetchInterval: campaign.status === 'active' ? REFRESH_MS : false,
  })
  const xlsx = useMutation({
    mutationFn: () => downloadResultsXlsx(campaign.id),
    onSuccess: ({ blob, fileName }) => saveBlob(blob, fileName ?? 'results.xlsx'),
  })

  if (results.isPending) return <Loading />
  if (!results.data) return <ErrorNote error={results.error} />

  const { summary, works } = results.data
  if (works.length === 0) {
    return (
      <div className="sheet empty">
        <p>Результаты появятся, когда в кампании будут работы и первые отзывы.</p>
      </div>
    )
  }

  return (
    <div className="stack">
      <ul className="summary" aria-label="Ход проверки">
        <li>
          Проверено работ:{' '}
          <span className="data">{`${summary.works_reviewed} из ${summary.works_total}`}</span>
        </li>
        <li>
          Отзывов:{' '}
          <span className="data">{`${summary.reviews_done} из ${summary.reviews_expected}`}</span>
        </li>
        <li>
          В работе: <span className="data">{summary.reviews_in_progress}</span>
        </li>
        <li>
          Вошли:{' '}
          <span className="data">{`${summary.members_joined} из ${summary.members_total}`}</span>{' '}
          участников
        </li>
      </ul>

      <div className="list-head">
        <h2>Таблица результатов</h2>
        <button
          type="button"
          className="btn btn--quiet"
          disabled={xlsx.isPending}
          onClick={() => xlsx.mutate()}
        >
          {xlsx.isPending ? 'Готовим файл…' : 'Скачать xlsx'}
        </button>
      </div>
      <ErrorNote error={xlsx.error} />
      {campaign.status === 'active' && (
        <p className="field__hint">Таблица обновляется сама каждые 15 секунд.</p>
      )}

      <ResultsTable results={results.data} />
    </div>
  )
}

function ResultsTable({ results }: { results: Results }) {
  const { campaign, works } = results
  const criteria = [...campaign.criteria].sort((a, b) => a.position - b.position)
  const columns = criteria.length + 4

  return (
    <div className="sheet sheet--flush table-wrap">
      <table className="table" aria-label="Результаты по работам">
        <thead>
          <tr>
            <th scope="col">Работа</th>
            <th scope="col">Отзывов</th>
            {criteria.map((criterion) => (
              <th scope="col" className="num th--wrap" key={criterion.id}>
                {criterion.title}
              </th>
            ))}
            <th scope="col" className="num">
              Средний балл
            </th>
            <th scope="col" className="num">
              Разброс
            </th>
          </tr>
        </thead>
        <tbody>
          {works.map((item) => (
            <WorkRows
              key={item.work.id}
              item={item}
              campaign={campaign}
              criteria={criteria}
              columns={columns}
            />
          ))}
        </tbody>
      </table>
    </div>
  )
}

type WorkRowsProps = {
  item: WorkResult
  campaign: Campaign
  criteria: Criterion[]
  columns: number
}

function WorkRows({ item, campaign, criteria, columns }: WorkRowsProps) {
  const progress = progressOf(item.reviews_count, campaign)
  const hasReviews = item.reviews.length > 0

  return (
    <Fragment>
      <tr className={hasReviews ? 'table__row--lead' : undefined}>
        <td>
          <span className="table__title">{item.work.title}</span>
          {item.work.author_name && <span className="table__sub">{item.work.author_name}</span>}
          {hasReviews && (
            // Формуляр работы: по штампу на каждый вернувшийся отзыв.
            <ul className="trail" aria-label="Формуляр проверки">
              {item.reviews.map((review) => (
                <li key={review.feedback_id}>
                  <Stamp tone="returned">
                    {`проверено ${formatShortDateTime(review.created_at)}`}
                  </Stamp>{' '}
                  <span>{review.reviewer_name}</span>
                </li>
              ))}
            </ul>
          )}
        </td>
        <td>
          <span className="reviews-count">
            <span className="data">{item.reviews_count}</span>
            <Stamp tone={progress.tone}>{progress.label}</Stamp>
          </span>
        </td>
        {criteria.map((criterion) => (
          <td className="num" key={criterion.id}>
            {formatNumber(item.criteria.find((c) => c.criterion_id === criterion.id)?.mean)}
          </td>
        ))}
        <td className="num num--strong">{formatNumber(item.overall.mean)}</td>
        <td className="num">{formatNumber(item.overall.stddev)}</td>
      </tr>
      {hasReviews && (
        <tr className="table__detail">
          <td colSpan={columns}>
            <details className="reviews">
              <summary>Отзывы ({item.reviews.length})</summary>
              <div className="reviews__list">
                {item.reviews.map((review) => (
                  <ReviewCard key={review.feedback_id} review={review} criteria={criteria} />
                ))}
              </div>
            </details>
          </td>
        </tr>
      )}
    </Fragment>
  )
}

function ReviewCard({ review, criteria }: { review: Review; criteria: Criterion[] }) {
  const titles = new Map(criteria.map((criterion) => [criterion.id, criterion.title]))
  const scores = [...review.scores].sort(
    (a, b) =>
      criteria.findIndex((c) => c.id === a.criterion_id) -
      criteria.findIndex((c) => c.id === b.criterion_id),
  )

  return (
    <article className="review">
      <p className="review__head">
        <strong>{review.reviewer_name}</strong>
        <time className="data" dateTime={review.created_at}>
          {formatDateTime(review.created_at)}
        </time>
      </p>
      <ul className="review__scores">
        {scores.map((score) => (
          <li key={score.criterion_id}>
            <span>{titles.get(score.criterion_id) ?? 'Критерий'}</span>:{' '}
            <span className="data">
              {formatNumber(score.value, Number.isInteger(score.value) ? 0 : 2)}
            </span>
          </li>
        ))}
        <li>
          <span>Средний балл</span>: <strong className="data">{formatNumber(review.average)}</strong>
        </li>
      </ul>
      {review.text && <p className="review__text">{review.text}</p>}
      {review.transcript && (
        <div>
          <p className="field__label">Расшифровка</p>
          <p className="review__text">{review.transcript}</p>
        </div>
      )}
      {review.has_audio && <AudioPlayer feedbackId={review.feedback_id} />}
    </article>
  )
}
