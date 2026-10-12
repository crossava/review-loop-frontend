import type {
  Assignment,
  Campaign,
  Member,
  MyCampaign,
  QueueState,
  Results,
  Review,
  Work,
  WorkResult,
} from '../api/types'

export function makeCampaign(patch: Partial<Campaign> = {}): Campaign {
  return {
    id: 'c1',
    title: 'Курсовые работы, осень 2026',
    description: null,
    mode: 'expert',
    status: 'draft',
    scale_min: 1,
    scale_max: 5,
    n_reviews_per_work: 1,
    lock_timeout_minutes: 30,
    started_at: null,
    finished_at: null,
    created_at: '2026-10-12T09:40:00',
    criteria: [],
    ...patch,
  }
}

export function makeWork(patch: Partial<Work> = {}): Work {
  return {
    id: 'w1',
    title: 'Отчёт по практике',
    kind: 'url',
    url: 'https://docs.example.org/report',
    file_name: null,
    author_name: 'Анна Смирнова',
    author_member_id: null,
    created_at: '2026-10-12T10:15:00',
    ...patch,
  }
}

export function makeMember(patch: Partial<Member> = {}): Member {
  return {
    id: 'm1',
    display_name: 'Иван Петрович',
    role: 'expert',
    invite_token: 'tok-ivan',
    joined_at: null,
    ...patch,
  }
}

export function makeReview(patch: Partial<Review> = {}): Review {
  return {
    feedback_id: 'f1',
    reviewer_name: 'Иван Петрович',
    kind: 'text',
    text: 'Хорошая структура, но выводы слабые.',
    transcript: null,
    has_audio: false,
    created_at: '2026-10-13T14:05:00',
    average: 4,
    scores: [],
    ...patch,
  }
}

export function makeWorkResult(patch: Partial<WorkResult> = {}): WorkResult {
  return {
    work: {
      id: 'w1',
      title: 'Отчёт по практике',
      kind: 'url',
      url: 'https://docs.example.org/report',
      file_name: null,
      author_name: 'Анна Смирнова',
    },
    reviews_count: 0,
    overall: { count: 0, mean: null, stddev: null, minimum: null, maximum: null },
    criteria: [],
    reviews: [],
    ...patch,
  }
}

export function makeMyCampaign(patch: Partial<MyCampaign> = {}): MyCampaign {
  return {
    campaign: makeCampaign({ status: 'active', started_at: '2026-10-12T11:00:00' }),
    member_id: 'm1',
    role: 'expert',
    done_count: 0,
    ...patch,
  }
}

/** Выдача работы проверяющему; срок по умолчанию — через полчаса от «сейчас». */
export function makeAssignment(patch: Partial<Assignment> = {}): Assignment {
  return {
    id: 'a1',
    status: 'in_progress',
    locked_at: new Date(Date.now() - 60_000).toISOString(),
    lock_expires_at: new Date(Date.now() + 29 * 60_000).toISOString(),
    work: {
      id: 'w1',
      title: 'Отчёт по практике',
      kind: 'url',
      url: 'https://docs.example.org/report',
      file_name: null,
    },
    ...patch,
  }
}

export function makeQueueState(patch: Partial<QueueState> = {}): QueueState {
  return {
    campaign: makeCampaign({
      status: 'active',
      started_at: '2026-10-12T11:00:00',
      criteria: [
        { id: 'k1', title: 'Структура', description: 'Логика изложения и оформление', position: 0 },
        { id: 'k2', title: 'Выводы', description: null, position: 1 },
      ],
    }),
    member: { id: 'm1', display_name: 'Иван Петрович', role: 'expert' },
    current: null,
    done_count: 0,
    available_count: 0,
    ...patch,
  }
}

export function makeResults(patch: Partial<Results> = {}): Results {
  return {
    campaign: makeCampaign({ status: 'active', started_at: '2026-10-12T11:00:00' }),
    summary: {
      works_total: 0,
      works_reviewed: 0,
      reviews_done: 0,
      reviews_in_progress: 0,
      reviews_expected: 0,
      members_total: 0,
      members_joined: 0,
    },
    works: [],
    ...patch,
  }
}
