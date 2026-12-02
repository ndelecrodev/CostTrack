import { createContext, useContext, type ReactNode } from 'react'
import type { Role } from '@/app/nav'

export interface WorkspaceSummary {
  id: string
  name: string
  role: Role
  archived: boolean
  logoPath?: string | null
  /** Pending approvals visible to this person in the workspace. */
  pending: number
}

export interface CurrentUser {
  id: string
  name: string
  initials: string
  avatarPath?: string | null
  isOwner: boolean
}

export interface WorkspaceContextValue {
  user: CurrentUser
  workspaces: WorkspaceSummary[]
  /** Workspace that is open (from the :ws route param). */
  current: WorkspaceSummary
}

const Ctx = createContext<WorkspaceContextValue | null>(null)

export function WorkspaceContextProvider({
  value,
  children,
}: {
  value: WorkspaceContextValue
  children: ReactNode
}) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

/** For screens that render both inside and outside a workspace (e.g. page headers). */
export function useOptionalWorkspace(): WorkspaceContextValue | null {
  return useContext(Ctx)
}

export function useWorkspace(): WorkspaceContextValue {
  const v = useContext(Ctx)
  if (!v) throw new Error('useWorkspace must be used inside a workspace route')
  return v
}
