import type Decimal from 'decimal.js'
import { isISODate } from '@/lib/dates'
import { parseBRL, sumMoney } from '@/lib/money'
import type { ProjectPayload } from './api'

export interface ProjectFormValues {
  name: string
  description: string
  archived: boolean
  startDate: string
  endDate: string
  budget: string
  /** Amount typed for each category, by category id. */
  categories: Record<string, string>
}

export type ProjectErrors = Partial<
  Record<'name' | 'description' | 'startDate' | 'endDate' | 'budget' | 'sum', string>
> &
  Record<string, string | undefined>

export interface BudgetSummary {
  total: Decimal | null
  sum: Decimal
  /** total - sum, when the total is valid. */
  remaining: Decimal | null
  over: boolean
}

/** Live total of the category split against the project budget (exact decimal math). */
export function budgetSummary(v: ProjectFormValues): BudgetSummary {
  const total = parseBRL(v.budget)
  const sum = sumMoney(Object.values(v.categories).map((x) => parseBRL(x) ?? 0))
  const remaining = total ? total.minus(sum) : null
  return { total, sum, remaining, over: remaining !== null && remaining.isNegative() }
}

export function validateProject(
  v: ProjectFormValues,
): { ok: true; data: ProjectPayload } | { ok: false; errors: ProjectErrors } {
  const errors: ProjectErrors = {}
  const name = v.name.trim()
  if (name === '') errors.name = 'Informe o nome do projeto.'
  else if (name.length > 120) errors.name = 'Use no máximo 120 caracteres.'
  if (v.description.length > 500) errors.description = 'Use no máximo 500 caracteres.'

  if (!isISODate(v.startDate)) errors.startDate = 'Informe a data de início.'
  if (!isISODate(v.endDate)) errors.endDate = 'Informe a data de fim.'
  else if (isISODate(v.startDate) && v.endDate < v.startDate) {
    errors.endDate = 'O fim não pode ser antes do início.'
  }

  const total = parseBRL(v.budget)
  if (!total || total.lte(0)) errors.budget = 'Informe um orçamento maior que zero.'

  for (const [id, raw] of Object.entries(v.categories)) {
    if (raw.trim() !== '' && parseBRL(raw) === null) errors[`cat:${id}`] = 'Valor inválido.'
  }
  const { over } = budgetSummary(v)
  if (over) errors.sum = 'A soma das categorias passa do orçamento total.'

  if (Object.keys(errors).length > 0 || !total) return { ok: false, errors }

  return {
    ok: true,
    data: {
      name,
      description: v.description.trim() === '' ? null : v.description.trim(),
      start_date: v.startDate,
      end_date: v.endDate,
      budget_total: total.toFixed(2),
      archived: v.archived,
      budgets: Object.entries(v.categories).flatMap(([category_id, raw]) => {
        const amount = parseBRL(raw)
        return amount && amount.gt(0) ? [{ category_id, amount: amount.toFixed(2) }] : []
      }),
    },
  }
}
