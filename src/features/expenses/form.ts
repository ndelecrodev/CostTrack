import { z } from 'zod'
import { isISODate } from '@/lib/dates'
import { parseBRL, parseRate } from '@/lib/money'

export type Currency = 'BRL' | 'USD'
export type Recurrence = 'none' | 'monthly' | 'yearly' | 'installments'

/** Everything the form holds is text, exactly as typed. */
export interface ExpenseFormValues {
  description: string
  projectId: string
  categoryId: string
  vendorName: string
  amount: string
  currency: Currency
  fxRate: string
  occurredOn: string
  dueDate: string
  status: 'a_pagar' | 'pago'
  recurrence: Recurrence
  installments: string
  notes: string
}

export type FormErrors = Partial<Record<keyof ExpenseFormValues, string>>

const MAX_AMOUNT = 999_999_999.99

export const formSchema = z
  .object({
    description: z
      .string()
      .trim()
      .min(1, 'Informe a descrição.')
      .max(160, 'Use no máximo 160 caracteres.'),
    projectId: z.string().min(1, 'Escolha o projeto.'),
    categoryId: z.string().min(1, 'Escolha a categoria.'),
    vendorName: z.string().trim().max(120, 'Use no máximo 120 caracteres.'),
    amount: z.string(),
    currency: z.enum(['BRL', 'USD']),
    fxRate: z.string(),
    occurredOn: z.string(),
    dueDate: z.string(),
    status: z.enum(['a_pagar', 'pago']),
    recurrence: z.enum(['none', 'monthly', 'yearly', 'installments']),
    installments: z.string(),
    notes: z.string().max(1000, 'Use no máximo 1.000 caracteres.'),
  })
  .superRefine((v, ctx) => {
    const add = (path: keyof ExpenseFormValues, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message })

    const amount = parseBRL(v.amount)
    if (!amount || amount.lte(0)) add('amount', 'Informe um valor maior que zero.')
    else if (amount.gt(MAX_AMOUNT)) add('amount', 'O valor é alto demais.')

    if (v.currency === 'USD' && !parseRate(v.fxRate)) add('fxRate', 'Informe a cotação do dólar.')
    if (!isISODate(v.occurredOn)) add('occurredOn', 'Informe uma data válida.')
    if (v.dueDate !== '' && !isISODate(v.dueDate)) add('dueDate', 'Informe uma data válida.')
    if (
      v.dueDate !== '' &&
      isISODate(v.dueDate) &&
      isISODate(v.occurredOn) &&
      v.dueDate < v.occurredOn
    ) {
      add('dueDate', 'O vencimento não pode ser antes da data do lançamento.')
    }
    if (v.recurrence === 'installments') {
      const n = Number(v.installments)
      if (!Number.isInteger(n) || n < 2 || n > 60)
        add('installments', 'Informe de 2 a 60 parcelas.')
    }
  })

export interface ExpensePayload {
  description: string
  project_id: string
  category_id: string
  vendorName: string
  amount_original: string
  currency: Currency
  fx_rate: string | null
  occurred_on: string
  due_date: string | null
  status: 'a_pagar' | 'pago'
  recurrence: Recurrence
  installments_total: number | null
  notes: string | null
}

/** Validates the form. On success returns the payload the API expects (money as exact strings). */
export function validateForm(
  values: ExpenseFormValues,
): { ok: true; data: ExpensePayload } | { ok: false; errors: FormErrors } {
  const parsed = formSchema.safeParse(values)
  if (!parsed.success) {
    const errors: FormErrors = {}
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof ExpenseFormValues | undefined
      if (key && !errors[key]) errors[key] = issue.message
    }
    return { ok: false, errors }
  }
  const v = parsed.data
  const amount = parseBRL(v.amount)
  const rate = parseRate(v.fxRate)
  return {
    ok: true,
    data: {
      description: v.description,
      project_id: v.projectId,
      category_id: v.categoryId,
      vendorName: v.vendorName,
      amount_original: (amount ?? 0).toFixed(2),
      currency: v.currency,
      fx_rate: v.currency === 'USD' && rate ? rate.toFixed(4) : null,
      occurred_on: v.occurredOn,
      due_date: v.dueDate === '' ? null : v.dueDate,
      status: v.status,
      recurrence: v.recurrence,
      installments_total: v.recurrence === 'installments' ? Number(v.installments) : null,
      notes: v.notes.trim() === '' ? null : v.notes.trim(),
    },
  }
}

export function emptyForm(today: string, defaults?: Partial<ExpenseFormValues>): ExpenseFormValues {
  return {
    description: '',
    projectId: '',
    categoryId: '',
    vendorName: '',
    amount: '',
    currency: 'BRL',
    fxRate: '',
    occurredOn: today,
    dueDate: '',
    status: 'a_pagar',
    recurrence: 'none',
    installments: '',
    notes: '',
    ...defaults,
  }
}
