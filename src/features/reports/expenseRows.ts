import Decimal from 'decimal.js'
import type { CsvCell } from '@/lib/export/csv'
import { formatDate } from '@/lib/dates'
import type { ExpenseRow } from '@/features/expenses/api'

export const STATUS_LABEL: Record<ExpenseRow['status_display'], string> = {
  pago: 'Pago',
  a_pagar: 'A pagar',
  atrasado: 'Atrasado',
  em_aprovacao: 'Em aprovação',
  recusado: 'Recusado',
}

/** Same columns as the Lançamentos screen (plus the original currency details). */
export const EXPENSE_COLUMNS = [
  'Data',
  'Descrição',
  'Fornecedor',
  'Projeto',
  'Categoria',
  'Status',
  'Vencimento',
  'Pago em',
  'Moeda',
  'Valor original',
  'Cotação',
  'Valor (R$)',
  'Criado por',
] as const

/** "1234.5" -> "1234,50" without going through floating point. */
export function moneyText(value: string | number | null | undefined, places = 2): string {
  if (value === null || value === undefined || value === '') return ''
  return new Decimal(value).toFixed(places).replace('.', ',')
}

export function expenseCsvRow(r: ExpenseRow): CsvCell[] {
  return [
    formatDate(r.occurred_on),
    r.description,
    r.vendor_name ?? '',
    r.project_name,
    r.category_name,
    STATUS_LABEL[r.status_display],
    formatDate(r.due_date),
    formatDate(r.paid_on),
    r.currency,
    moneyText(r.amount_original),
    r.fx_rate === null ? '' : moneyText(r.fx_rate, 4),
    moneyText(r.amount_brl),
    r.created_by_name ?? '',
  ]
}

export function expensesToCsvRows(rows: ExpenseRow[]): CsvCell[][] {
  return [[...EXPENSE_COLUMNS], ...rows.map(expenseCsvRow)]
}
