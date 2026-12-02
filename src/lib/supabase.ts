import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { readEnv } from './env'

let client: SupabaseClient | null | undefined

/** Single Supabase client (PKCE flow, so password-recovery links work with HashRouter). */
export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client
  const env = readEnv()
  client = env
    ? createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, {
        // supabase-js retries failed reads three times (1 s, 2 s, 4 s) and React Query retries again:
        // a lost connection would sit on a skeleton for ~20 s. One quick retry (in main.tsx) is enough.
        db: { retry: false },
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
