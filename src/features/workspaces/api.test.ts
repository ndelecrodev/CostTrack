import { describe, expect, it } from 'vitest'
import { buildStats } from './api'

describe('buildStats', () => {
  it('counts active projects and people per workspace with exact money', () => {
    const stats = buildStats(
      ['a', 'b'],
      [
        { workspace_id: 'a', budget_total: '0.10', archived: false },
        { workspace_id: 'a', budget_total: '0.20', archived: false },
        { workspace_id: 'a', budget_total: '999.00', archived: true },
        { workspace_id: 'b', budget_total: 1500, archived: false },
      ],
      [{ workspace_id: 'a' }, { workspace_id: 'a' }, { workspace_id: 'b' }],
    )
    expect(stats.a?.projects).toBe(2)
    expect(stats.a?.people).toBe(2)
    expect(stats.a?.budget.toString()).toBe('0.3')
    expect(stats.b?.budget.toString()).toBe('1500')
  })

  it('returns zeros for a workspace with no data', () => {
    const stats = buildStats(['x'], [], [])
    expect(stats.x?.projects).toBe(0)
    expect(stats.x?.budget.toString()).toBe('0')
  })
})
