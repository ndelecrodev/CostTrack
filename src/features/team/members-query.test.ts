import { beforeEach, describe, expect, it, vi } from 'vitest'

const selects = vi.hoisted(() => [] as string[])

vi.mock('@/lib/supabase', () => {
  const chain = (table: string) => {
    const q: Record<string, unknown> = {}
    const self = () => q
    q.select = (s: string) => {
      if (table === 'workspace_members') selects.push(s)
      return q
    }
    for (const m of ['eq', 'order', 'limit']) q[m] = self
    q.then = (resolve: (v: { data: unknown[]; error: null }) => void) =>
      resolve({ data: [], error: null })
    return q
  }
  return { requireSupabase: () => ({ from: chain }) }
})

import { fetchMembers } from './api'

describe('fetchMembers', () => {
  beforeEach(() => {
    selects.length = 0
  })

  it('names the user_id column when embedding profiles (workspace_members has two links to it)', async () => {
    await fetchMembers('aurora')
    expect(selects[0]).toContain('profiles!user_id(')
    expect(selects[0]).not.toMatch(/[^!]profiles\(/)
  })
})
