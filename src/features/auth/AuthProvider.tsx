import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { Session } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { getSupabase } from '@/lib/supabase'
import { STORAGE_KEYS } from '@/config'
import * as authApi from './api'

export type AuthStatus = 'loading' | 'signed-in' | 'signed-out' | 'unconfigured'

interface AuthValue {
  status: AuthStatus
  session: Session | null
  userId: string | null
  /** True when the session ended without the person asking for it (e.g. 8 h inactivity). */
  expired: boolean
  signOut: (scope?: 'local' | 'global') => Promise<void>
  clearExpired: () => void
}

const Ctx = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const supabase = getSupabase()
  const [state, setState] = useState<{ status: AuthStatus; session: Session | null }>({
    status: supabase ? 'loading' : 'unconfigured',
    session: null,
  })
  const [expired, setExpired] = useState(false)
  const manualSignOut = useRef(false)
  const hadSession = useRef(false)

  useEffect(() => {
    if (!supabase) return
    let active = true

    authApi
      .getSession()
      .then((session) => {
        if (!active) return
        hadSession.current = session !== null
        setState({ status: session ? 'signed-in' : 'signed-out', session })
      })
      .catch(() => active && setState({ status: 'signed-out', session: null }))

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return
      if (event === 'SIGNED_OUT') {
        if (hadSession.current && !manualSignOut.current) setExpired(true)
        hadSession.current = false
        manualSignOut.current = false
        qc.clear()
        setState({ status: 'signed-out', session: null })
        return
      }
      if (session) {
        hadSession.current = true
        setExpired(false)
        setState({ status: 'signed-in', session })
      }
    })
    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [supabase, qc])

  const signOut = useCallback(async (scope: 'local' | 'global' = 'local') => {
    manualSignOut.current = true
    try {
      localStorage.removeItem(STORAGE_KEYS.workspace)
    } catch {
      /* ignore */
    }
    await authApi.signOut(scope)
  }, [])

  const clearExpired = useCallback(() => setExpired(false), [])

  const value = useMemo<AuthValue>(
    () => ({
      status: state.status,
      session: state.session,
      userId: state.session?.user.id ?? null,
      expired,
      signOut,
      clearExpired,
    }),
    [state, expired, signOut, clearExpired],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth(): AuthValue {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth must be used within AuthProvider')
  return v
}
