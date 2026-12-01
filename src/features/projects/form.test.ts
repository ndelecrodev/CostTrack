import { describe, expect, it } from 'vitest'
import { budgetSummary, validateProject, type ProjectFormValues } from './form'

const base = (over: Partial<ProjectFormValues> = {}): ProjectFormValues => ({
  name: 'Plataforma Web v2',
  description: '',
  archived: false,
  startDate: '2026-07-01',
  endDate: '2026-12-31',
  budget: '220.000,00',
  categories: { c1: '110.000,00', c2: '45.000,00', c3: '' },
  ...over,
})

describe('budgetSummary', () => {
  it('sums categories exactly and reports what is left', () => {
    const s = budgetSummary(base({ categories: { a: '0,10', b: '0,20' }, budget: '1,00' }))
    expect(s.sum.toString()).toBe('0.3')
    expect(s.remaining?.toString()).toBe('0.7')
    expect(s.over).toBe(false)
  })

  it('flags a split above the total', () => {
    const s = budgetSummary(base({ budget: '100,00', categories: { a: '60,00', b: '40,01' } }))
    expect(s.over).toBe(true)
  })

  it('has no remaining value without a valid total', () => {
    expect(budgetSummary(base({ budget: '' })).remaining).toBeNull()
  })
})

describe('validateProject', () => {
  it('builds an exact payload and skips empty categories', () => {
    const r = validateProject(base({ description: '  Nova versão  ' }))
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.data.budget_total).toBe('220000.00')
      expect(r.data.description).toBe('Nova versão')
      expect(r.data.budgets).toEqual([
        { category_id: 'c1', amount: '110000.00' },
        { category_id: 'c2', amount: '45000.00' },
      ])
    }
  })

  it('requires name, dates and a positive budget', () => {
    const r = validateProject(base({ name: ' ', startDate: '', endDate: '', budget: '0,00' }))
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.errors.name).toBe('Informe o nome do projeto.')
      expect(r.errors.startDate).toBe('Informe a data de início.')
      expect(r.errors.endDate).toBe('Informe a data de fim.')
      expect(r.errors.budget).toBe('Informe um orçamento maior que zero.')
    }
  })

  it('rejects an end date before the start', () => {
    const r = validateProject(base({ endDate: '2026-06-30' }))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors.endDate).toBe('O fim não pode ser antes do início.')
  })

  it('blocks a category split that passes the total (the database also refuses it)', () => {
    const r = validateProject(base({ budget: '100,00', categories: { c1: '100,01' } }))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors.sum).toMatch(/passa do orçamento/)
  })

  it('flags invalid category values', () => {
    const r = validateProject(base({ categories: { c1: 'abc' } }))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors['cat:c1']).toBe('Valor inválido.')
  })
})
