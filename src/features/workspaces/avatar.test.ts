import { describe, expect, it } from 'vitest'
import { WORKSPACE_COLORS, workspaceColor, workspaceInitials } from './avatar'

describe('workspace avatar', () => {
  it('is deterministic and within the palette', () => {
    const c = workspaceColor('abc-123')
    expect(c).toBe(workspaceColor('abc-123'))
    expect(WORKSPACE_COLORS).toContain(c)
  })

  it('builds initials', () => {
    expect(workspaceInitials('Clínica Aurora')).toBe('CA')
    expect(workspaceInitials('Norte')).toBe('NO')
    expect(workspaceInitials('  ')).toBe('?')
  })
})
