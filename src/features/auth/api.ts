import type { Session } from '@supabase/supabase-js'
import { BASE_URL } from '@/lib/env'
import { requireSupabase } from '@/lib/supabase'

export async function getSession(): Promise<Session | null> {
  const { data, error } = await requireSupabase().auth.getSession()
  if (error) throw error
  return data.session
}

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await requireSupabase().auth.signInWithPassword({ email, password })
  if (error) throw error
}

export async function signOut(scope: 'local' | 'global' = 'local'): Promise<void> {
  const { error } = await requireSupabase().auth.signOut({ scope })
  if (error) throw error
}

/** The response is always the same to the caller, so the screen never reveals if an account exists. */
export async function requestPasswordReset(email: string): Promise<void> {
  const redirectTo = `${window.location.origin}${BASE_URL}#/nova-senha`
  const { error } = await requireSupabase().auth.resetPasswordForEmail(email, { redirectTo })
  if (error && error.status && error.status >= 500) throw error
}

/** Exchanges the PKCE `?code=` from the recovery e-mail for a session. */
export async function exchangeRecoveryCode(code: string): Promise<void> {
  const { error } = await requireSupabase().auth.exchangeCodeForSession(code)
  if (error) throw error
}

export async function updatePassword(password: string): Promise<void> {
  const { error } = await requireSupabase().auth.updateUser({ password })
  if (error) throw error
}
