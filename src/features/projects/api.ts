import { z } from 'zod'
import { requireSupabase } from '@/lib/supabase'

const money = z.union([z.string(), z.number()])

/** Whole project life: summaries are not tied to a filter period on the Projects screen. */
export const ALL_FROM = '2000-01-01'
export const ALL_TO = '2100-12-31'

const projectRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  start_date: z.string().nullable(),
  end_date: z.string().nullable(),
  budget_total: money,
  archived: z.boolean(),
})

const summarySchema = z.object({
  project_id: z.string(),
  orcamento: money,
  realizado: money,
  a_pagar: money,
  saldo: money,
  uso_pct: money,
})

const budgetRowSchema = z.object({
  project_id: z.string(),
  category_id: z.string(),
  amount: money,
  categories: z.preprocess(
    (v) => (Array.isArray(v) ? v[0] : v),
    z.object({ name: z.string() }).nullable(),
  ),
})

export interface ProjectListItem {
  id: string
  name: string
  description: string | null
  startDate: string | null
  endDate: string | null
  archived: boolean
  budget: string | number
  /** Null for archived projects: reports only cover active ones. */
  summary: {
    realizado: string | number
    aPagar: string | number
    saldo: string | number
    usoPct: string | number
  } | null
  topCategory: string | null
}

/** All projects of the workspace with totals from `report_by_project` and the largest budget category. */
export async function fetchProjects(ws: string): Promise<ProjectListItem[]> {
  const sb = requireSupabase()
  const [projects, summaries, budgets] = await Promise.all([
    sb
      .from('projects')
      .select('id,name,description,start_date,end_date,budget_total,archived')
      .eq('workspace_id', ws)
      .order('name'),
    sb.rpc('report_by_project', { p_ws: ws, p_from: ALL_FROM, p_to: ALL_TO }),
    sb
      .from('project_budgets')
      .select('project_id,category_id,amount,categories(name)')
      .eq('workspace_id', ws),
  ])
  for (const r of [projects, summaries, budgets]) if (r.error) throw r.error

  const sums = new Map(
    z
      .array(summarySchema)
      .parse(summaries.data)
      .map((s) => [s.project_id, s] as const),
  )
  const top = new Map<string, { name: string; amount: number }>()
  for (const b of z.array(budgetRowSchema).parse(budgets.data)) {
    const amount = Number(b.amount)
    const cur = top.get(b.project_id)
    if (b.categories && (!cur || amount > cur.amount)) {
      top.set(b.project_id, { name: b.categories.name, amount })
    }
  }

  return z
    .array(projectRowSchema)
    .parse(projects.data)
    .map<ProjectListItem>((p) => {
      const s = sums.get(p.id)
      return {
        id: p.id,
        name: p.name,
        description: p.description,
        startDate: p.start_date,
        endDate: p.end_date,
        archived: p.archived,
        budget: p.budget_total,
        summary: s
          ? { realizado: s.realizado, aPagar: s.a_pagar, saldo: s.saldo, usoPct: s.uso_pct }
          : null,
        topCategory: top.get(p.id)?.name ?? null,
      }
    })
}

export interface ProjectDetail {
  project: ProjectListItem
  /** Budget per category, for the edit form. */
  budgets: Record<string, string | number>
}

export async function fetchProject(ws: string, id: string): Promise<ProjectDetail | null> {
  const sb = requireSupabase()
  const [pr, sums, budgets] = await Promise.all([
    sb
      .from('projects')
      .select('id,name,description,start_date,end_date,budget_total,archived')
      .eq('workspace_id', ws)
      .eq('id', id)
      .maybeSingle(),
    sb.rpc('report_by_project', { p_ws: ws, p_from: ALL_FROM, p_to: ALL_TO, p_project: id }),
    sb
      .from('project_budgets')
      .select('project_id,category_id,amount,categories(name)')
      .eq('workspace_id', ws)
      .eq('project_id', id),
  ])
  for (const r of [pr, sums, budgets]) if (r.error) throw r.error
  if (!pr.data) return null

  const p = projectRowSchema.parse(pr.data)
  const s = z.array(summarySchema).parse(sums.data)[0]
  const rows = z.array(budgetRowSchema).parse(budgets.data)
  const top = rows.reduce<(typeof rows)[number] | null>(
    (best, r) => (!best || Number(r.amount) > Number(best.amount) ? r : best),
    null,
  )
  return {
    project: {
      id: p.id,
      name: p.name,
      description: p.description,
      startDate: p.start_date,
      endDate: p.end_date,
      archived: p.archived,
      budget: p.budget_total,
      summary: s
        ? { realizado: s.realizado, aPagar: s.a_pagar, saldo: s.saldo, usoPct: s.uso_pct }
        : null,
      topCategory: top?.categories?.name ?? null,
    },
    budgets: Object.fromEntries(rows.map((r) => [r.category_id, r.amount])),
  }
}

const categoryReportSchema = z.object({
  category_id: z.string(),
  category_name: z.string(),
  orcamento: money,
  realizado: money,
  a_pagar: money,
  uso_pct: money,
})

export type CategoryReportRow = z.infer<typeof categoryReportSchema>

export async function fetchProjectCategories(ws: string, id: string): Promise<CategoryReportRow[]> {
  const { data, error } = await requireSupabase().rpc('report_by_category', {
    p_ws: ws,
    p_from: ALL_FROM,
    p_to: ALL_TO,
    p_project: id,
  })
  if (error) throw error
  return z
    .array(categoryReportSchema)
    .parse(data)
    .filter((c) => Number(c.orcamento) > 0 || Number(c.realizado) > 0 || Number(c.a_pagar) > 0)
}

export interface ProjectPayload {
  name: string
  description: string | null
  start_date: string
  end_date: string
  budget_total: string
  archived: boolean
  budgets: { category_id: string; amount: string }[]
}

export async function saveProject(
  ws: string,
  id: string | null,
  payload: ProjectPayload,
): Promise<string> {
  const { data, error } = await requireSupabase().rpc('save_project', {
    p_ws: ws,
    p_id: id,
    p_data: payload,
  })
  if (error) throw error
  return z.string().parse(data)
}
