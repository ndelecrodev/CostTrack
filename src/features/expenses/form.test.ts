import { describe, expect, it } from 'vitest'
import { emptyForm, validateForm, type ExpenseFormValues } from './form'

const valid = (over: Partial<ExpenseFormValues> = {}): ExpenseFormValues => ({
  ...emptyForm('2026-12-01'),
  description: 'Assinatura Vercel Pro',
  projectId: 'p1',
  categoryId: 'c1',
  amount: '1.234,56',
  ...over,
})

describe('validateForm', () => {
  it('builds an exact payload for a BRL expense', () => {
    const r = validateForm(valid({ vendorName: ' Vercel ', notes: '  ' }))
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.data.amount_original).toBe('1234.56')
      expect(r.data.fx_rate).toBeNull()
      expect(r.data.vendorName).toBe('Vercel')
      expect(r.data.notes).toBeNull()
      expect(r.data.due_date).toBeNull()
      expect(r.data.installments_total).toBeNull()
    }
  })

  it('requires the main fields', () => {
    const r = validateForm(emptyForm('2026-12-01'))
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.errors.description).toBe('Informe a descrição.')
      expect(r.errors.projectId).toBe('Escolha o projeto.')
      expect(r.errors.categoryId).toBe('Escolha a categoria.')
      expect(r.errors.amount).toBe('Informe um valor maior que zero.')
    }
  })

  it('rejects zero, negative-looking and absurd amounts', () => {
    expect(validateForm(valid({ amount: '0,00' })).ok).toBe(false)
    expect(validateForm(valid({ amount: '-10' })).ok).toBe(false)
    expect(validateForm(valid({ amount: '1.000.000.000,00' })).ok).toBe(false)
  })

  it('requires an exchange rate for USD and keeps 4 decimals', () => {
    expect(validateForm(valid({ currency: 'USD', fxRate: '' })).ok).toBe(false)
    const r = validateForm(valid({ currency: 'USD', fxRate: '5,54', amount: '100' }))
    expect(r.ok && r.data.fx_rate).toBe('5.5400')
  })

  it('does not send a rate for BRL even if one was typed', () => {
    const r = validateForm(valid({ currency: 'BRL', fxRate: '5,54' }))
    expect(r.ok && r.data.fx_rate).toBeNull()
  })

  it('validates dates and due date order', () => {
    expect(validateForm(valid({ occurredOn: '2026-02-30' })).ok).toBe(false)
    const r = validateForm(valid({ dueDate: '2026-11-30' }))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors.dueDate).toMatch(/antes/)
    expect(validateForm(valid({ dueDate: '2026-12-10' })).ok).toBe(true)
  })

  it('validates installments', () => {
    expect(validateForm(valid({ recurrence: 'installments', installments: '1' })).ok).toBe(false)
    expect(validateForm(valid({ recurrence: 'installments', installments: '61' })).ok).toBe(false)
    const r = validateForm(valid({ recurrence: 'installments', installments: '12' }))
    expect(r.ok && r.data.installments_total).toBe(12)
  })
})
