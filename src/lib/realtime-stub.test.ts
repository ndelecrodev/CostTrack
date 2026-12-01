// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { RealtimeClient } from './realtime-stub'

describe('realtime stub', () => {
  it('covers every realtime method that supabase-js calls', () => {
    const source = readFileSync(
      new URL('../../node_modules/@supabase/supabase-js/dist/index.mjs', import.meta.url),
      'utf8',
    )
    const used = new Set([...source.matchAll(/this\.realtime\.(\w+)/g)].flatMap((m) => m[1] ?? []))
    expect(used.size).toBeGreaterThan(0)
    const stub = new RealtimeClient() as unknown as Record<string, unknown>
    for (const name of used) expect(typeof stub[name], `stub.${name}`).toBe('function')
  })

  it('behaves as an empty client', async () => {
    const c = new RealtimeClient()
    expect(c.getChannels()).toEqual([])
    await expect(c.removeAllChannels()).resolves.toEqual([])
    expect(() => c.channel()).toThrow(/not available/)
  })
})
