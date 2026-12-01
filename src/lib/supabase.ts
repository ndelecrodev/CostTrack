import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { readEnv } from './env'

let client: SupabaseClient | null | undefined

/** Single Supabase client (PKCE flow, so password-recovery links work with HashRouter). */
export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client
  const env = readEnv()
  client = env
    ? createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, {
        auth: {
          flowType: 'pkce',
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
        },
      })
    : null
  return client
}

export function requireSupabase(): SupabaseClient {
  const c = getSupabase()
  if (!c) throw new Error('Supabase is not configured')
  return c
}
