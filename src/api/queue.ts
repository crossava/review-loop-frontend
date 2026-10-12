import { api } from './client'
import type { Assignment, Feedback, QueueState } from './types'

export const fetchQueueState = (campaignId: string) =>
  api.get<QueueState>(`/api/campaigns/${campaignId}/queue`)

export const claimNext = (campaignId: string) =>
  api.post<Assignment>(`/api/campaigns/${campaignId}/queue/next`)

export const releaseAssignment = (assignmentId: string) =>
  api.post<void>(`/api/assignments/${assignmentId}/release`)

export type FeedbackDraft = {
  scores: Record<string, number>
  text: string
  audio: Blob | null
  audioName?: string
}

export function submitFeedback(assignmentId: string, draft: FeedbackDraft) {
  const form = new FormData()
  form.set(
    'scores',
    JSON.stringify(
      Object.entries(draft.scores).map(([criterion_id, value]) => ({ criterion_id, value })),
    ),
  )
  if (draft.text.trim()) form.set('text', draft.text.trim())
  if (draft.audio) form.set('audio', draft.audio, draft.audioName ?? 'voice.webm')
  return api.postForm<Feedback>(`/api/assignments/${assignmentId}/feedback`, form)
}
