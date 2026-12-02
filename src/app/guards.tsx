import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation, useParams } from 'react-router-dom'
import { Skeleton } from '@/components/Skeleton'
import { useAuth } from '@/features/auth/AuthProvider'
import type { Account } from '@/features/workspaces/api'
import { FirstAccessPage } from '@/features/workspaces/FirstAccessPage'
import {
  homePath,
  pickWorkspace,
  readLastWorkspace,
  rememberWorkspace,
  resolveGate,
} from '@/features/workspaces/gate'
import { usePendingCounts } from '@/features/approvals/hooks'
import { useAccount } from '@/features/workspaces/hooks'
import {
  WorkspaceContextProvider,
  type WorkspaceContextValue,
} from '@/features/workspaces/WorkspaceContext'
import { workspaceInitials } from '@/features/workspaces/avatar'
import { makeReferenceCode } from './ErrorBoundary'
import { ConfigErrorScreen, NotFoundScreen, UnexpectedErrorScreen } from './ErrorScreens'

function FullPageLoading() {
  return (
    <div role="status" aria-label="Carregando" style={{ padding: 48, display: 'grid', gap: 16 }}>
      <Skeleton width={220} height={28} />
      <Skeleton height={120} />
      <Skeleton height={120} />
    </div>
  )
}

/** Only signed-in people pass. Session end by inactivity goes to the "session expired" screen. */
export function RequireAuth() {
  const { status, expired } = useAuth()
  const location = useLocation()
  if (status === 'unconfigured') return <ConfigErrorScreen />
  if (status === 'loading') return <FullPageLoading />
  if (status === 'signed-out') {
    if (expired) return <Navigate to="/sessao-expirada" replace />
    return <Navigate to="/entrar" replace state={{ from: location.pathname + location.search }} />
  }
  return <Outlet />
}

/**
 * Loads the profile and memberships and blocks everything else until the account is usable:
 * blocked, owner without a space and account without a space never see data screens.
 */
export function RequireAccount() {
  const account = useAccount()
  const [code] = useState(makeReferenceCode)
  if (account.isLoading) return <FullPageLoading />
  if (account.isError || !account.data) {
    return <UnexpectedErrorScreen code={code} onRetry={() => void account.refetch()} />
  }
  const gate = resolveGate(account.data.profile, account.data.spaces)
  if (gate !== 'ok') return <FirstAccessPage variant={gate} />
  return <Outlet />
}

/** "/primeiro-acesso" only makes sense while the gate is closed; afterwards it goes home. */
export function FirstAccessRedirect() {
  return <Navigate to="/" replace />
}

export function HomeRedirect() {
  const { data } = useAccount()
  if (!data) return <FullPageLoading />
  return <Navigate to={homePath(data.spaces, readLastWorkspace())} replace />
}

function buildValue(
  account: Account,
  currentId: string,
  pendingByWorkspace: Record<string, number>,
): WorkspaceContextValue | null {
  const current = account.spaces.find((s) => s.id === currentId)
  if (!current) return null
  const toSummary = (s: Account['spaces'][number]) => ({
    id: s.id,
    name: s.name,
    role: s.role,
    archived: s.archived,
    logoPath: s.logo_path ?? null,
    pending: pendingByWorkspace[s.id] ?? 0,
  })
  return {
    user: {
      id: account.profile.id,
      name: account.profile.full_name || account.profile.email,
      initials: workspaceInitials(account.profile.full_name || account.profile.email),
      avatarPath: account.profile.avatar_path ?? null,
      isOwner: account.profile.is_owner,
    },
    workspaces: account.spaces.map(toSummary),
    current: toSummary(current),
  }
}

/** `/e/:ws/...`: the workspace comes from the route and is validated against the person's memberships. */
export function WorkspaceRoute() {
  const { ws } = useParams()
  const { data } = useAccount()
  const pending = usePendingCounts(data?.spaces ?? [])
  const value = data && ws ? buildValue(data, ws, pending) : null

  useEffect(() => {
    if (value) rememberWorkspace(value.current.id)
  }, [value])

  if (!data) return <FullPageLoading />
  // Same answer for "does not exist" and "belongs to someone else": no hint about other spaces.
  if (!value) return <NotFoundScreen home="/" />
  return (
    <WorkspaceContextProvider value={value}>
      <Outlet />
    </WorkspaceContextProvider>
  )
}

/** Platform screens (Portfolio, Spaces, Profile) use the last workspace only for the menu. */
export function PlatformRoute() {
  const { data } = useAccount()
  const pending = usePendingCounts(data?.spaces ?? [])
  if (!data) return <FullPageLoading />
  const picked = pickWorkspace(data.spaces, readLastWorkspace())
  const value = picked ? buildValue(data, picked.id, pending) : null
  if (!value) return <NotFoundScreen home="/" />
  return (
    <WorkspaceContextProvider value={value}>
      <Outlet />
    </WorkspaceContextProvider>
  )
}
