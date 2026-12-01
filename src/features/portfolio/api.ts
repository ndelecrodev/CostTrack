import { z } from 'zod'
import { requireSupabase } from '@/lib/supabase'

const money = z.union([z.string(), z.number()])

const overviewSchema = z.object({
  workspace_id: z.string(),
  workspace_name: z.string(),
  my_role: z.enum(['admin', 'gestor', 'leitor']),
  orcamento: money,
  realizado: money,
  a_pagar: money,
  saldo: money,
  uso_pct: money,
  em_aprovacao_qtd: z.number(),
  atrasados_qtd: z.number(),
  projetos_qtd: z.number(),
})
export type OverviewRow = z.infer<typeof overviewSchema>

export interface PortfolioFilter {
  from: string
  to: string
}

/** One row per active workspace the person belongs to; the database already applies their access. */
export async function fetchOverview(f: PortfolioFilter): Promise<OverviewRow[]> {
  const { data, error } = await requireSupabase().rpc('portfolio_overview', {
    p_from: f.from,
    p_to: f.to,
  })
  if (error) throw error
  return z.array(overviewSchema).parse(data)
}

const monthSchema = z.object({ month: z.string(), realizado: money, a_pagar: money })
export type MonthRow = z.infer<typeof monthSchema>

/** Monthly totals of one workspace (used to stack the chart by workspace). */
export async function fetchSpaceMonths(ws: string, f: PortfolioFilter): Promise<MonthRow[]> {
  const { data, error } = await requireSupabase().rpc('report_by_month', {
    p_ws: ws,
    p_from: f.from,
    p_to: f.to,
    p_project: null,
  })
  if (error) throw error
  return z.array(monthSchema).parse(data)
}

/** Each workspace keeps its own alert percentage. */
export async function fetchAlertThresholds(ids: string[]): Promise<Record<string, number>> {
  if (ids.length === 0) return {}
  const { data, error } = await requireSupabase()
    .from('workspace_settings')
    .select('workspace_id,alert_pct')
    .in('workspace_id', ids)
  if (error) throw error
  const rows = z.array(z.object({ workspace_id: z.string(), alert_pct: z.number() })).parse(data)
  return Object.fromEntries(rows.map((r) => [r.workspace_id, r.alert_pct]))
}
