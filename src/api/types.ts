// Типы API берутся из схемы backend (npm run gen:api) — руками не дублируются.
import type { components } from './schema'

type Schemas = components['schemas']

export type Reviewer = Schemas['ReviewerRead']
export type Role = Reviewer['role']
export type Token = Schemas['TokenRead']

export type Campaign = Schemas['CampaignRead']
export type CampaignCreate = Schemas['CampaignCreate']
export type CampaignUpdate = Schemas['CampaignUpdate']
export type CampaignMode = Campaign['mode']
export type CampaignStatus = Campaign['status']
export type Criterion = Schemas['CriterionRead']
export type CriterionInput = Schemas['CriterionInput']

export type Member = Schemas['MemberRead']
export type Work = Schemas['WorkRead']
export type WorkCreate = Schemas['WorkCreate']

export type Invite = Schemas['InviteRead']
export type InviteAccepted = Schemas['InviteAccepted']
export type MyCampaign = Schemas['MyCampaignRead']

export type QueueState = Schemas['QueueStateRead']
export type Assignment = Schemas['AssignmentRead']
export type QueueWork = Schemas['QueueWorkRead']
export type Feedback = Schemas['FeedbackRead']
export type Score = Schemas['ScoreRead']

export type Results = Schemas['ResultsRead']
export type WorkResult = Schemas['WorkResultRead']
export type Review = Schemas['ReviewRead']
export type Stats = Schemas['StatsRead']
export type CriterionStats = Schemas['CriterionStatsRead']
export type ResultsSummary = Schemas['ResultsSummaryRead']
