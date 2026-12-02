import { useCallback, useSyncExternalStore } from 'react'
import { STORAGE_KEYS } from '@/config'

const listeners = new Set<() => void>()

/** The menu is pinned open unless the person chose the collapsing rail. */
export function readPinned(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.sidebarPinned) !== '0'
  } catch {
    return true
  }
}

export function setPinned(pinned: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEYS.sidebarPinned, pinned ? '1' : '0')
  } catch {
    /* storage unavailable: the choice still applies until the page reloads */
  }
  listeners.forEach((l) => l())
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export function useSidebarPinned() {
  const pinned = useSyncExternalStore(subscribe, readPinned, () => true)
  const toggle = useCallback(() => setPinned(!readPinned()), [])
  return { pinned, toggle }
}
