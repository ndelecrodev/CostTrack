import { Outlet, useParams } from 'react-router-dom'
import {
  WorkspaceContextProvider,
  type CurrentUser,
  type WorkspaceSummary,
} from '@/features/workspaces/WorkspaceContext'
import { NotFoundScreen } from './ErrorScreens'

/**
 * TEMPORARY (M1): fictitious workspaces so the shell can be reviewed before authentication.
 * M2 replaces this with the real WorkspaceProvider that reads from Supabase.
 */
const DEMO_USER: CurrentUser = { name: 'Nicolas Delecrode', initials: 'ND', isOwner: true }
const DEMO_WORKSPACES: WorkspaceSummary[] = [
  { id: 'aurora', name: 'Clínica Aurora', role: 'admin', pending: 3 },
  { id: 'pixel', name: 'Estúdio Pixel', role: 'gestor', pending: 0 },
  { id: 'norte', name: 'Norte Consultoria', role: 'leitor', pending: 0 },
]

export function DemoWorkspaceRoute() {
  const { ws } = useParams()
  const current = DEMO_WORKSPACES.find((w) => w.id === ws)
  if (!current) return <NotFoundScreen home="/portfolio" />
  return (
    <WorkspaceContextProvider
      value={{ user: DEMO_USER, workspaces: DEMO_WORKSPACES, current }}
    >
      <Outlet />
    </WorkspaceContextProvider>
  )
}

export const DEMO_DEFAULT_WORKSPACE = DEMO_WORKSPACES[0]?.id ?? 'aurora'
