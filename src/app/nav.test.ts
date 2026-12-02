import { describe, expect, it } from 'vitest'
import { mobileTabs, moreItems, sidebarItems } from './nav'

const keys = (items: { key: string }[]) => items.map((i) => i.key)

describe('navigation by role', () => {
  it('admin sees everything', () => {
    expect(keys(sidebarItems('admin', 'w1', 'Aurora'))).toEqual([
      'portfolio',
      'espacos',
      'ajuda',
      'dashboard',
      'lancamentos',
      'aprovacoes',
      'projetos',
      'relatorios',
      'equipe',
      'config',
    ])
  })

  it('gestor does not see team or settings', () => {
    const k = keys(sidebarItems('gestor', 'w1', 'Aurora'))
    expect(k).toContain('aprovacoes')
    expect(k).not.toContain('equipe')
    expect(k).not.toContain('config')
  })

  it('leitor does not see approvals, team or settings', () => {
    const k = keys(sidebarItems('leitor', 'w1', 'Aurora'))
    expect(k).not.toContain('aprovacoes')
    expect(k).not.toContain('equipe')
    expect(k).not.toContain('config')
  })

  it('builds workspace-scoped links', () => {
    const items = sidebarItems('admin', 'abc', 'Aurora')
    expect(items.find((i) => i.key === 'lancamentos')?.to).toBe('/e/abc/lancamentos')
    expect(items.find((i) => i.key === 'portfolio')?.to).toBe('/portfolio')
  })

  it('mobile tabs swap approvals for reports for leitor', () => {
    expect(keys(mobileTabs('leitor', 'w'))).toEqual([
      'dashboard',
      'lancamentos',
      'projetos',
      'relatorios',
    ])
    expect(keys(mobileTabs('admin', 'w'))).toEqual([
      'dashboard',
      'lancamentos',
      'aprovacoes',
      'projetos',
    ])
  })

  it('"Mais" sheet respects role', () => {
    expect(keys(moreItems('leitor', 'w'))).toEqual(['portfolio', 'espacos', 'ajuda', 'perfil'])
    expect(keys(moreItems('admin', 'w'))).toContain('config')
  })
})
