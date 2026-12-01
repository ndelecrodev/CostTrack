// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { buildCsp, supabaseOrigin } from './csp'

describe('csp', () => {
  it('limits connections and images to the project origin', () => {
    const csp = buildCsp('https://abcdefgh.supabase.co/rest/v1')
    expect(csp).toContain("connect-src 'self' https://abcdefgh.supabase.co;")
    expect(csp).toContain("img-src 'self' data: blob: https://abcdefgh.supabase.co;")
  })

  it('never allows inline or remote scripts, objects or foreign forms', () => {
    const csp = buildCsp('https://abcdefgh.supabase.co')
    expect(csp).toContain("script-src 'self';")
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("form-action 'self'")
    expect(csp).not.toMatch(/script-src[^;]*unsafe/)
  })

  it('falls back to the wildcard when the URL is missing or invalid', () => {
    expect(supabaseOrigin(undefined)).toBe('https://*.supabase.co')
    expect(supabaseOrigin('not a url')).toBe('https://*.supabase.co')
  })
})
