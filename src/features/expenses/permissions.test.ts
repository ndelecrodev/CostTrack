import { describe, expect, it } from 'vitest'
import { canCreate, canDelete, canEdit, canMarkPaid } from './permissions'

const me = 'u1'
const actor = (role: 'admin' | 'gestor' | 'leitor', archived = false) => ({
  role,
  userId: me,
  archived,
})

describe('expense permissions (UI hints)', () => {
  it('leitor can do nothing', () => {
    expect(canCreate(actor('leitor'))).toBe(false)
    expect(canEdit(actor('leitor'), me)).toBe(false)
    expect(canDelete(actor('leitor'), me)).toBe(false)
    expect(canMarkPaid(actor('leitor'))).toBe(false)
  })

  it('gestor edits and deletes only their own', () => {
    expect(canEdit(actor('gestor'), me)).toBe(true)
    expect(canEdit(actor('gestor'), 'other')).toBe(false)
    expect(canDelete(actor('gestor'), 'other')).toBe(false)
    expect(canMarkPaid(actor('gestor'))).toBe(true)
  })

  it('admin edits everything', () => {
    expect(canEdit(actor('admin'), 'other')).toBe(true)
    expect(canDelete(actor('admin'), 'other')).toBe(true)
  })

  it('archived workspaces are read-only', () => {
    expect(canCreate(actor('admin', true))).toBe(false)
    expect(canEdit(actor('admin', true), me)).toBe(false)
    expect(canMarkPaid(actor('admin', true))).toBe(false)
  })
})
