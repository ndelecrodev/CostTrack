import { describe, expect, it } from 'vitest'
import { readEnv } from './env'

const KEY = 'k'.repeat(30)

describe('readEnv', () => {
  it('keeps only the origin of the project URL', () => {
    for (const url of [
      'https://abcd.supabase.co',
      'https://abcd.supabase.co/',
      'https://abcd.supabase.co/rest/v1/',
    ]) {
      expect(
        readEnv({ VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: KEY })?.VITE_SUPABASE_URL,
      ).toBe('https://abcd.supabase.co')
    }
  })

  it('refuses a missing or malformed configuration', () => {
    expect(readEnv({})).toBeNull()
    expect(readEnv({ VITE_SUPABASE_URL: 'not a url', VITE_SUPABASE_ANON_KEY: KEY })).toBeNull()
    expect(
      readEnv({ VITE_SUPABASE_URL: 'https://abcd.supabase.co', VITE_SUPABASE_ANON_KEY: 'short' }),
    ).toBeNull()
  })
})
