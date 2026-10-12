import { api } from './client'
import type {
  Campaign,
  CampaignCreate,
  CampaignUpdate,
  CriterionInput,
  Member,
  Results,
  Work,
  WorkCreate,
} from './types'

export const fetchCampaigns = () => api.get<Campaign[]>('/api/campaigns')
export const fetchCampaign = (id: string) => api.get<Campaign>(`/api/campaigns/${id}`)
export const createCampaign = (body: CampaignCreate) => api.post<Campaign>('/api/campaigns', body)
export const updateCampaign = (id: string, body: CampaignUpdate) =>
  api.patch<Campaign>(`/api/campaigns/${id}`, body)
export const deleteCampaign = (id: string) => api.delete(`/api/campaigns/${id}`)
export const replaceCriteria = (id: string, criteria: CriterionInput[]) =>
  api.put<Campaign>(`/api/campaigns/${id}/criteria`, { criteria })
export const startCampaign = (id: string) => api.post<Campaign>(`/api/campaigns/${id}/start`)
export const finishCampaign = (id: string) => api.post<Campaign>(`/api/campaigns/${id}/finish`)

export const fetchMembers = (campaignId: string) =>
  api.get<Member[]>(`/api/campaigns/${campaignId}/members`)
export const addMember = (campaignId: string, displayName: string) =>
  api.post<Member>(`/api/campaigns/${campaignId}/members`, { display_name: displayName })
export const removeMember = (memberId: string) => api.delete(`/api/members/${memberId}`)

export const fetchWorks = (campaignId: string) =>
  api.get<Work[]>(`/api/campaigns/${campaignId}/works`)
export const addUrlWork = (campaignId: string, body: WorkCreate) =>
  api.post<Work>(`/api/campaigns/${campaignId}/works`, body)

export function uploadFileWork(
  campaignId: string,
  fields: { title: string; authorName?: string; file: File },
) {
  const form = new FormData()
  form.set('title', fields.title)
  if (fields.authorName) form.set('author_name', fields.authorName)
  form.set('file', fields.file)
  return api.postForm<Work>(`/api/campaigns/${campaignId}/works/upload`, form)
}

export const deleteWork = (workId: string) => api.delete(`/api/works/${workId}`)
export const downloadWorkFile = (workId: string) => api.download(`/api/works/${workId}/file`)

export const fetchResults = (campaignId: string) =>
  api.get<Results>(`/api/campaigns/${campaignId}/results`)
export const downloadResultsXlsx = (campaignId: string) =>
  api.download(`/api/campaigns/${campaignId}/results.xlsx`)
export const downloadFeedbackAudio = (feedbackId: string) =>
  api.download(`/api/feedback/${feedbackId}/audio`)
