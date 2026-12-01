import { describe, expect, it } from 'vitest'
import { toCsv } from '@/lib/export/csv'
import type { ExpenseRow } from '@/features/expenses/api'
import { EXPENSE_COLUMNS, expenseCsvRow, expensesToCsvRows, moneyText } from './expenseRows'

const row = (over: Partial<ExpenseRow> = {}): ExpenseRow => ({
  id: 'e1',
  workspace_id: 'w',
  project_id: 'p',
  category_id: 'c',
  vendor_id: null,
  description: 'Vercel Pro',
  occurred_on: '2026-11-30',
  due_date: '2026-12-10',
  amount_original: '100.00',
  currency: 'USD',
  fx_rate: '5.5400',
  amount_brl: '554.00',
  status: 'pago',
  status_display: 'pago',
  paid_on: '2026-12-01',
  recurrence: 'monthly',
  installments_total: null,
  installment_number: null,
  notes: null,
  receipt_path: null,
  rejection_reason: null,
  created_by: 'u',
  created_at: '2026-11-30T10:00:00Z',
  project_name: 'Plataforma Web v2',
  category_name: 'Infra e cloud',
  vendor_name: 'Vercel',
  created_by_name: 'Ana',
  ...over,
})

describe('moneyText', () => {
  it('formats exact decimals with a comma', () => {
    expect(moneyText('1234.5')).toBe('1234,50')
    expect(moneyText('5.54', 4)).toBe('5,5400')
    expect(moneyText(null)).toBe('')
  })
})

describe('expense CSV rows', () => {
  it('has the documented columns, in order', () => {
    expect(EXPENSE_COLUMNS.join('|')).toBe(
      'Data|Descrição|Fornecedor|Projeto|Categoria|Status|Vencimento|Pago em|Moeda|Valor original|Cotação|Valor (R$)|Criado por',
    )
  })

  it('maps a USD expense with dates as dd/mm/aaaa', () => {
    expect(expenseCsvRow(row())).toEqual([
      '30/11/2026',
      'Vercel Pro',
      'Vercel',
      'Plataforma Web v2',
      'Infra e cloud',
      'Pago',
      '10/12/2026',
      '01/12/2026',
      'USD',
      '100,00',
      '5,5400',
      '554,00',
      'Ana',
    ])
  })

  it('shows "Atrasado" from the display status', () => {
    expect(
      expenseCsvRow(row({ status: 'a_pagar', status_display: 'atrasado', paid_on: null }))[5],
    ).toBe('Atrasado')
  })

  it('neutralizes formula injection coming from user text', () => {
    const csv = toCsv(
      expensesToCsvRows([
        row({ description: '=HYPERLINK("http://x")', vendor_name: '@evil', category_name: '+1' }),
      ]),
    )
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`)
    expect(csv).toContain(";'@evil;")
    expect(csv).toContain(";'+1;")
    expect(csv).not.toMatch(/;=HYPERLINK/)
  })
})
