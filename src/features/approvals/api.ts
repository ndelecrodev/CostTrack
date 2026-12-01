import { z } from 'zod'
import { requireSupabase } from '@/lib/supabase'
import { expenseRowSchema, type ExpenseRow } from '@/features/expenses/api'

export type { ExpenseRow }

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000

/**
 * Requests waiting for a decision plus rejected ones waiting for an adjustment.
 * Everyone in the workspace can read expenses, so a gestor's view is narrowed to their own here.
 */
export async function listQueue(ws: string, onlyCreatedBy: string | null): Promise<ExpenseRow[]> {
  let q = requireSupabase()
    .from('expenses_view')
    .select('*')
    .eq('workspace_id', ws)
    .in('status', ['em_aprovacao', 'recusado'])
  if (onlyCreatedBy) q = q.eq('created_by', onlyCreatedBy)
  const { data, error } = await q.order('created_at', { ascending: true }).limit(100)
  if (error) throw error
  return z.array(expenseRowSchema).parse(data)
}

/** Pending count for the menu badge (admins only: they are the ones who decide). */
export async function countPending(ws: string): Promise<number> {
  const { count, error } = await requireSupabase()
    .from('expenses')
    .select('id', { count: 'exact', head: true })
    .eq('workspace_id', ws)
    .eq('status', 'em_aprovacao')
    .is('deleted_at', null)
  if (error) throw error
  return count ?? 0
}

const auditRowSchema = z.object({
  id: z.number(),
  at: z.string(),
  actor_name: z.string(),
  action: z.string(),
  entity_id: z.string().nullable(),
  summary: z.string(),
})

export interface Decision {
  id: number
  at: string
  decision: 'aprovado' | 'recusado'
  who: string
  title: string
  reason: string | null
  /** Amount in reais, when the expense still exists. */
  amount: string | number | null
}

/** Splits "Title — motivo: reason" written by the audit trigger. */
export function splitSummary(summary: string): { title: string; reason: string | null } {
  const i = summary.indexOf(' — motivo: ')
  if (i < 0) return { title: summary, reason: null }
  return { title: summary.slice(0, i), reason: summary.slice(i + ' — motivo: '.length) || null }
}

/** Approval decisions from the activity log (admin only: RLS returns nothing to others). */
export async function listDecisions(ws: string): Promise<Decision[]> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('audit_log')
    .select('id,at,actor_name,action,entity_id,summary')
    .eq('workspace_id', ws)
    .eq('entity', 'expenses')
    .in('action', ['Aprovou', 'Recusou'])
    .order('at', { ascending: false })
    .limit(15)
  if (error) throw error
  const rows = z.array(auditRowSchema).parse(data)

  const ids = [...new Set(rows.map((r) => r.entity_id).filter((v): v is string => v !== null))]
  const amounts = new Map<string, string | number>()
  if (ids.length > 0) {
    const res = await sb
      .from('expenses_view')
      .select('id,amount_brl')
      .eq('workspace_id', ws)
      .in('id', ids)
    if (res.error) throw res.error
    for (const r of z
      .array(z.object({ id: z.string(), amount_brl: z.union([z.string(), z.number()]) }))
      .parse(res.data)) {
      amounts.set(r.id, r.amount_brl)
    }
  }

  return rows.map((r) => {
    const { title, reason } = splitSummary(r.summary)
    return {
      id: r.id,
      at: r.at,
      decision: r.action === 'Aprovou' ? 'aprovado' : 'recusado',
      who: r.actor_name,
      title,
      reason,
      amount: r.entity_id ? (amounts.get(r.entity_id) ?? null) : null,
    }
  })
}

/** Decisions in the last 30 days, counted by the database. */
export async function countDecisions(ws: string): Promise<{ approved: number; rejected: number }> {
  const sb = requireSupabase()
  const since = new Date(Date.now() - THIRTY_DAYS_MS).toISOString()
  const count = async (action: string) => {
    const { count: n, error } = await sb
      .from('audit_log')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', ws)
      .eq('entity', 'expenses')
      .eq('action', action)
      .gte('at', since)
    if (error) throw error
    return n ?? 0
  }
  const [approved, rejected] = await Promise.all([count('Aprovou'), count('Recusou')])
  return { approved, rejected }
}

export async function approveExpense(id: string): Promise<void> {
  const { error } = await requireSupabase().rpc('approve_expense', { p_id: id })
  if (error) throw error
}

export async function rejectExpense(id: string, reason: string): Promise<void> {
  const { error } = await requireSupabase().rpc('reject_expense', {
    p_id: id,
    p_reason: reason,
  })
  if (error) throw error
}

export async function resubmitExpense(id: string): Promise<void> {
  const { error } = await requireSupabase().rpc('resubmit_expense', { p_id: id })
  if (error) throw error
}
