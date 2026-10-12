import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'

import type { Reviewer } from '../api/types'
import { AuthProvider } from '../auth/AuthContext'
import { saveSession } from '../auth/session'
import { routes } from '../router'

export const organizer: Reviewer = { id: 'o1', display_name: 'Мария Ивановна', role: 'organizer' }
export const expert: Reviewer = { id: 'e1', display_name: 'Иван Петрович', role: 'expert' }

/** Отрисовать приложение по адресу `path`; `as` — уже вошедший пользователь. */
export function renderAt(path: string, options: { as?: Reviewer } = {}) {
  if (options.as) saveSession({ token: 'test-token', reviewer: options.as })
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const view = render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  )
  return { ...view, router, user: userEvent.setup() }
}
