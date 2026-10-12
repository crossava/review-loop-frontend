import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom'

import { deleteCampaign, fetchCampaign, finishCampaign, startCampaign } from '../../api/campaigns'
import { isStatus } from '../../api/errors'
import type { Campaign } from '../../api/types'
import { CampaignStatus } from '../../components/CampaignStatus'
import { ConfirmButton } from '../../components/ConfirmButton'
import { ErrorNote } from '../../components/ErrorNote'
import { Loading } from '../../components/Loading'
import { formatDateTime } from '../../lib/format'
import { MODE_LABELS } from '../../lib/labels'
import { useCampaignSync } from './useCampaign'

const TABS = [
  { to: '', label: 'Настройки и критерии' },
  { to: '/works', label: 'Работы' },
  { to: '/members', label: 'Участники' },
  { to: '/results', label: 'Результаты' },
]

export function CampaignLayout() {
  const { campaignId = '' } = useParams()
  const campaign = useQuery({
    queryKey: ['campaign', campaignId],
    queryFn: () => fetchCampaign(campaignId),
  })

  // На узком экране вкладки прокручиваются вбок: текущая не должна остаться за краем.
  const tabsRef = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  const loaded = campaign.data !== undefined
  useEffect(() => {
    const current = tabsRef.current?.querySelector<HTMLElement>('[aria-current="page"]')
    // В старых браузерах и в jsdom метода может не быть.
    if (typeof current?.scrollIntoView === 'function') {
      current.scrollIntoView({ inline: 'nearest', block: 'nearest' })
    }
  }, [pathname, loaded])

  if (campaign.isPending) return <Loading />

  if (!campaign.data) {
    if (isStatus(campaign.error, 404)) {
      return (
        <div className="sheet empty">
          <h1>Кампания не найдена</h1>
          <p>Возможно, она удалена или ссылка ведёт в чужой кабинет.</p>
          <Link className="btn" to="/organizer">
            К списку кампаний
          </Link>
        </div>
      )
    }
    return (
      <div className="stack">
        <ErrorNote error={campaign.error} />
        <p>
          <Link to="/organizer">К списку кампаний</Link>
        </p>
      </div>
    )
  }

  const base = `/organizer/campaigns/${campaignId}`
  return (
    <>
      <CampaignHead campaign={campaign.data} />
      <nav ref={tabsRef} className="tabs" aria-label="Разделы кампании">
        {TABS.map((tab) => (
          <NavLink key={tab.to} to={`${base}${tab.to}`} end>
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <Outlet context={campaign.data} />
    </>
  )
}

function CampaignHead({ campaign }: { campaign: Campaign }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const sync = useCampaignSync()
  const titleRef = useRef<HTMLHeadingElement>(null)

  // Запуск и завершение меняют очередь и итоги — перечитываем и их.
  function afterTransition(next: Campaign) {
    sync(next)
    for (const key of ['works', 'members', 'results']) {
      void queryClient.invalidateQueries({ queryKey: [key, next.id] })
    }
  }

  const start = useMutation({
    mutationFn: () => startCampaign(campaign.id),
    onSuccess: afterTransition,
  })
  const finish = useMutation({
    mutationFn: () => finishCampaign(campaign.id),
    onSuccess: (next) => {
      afterTransition(next)
      // Кнопка завершения исчезает вместе с фокусом — возвращаем его на заголовок кампании.
      titleRef.current?.focus()
    },
  })
  const remove = useMutation({
    mutationFn: () => deleteCampaign(campaign.id),
    onSuccess: () => {
      navigate('/organizer')
      void queryClient.invalidateQueries({ queryKey: ['campaigns'] })
    },
  })

  return (
    <section className="campaign-head" aria-label="Кампания">
      <div className="campaign-head__main">
        <h1 ref={titleRef} tabIndex={-1}>
          {campaign.title}
        </h1>
        <p className="campaign-head__meta">
          <CampaignStatus status={campaign.status} />
          <span>{MODE_LABELS[campaign.mode]}</span>
          {campaign.status === 'active' && campaign.started_at && (
            <span>
              запущена{' '}
              <time className="data" dateTime={campaign.started_at}>
                {formatDateTime(campaign.started_at)}
              </time>
            </span>
          )}
          {campaign.status === 'finished' && campaign.finished_at && (
            <span>
              завершена{' '}
              <time className="data" dateTime={campaign.finished_at}>
                {formatDateTime(campaign.finished_at)}
              </time>
            </span>
          )}
        </p>
        {campaign.description && <p className="campaign-head__about">{campaign.description}</p>}
      </div>

      {campaign.status === 'draft' && (
        <div className="campaign-head__actions">
          <div className="row">
            <button
              type="button"
              className="btn"
              disabled={start.isPending}
              aria-describedby="start-requirements"
              onClick={() => start.mutate()}
            >
              {start.isPending ? 'Запускаем…' : 'Запустить проверку'}
            </button>
            <ConfirmButton
              label="Удалить кампанию"
              confirmLabel="Да, удалить"
              onConfirm={() => remove.mutate()}
              pending={remove.isPending}
              danger
            />
          </div>
          <div className="requirements" id="start-requirements">
            <p>Для запуска нужны:</p>
            <ul>
              <li>хотя бы один критерий оценки;</li>
              {campaign.mode === 'expert' ? (
                <li>хотя бы одна работа.</li>
              ) : (
                <>
                  <li>у каждой работы указан автор;</li>
                  <li>работ больше, чем проверок на одного студента.</li>
                </>
              )}
            </ul>
          </div>
          <ErrorNote error={start.error ?? remove.error} />
        </div>
      )}

      {campaign.status === 'active' && (
        <div className="campaign-head__actions">
          <div className="row">
            <ConfirmButton
              label="Завершить проверку"
              confirmLabel="Да, завершить"
              onConfirm={() => finish.mutate()}
              pending={finish.isPending}
            />
          </div>
          <p className="requirements">После завершения новые работы не выдаются</p>
          <ErrorNote error={finish.error} />
        </div>
      )}
    </section>
  )
}
