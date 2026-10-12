/** Черновик отзыва: оценки по id критериев и текст. Запись голоса сюда не входит. */
export type Draft = { scores: Record<string, number>; text: string }

const keyOf = (assignmentId: string) => `reviewloop.draft.${assignmentId}`

function isDraft(value: unknown): value is Draft {
  if (typeof value !== 'object' || value === null) return false
  const { scores, text } = value as { scores?: unknown; text?: unknown }
  if (typeof text !== 'string') return false
  if (typeof scores !== 'object' || scores === null || Array.isArray(scores)) return false
  return Object.values(scores).every((score) => typeof score === 'number' && Number.isFinite(score))
}

/** Черновик выдачи; `null`, если его нет или данные испорчены. */
export function loadDraft(assignmentId: string): Draft | null {
  try {
    const raw = localStorage.getItem(keyOf(assignmentId))
    if (raw === null) return null
    const parsed: unknown = JSON.parse(raw)
    return isDraft(parsed) ? { scores: parsed.scores, text: parsed.text } : null
  } catch {
    return null
  }
}

export function saveDraft(assignmentId: string, draft: Draft): void {
  try {
    localStorage.setItem(keyOf(assignmentId), JSON.stringify(draft))
  } catch {
    // Хранилище переполнено или запрещено — форма работает и без черновика.
  }
}

export function clearDraft(assignmentId: string): void {
  try {
    localStorage.removeItem(keyOf(assignmentId))
  } catch {
    // см. saveDraft
  }
}
