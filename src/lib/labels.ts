import type { CampaignMode, Role } from '../api/types'

export const MODE_LABELS: Record<CampaignMode, string> = {
  expert: 'Экспертная проверка',
  p2p: 'Взаимная проверка (peer-to-peer)',
}

export const ROLE_LABELS: Record<Role, string> = {
  organizer: 'организатор',
  expert: 'эксперт',
  student: 'студент',
}
