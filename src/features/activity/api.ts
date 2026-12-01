import { z } from 'zod'
import { requireSupabase } from '@/lib/supabase'

const rowSchema = z.object({
  id: z.number(),
  at: z.string(),
  actor_id: z.string().nullable(),
  actor_name: z.string(),
  action: z.string(),
  entity: z.string(),
  entity_id: z.string().nullable(),
  summary: z.string(),
  details: z.unknown().nullable(),
})
export type ActivityRow = z.infer<typeof rowSchema>

export interface ActivityFilter {
  /** Person (user id) who made the change. Empty = everyone. */
  actor: string
  /** Exact action text ("Criou", "Aprovou"...). Empty = all. */
  action: string
  /** Table the change happened on ("expenses", "projects"...). Empty = all. */
  entity: string
  /** Free text in the summary. */
  q: string
  /** ISO dates, inclusive. */
  from: string
  to: string
  page: number
  size: number
}

export const EMPTY_FILTER: ActivityFilter = {
  actor: '',
  action: '',
  entity: '',
  q: '',
  from: '',
  to: '',
  page: 1,
  size: 25,
}

/** Characters that mean something to PostgREST filters or LIKE. */
const sanitize = (q: string) =>
  q
    .replace(/[,()*%_\\"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Activity of one workspace, newest first. The database only returns it to that workspace's admins. */
export async function fetchActivity(
  ws: string,
  f: ActivityFilter,
): Promise<{ rows: ActivityRow[]; total: number }> {
  let q = requireSupabase()
    .from('audit_log')
    .select('id,at,actor_id,actor_name,action,entity,entity_id,summary,details', { count: 'exact' })
    .eq('workspace_id', ws)
  if (f.actor) q = q.eq('actor_id', f.actor)
  if (f.action) q = q.eq('action', f.action)
  if (f.entity) q = q.eq('entity', f.entity)
  if (f.from) q = q.gte('at', `${f.from}T00:00:00`)
  if (f.to) q = q.lte('at', `${f.to}T23:59:59.999`)
  const text = sanitize(f.q)
  if (text) q = q.ilike('summary', `%${text}%`)
  const start = (f.page - 1) * f.size
  const { data, error, count } = await q
    .order('at', { ascending: false })
    .order('id', { ascending: false })
    .range(start, start + f.size - 1)
  if (error) throw error
  return { rows: z.array(rowSchema).parse(data), total: count ?? 0 }
}

export const EXPORT_LIMIT = 5000
const CHUNK = 1000

/** Every row that matches the filter (newest first), up to EXPORT_LIMIT. */
export async function fetchActivityForExport(
  ws: string,
  f: ActivityFilter,
): Promise<{ rows: ActivityRow[]; truncated: boolean }> {
  const rows: ActivityRow[] = []
  let total = 0
  for (let page = 1; rows.length < EXPORT_LIMIT; page++) {
    const res = await fetchActivity(ws, { ...f, page, size: CHUNK })
    total = res.total
    rows.push(...res.rows)
    if (res.rows.length < CHUNK) break
  }
  return { rows: rows.slice(0, EXPORT_LIMIT), truncated: total > EXPORT_LIMIT }
}
