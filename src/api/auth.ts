import { api } from './client'
import type { Invite, InviteAccepted, MyCampaign, Reviewer, Token } from './types'

export const loginOrganizer = (name: string, secret: string) =>
  api.post<Token>('/api/auth/organizer', { name, secret })

export const fetchMe = () => api.get<Reviewer>('/api/auth/me')

export const fetchInvite = (token: string) =>
  api.get<Invite>(`/api/invites/${encodeURIComponent(token)}`)

export const acceptInvite = (token: string, displayName?: string) =>
  api.post<InviteAccepted>(`/api/invites/${encodeURIComponent(token)}/accept`, {
    display_name: displayName?.trim() || null,
  })

export const fetchMyCampaigns = () => api.get<MyCampaign[]>('/api/my/campaigns')
