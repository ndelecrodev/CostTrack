import { z } from 'zod'
import { requireSupabase } from '@/lib/supabase'

const money = z.union([z.string(), z.number()])

const kpisSchema = z.object({
  orcamento: money,
  realizado: money,
  a_pagar: money,
  em_aprovacao: money,
  em_aprovacao_qtd: z.number(),
  saldo: money,
  atrasados_qtd: z.number(),
  atrasados_valor: money,
  sem_comprovante_qtd: z.number(),
})
export type Kpis = z.infer<typeof kpisSchema>

const monthSchema = z.object({ month: z.string(), realizado: money, a_pagar: money })
export type MonthRow = z.infer<typeof monthSchema>

const categorySchema = z.object({
  category_id: z.string(),
  category_name: z.string(),
  orcamento: money,
  realizado: money,
  a_pagar: money,
})
export type CategoryRow = z.infer<typeof categorySchema>

const projectSchema = z.object({
  project_id: z.string(),
  project_name: z.string(),
  orcamento: money,
  realizado: money,
  a_pagar: money,
  saldo: money,
  uso_pct: money,
})
export type ProjectRow = z.infer<typeof projectSchema>

export interface DashboardFilter {
  from: string
  to: string
  /** Empty string = all projects. */
  project: string
}

function args(ws: string, f: DashboardFilter) {
  return {
    p_ws: ws,
    p_from: f.from,
    p_to: f.to,
    p_project: f.project === '' ? null : f.project,
  }
}

/** Official totals come straight from the database functions, never summed on screen. */
export async function fetchKpis(ws: string, f: DashboardFilter): Promise<Kpis> {
  const { data, error } = await requireSupabase().rpc('dashboard_kpis', args(ws, f))
  if (error) throw error
  const row = z.array(kpisSchema).parse(data)[0]
  // No active project overlapping the period: the function returns no row.
  return (
    row ?? {
      orcamento: 0,
      realizado: 0,
      a_pagar: 0,
      em_aprovacao: 0,
      em_aprovacao_qtd: 0,
      saldo: 0,
      atrasados_qtd: 0,
      atrasados_valor: 0,
      sem_comprovante_qtd: 0,
    }
  )
}

export async function fetchByMonth(ws: string, f: DashboardFilter): Promise<MonthRow[]> {
  const { data, error } = await requireSupabase().rpc('report_by_month', args(ws, f))
  if (error) throw error
  return z.array(monthSchema).parse(data)
}

export async function fetchByCategory(ws: string, f: DashboardFilter): Promise<CategoryRow[]> {
  const { data, error } = await requireSupabase().rpc('report_by_category', args(ws, f))
  if (error) throw error
  return z.array(categorySchema).parse(data)
}

export async function fetchByProject(ws: string, f: DashboardFilter): Promise<ProjectRow[]> {
  const { data, error } = await requireSupabase().rpc('report_by_project', args(ws, f))
  if (error) throw error
  return z.array(projectSchema).parse(data)
}
