import { useCallback, useSyncExternalStore } from 'react'
import { STORAGE_KEYS } from '@/config'

export type ThemePreference = 'light' | 'dark' | 'system'

const listeners = new Set<() => void>()

export function readTheme(): ThemePreference {
  try {
    const v = localStorage.getItem(STORAGE_KEYS.theme)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

export function applyTheme(pref: ThemePreference): void {
  const dark =
    pref === 'dark' ||
    (pref === 'system' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
}

export function setTheme(pref: ThemePreference): void {
  try {
    localStorage.setItem(STORAGE_KEYS.theme, pref)
  } catch {
    /* storage unavailable: theme still applies for this visit */
  }
  applyTheme(pref)
  listeners.forEach((l) => l())
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export const THEME_CYCLE: ThemePreference[] = ['light', 'dark', 'system']

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, readTheme, () => 'system' as ThemePreference)
  const cycle = useCallback(() => {
    const next = THEME_CYCLE[(THEME_CYCLE.indexOf(readTheme()) + 1) % THEME_CYCLE.length]
    setTheme(next ?? 'system')
  }, [])
  return { theme, setTheme, cycle }
}

/** Keep "system" in sync when the OS theme changes. */
export function watchSystemTheme(): () => void {
  if (typeof window.matchMedia !== 'function') return () => undefined
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  const onChange = () => {
    if (readTheme() === 'system') applyTheme('system')
  }
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}
