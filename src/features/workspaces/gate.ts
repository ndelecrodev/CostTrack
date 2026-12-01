import { STORAGE_KEYS } from '@/config'
import type { Profile, Space } from './api'

export type Gate = 'ok' | 'blocked' | 'owner-first' | 'no-space'

/** What the person should see after signing in, decided from the profile and memberships. */
export function resolveGate(profile: Profile, spaces: Space[]): Gate {
  if (profile.blocked) return 'blocked'
  if (spaces.length > 0 && profile.active) return 'ok'
  return profile.is_owner ? 'owner-first' : 'no-space'
}

export function readLastWorkspace(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEYS.workspace)
  } catch {
    return null
  }
}

export function rememberWorkspace(id: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.workspace, id)
  } catch {
    /* optional convenience */
  }
}

/** Picks the workspace used for platform screens and for the home redirect. */
export function pickWorkspace(spaces: Space[], last: string | null): Space | undefined {
  const open = spaces.filter((s) => !s.archived)
  return open.find((s) => s.id === last) ?? open[0] ?? spaces[0]
}

/** Where "/" goes: the last used workspace, the only one, or the Portfolio when there are several. */
export function homePath(spaces: Space[], last: string | null): string {
  const lastOpen = spaces.find((s) => s.id === last && !s.archived)
  if (lastOpen) return `/e/${lastOpen.id}`
  const open = spaces.filter((s) => !s.archived)
  if (open.length === 1 && open[0]) return `/e/${open[0].id}`
  return '/portfolio'
}
