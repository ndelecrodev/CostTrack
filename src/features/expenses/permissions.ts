import type { Role } from '@/app/nav'

interface Actor {
  role: Role
  userId: string
  /** Archived workspaces are read-only for everyone. */
  archived: boolean
}

/** UI hints only: the database (RLS and functions) is the real barrier. */
export function canCreate(a: Actor): boolean {
  return a.role !== 'leitor' && !a.archived
}

export function canEdit(a: Actor, createdBy: string): boolean {
  if (a.archived) return false
  if (a.role === 'admin') return true
  return a.role === 'gestor' && createdBy === a.userId
}

export function canDelete(a: Actor, createdBy: string): boolean {
  return canEdit(a, createdBy)
}

/** Marking paid/reopening is allowed for admin and gestor on any expense. */
export function canMarkPaid(a: Actor): boolean {
  return a.role !== 'leitor' && !a.archived
}
