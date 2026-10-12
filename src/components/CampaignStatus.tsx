import type { CampaignStatus as Status } from '../api/types'
import { Stamp, type StampTone } from './Stamp'

const STATUS: Record<Status, { label: string; tone: StampTone }> = {
  draft: { label: 'черновик', tone: 'neutral' },
  active: { label: 'идёт проверка', tone: 'out' },
  finished: { label: 'завершена', tone: 'returned' },
}

export function CampaignStatus({ status }: { status: Status }) {
  const { label, tone } = STATUS[status]
  return <Stamp tone={tone}>{label}</Stamp>
}
