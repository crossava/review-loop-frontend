import type { RouteObject } from 'react-router-dom'

import { AppShell } from './components/AppShell'
import { RequireRole } from './components/RequireRole'
import { InvitePage } from './pages/InvitePage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { CampaignCreatePage } from './pages/organizer/CampaignCreatePage'
import { CampaignLayout } from './pages/organizer/CampaignLayout'
import { CampaignMembersTab } from './pages/organizer/CampaignMembersTab'
import { CampaignResultsTab } from './pages/organizer/CampaignResultsTab'
import { CampaignSettingsTab } from './pages/organizer/CampaignSettingsTab'
import { CampaignWorksTab } from './pages/organizer/CampaignWorksTab'
import { OrganizerHome } from './pages/organizer/OrganizerHome'
import { ReviewDesk } from './pages/review/ReviewDesk'
import { ReviewHome } from './pages/review/ReviewHome'

export const routes: RouteObject[] = [
  { path: '/', element: <LoginPage /> },
  { path: '/invite/:token', element: <InvitePage /> },
  {
    element: <AppShell />,
    children: [
      {
        element: <RequireRole area="organizer" />,
        children: [
          { path: '/organizer', element: <OrganizerHome /> },
          { path: '/organizer/new', element: <CampaignCreatePage /> },
          {
            path: '/organizer/campaigns/:campaignId',
            element: <CampaignLayout />,
            children: [
              { index: true, element: <CampaignSettingsTab /> },
              { path: 'works', element: <CampaignWorksTab /> },
              { path: 'members', element: <CampaignMembersTab /> },
              { path: 'results', element: <CampaignResultsTab /> },
            ],
          },
        ],
      },
      {
        element: <RequireRole area="reviewer" />,
        children: [
          { path: '/review', element: <ReviewHome /> },
          { path: '/review/:campaignId', element: <ReviewDesk /> },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]
