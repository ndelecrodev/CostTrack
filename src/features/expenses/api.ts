import { z } from 'zod'
import { requireSupabase } from '@/lib/supabase'
import { receiptContentType, sanitizeFileName } from './receipt'
import { SORT_COLUMN, sanitizeSearch, type ListParams } from './filters'
import { periodRange } from '@/lib/dates'
import type { ExpensePayload } from './form'

const money = z.union([z.string(), z.number()])

export const expenseRowSchema = z.object({
  id: z.string(),
  workspace_id: z.string(),
  project_id: z.string(),
  category_id: z.string(),
  vendor_id: z.string().nullable(),
  description: z.string(),
  occurred_on: z.string(),
  due_date: z.string().nullable(),
  amount_original: money,
  currency: z.enum(['BRL', 'USD']),
  fx_rate: money.nullable(),
  amount_brl: money,
  status: z.enum(['em_aprovacao', 'recusado', 'a_pagar', 'pago']),
  status_display: z.enum(['em_aprovacao', 'recusado', 'a_pagar', 'pago', 'atrasado']),
  paid_on: z.string().nullable(),
  recurrence: z.enum(['none', 'monthly', 'yearly', 'installments']),
  installments_total: z.number().nullable(),
  installment_number: z.number().nullable(),
  notes: z.string().nullable(),
  receipt_path: z.string().nullable(),
  rejection_reason: z.string().nullable(),
  created_by: z.string(),
  created_at: z.string(),
  project_name: z.string(),
  category_name: z.string(),
  vendor_name: z.string().nullable(),
  created_by_name: z.string().nullable(),
})

export type ExpenseRow = z.infer<typeof expenseRowSchema>

export interface ExpensePage {
  rows: ExpenseRow[]
  total: number
}

/** One page of the expense list, always scoped to the given workspace. */
export async function listExpenses(ws: string, p: ListParams): Promise<ExpensePage> {
  let q = requireSupabase()
    .from('expenses_view')
    .select('*', { count: 'exact' })
    .eq('workspace_id', ws)

  if (p.project) q = q.eq('project_id', p.project)
  if (p.category) q = q.eq('category_id', p.category)
  if (p.status) q = q.eq('status_display', p.status)
  const custom = p.dateFrom !== undefined || p.dateTo !== undefined
  const { from, to } = custom
    ? { from: p.dateFrom ?? null, to: p.dateTo ?? null }
    : periodRange(p.period)
  if (from) q = q.gte('occurred_on', from)
  if (to) q = q.lte('occurred_on', to)
  const search = sanitizeSearch(p.q)
  if (search) q = q.or(`description.ilike.%${search}%,vendor_name.ilike.%${search}%`)

  const start = (p.page - 1) * p.size
  const { data, error, count } = await q
    .order(SORT_COLUMN[p.sort], { ascending: p.dir === 'asc' })
    .order('created_at', { ascending: false })
    .order('id')
    .range(start, start + p.size - 1)
  if (error) throw error
  return { rows: z.array(expenseRowSchema).parse(data), total: count ?? 0 }
}

export async function getExpense(ws: string, id: string): Promise<ExpenseRow | null> {
  const { data, error } = await requireSupabase()
    .from('expenses_view')
    .select('*')
    .eq('workspace_id', ws)
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  return data ? expenseRowSchema.parse(data) : null
}

const lookupsSchema = z.object({
  projects: z.array(z.object({ id: z.string(), name: z.string(), archived: z.boolean() })),
  categories: z.array(z.object({ id: z.string(), name: z.string(), active: z.boolean() })),
  vendors: z.array(
    z.object({ id: z.string(), name: z.string(), default_currency: z.enum(['BRL', 'USD']) }),
  ),
  settings: z.object({
    approval_required: z.boolean(),
    approval_limit: money,
    default_usd_rate: money,
    alert_pct: z.number(),
  }),
})

export type Lookups = z.infer<typeof lookupsSchema>

/** Projects, categories, vendors and rules used by the filters and the form (one workspace). */
export async function fetchLookups(ws: string): Promise<Lookups> {
  const sb = requireSupabase()
  const [projects, categories, vendors, settings] = await Promise.all([
    sb.from('projects').select('id,name,archived').eq('workspace_id', ws).order('name'),
    sb.from('categories').select('id,name,active').eq('workspace_id', ws).order('name'),
    sb.from('vendors').select('id,name,default_currency').eq('workspace_id', ws).order('name'),
    sb
      .from('workspace_settings')
      .select('approval_required,approval_limit,default_usd_rate,alert_pct')
      .eq('workspace_id', ws)
      .single(),
  ])
  for (const r of [projects, categories, vendors, settings]) if (r.error) throw r.error
  return lookupsSchema.parse({
    projects: projects.data,
    categories: categories.data,
    vendors: vendors.data,
    settings: settings.data,
  })
}

async function resolveVendorId(
  ws: string,
  name: string,
  vendors: Lookups['vendors'],
  currency: 'BRL' | 'USD',
): Promise<string | null> {
  const clean = name.trim()
  if (clean === '') return null
  const found = vendors.find((v) => v.name.toLowerCase() === clean.toLowerCase())
  if (found) return found.id
  const { data, error } = await requireSupabase()
    .from('vendors')
    .insert({ workspace_id: ws, name: clean, default_currency: currency })
    .select('id')
    .single()
  if (error) throw error
  return z.object({ id: z.string() }).parse(data).id
}

export interface SaveResult {
  id: string
  /** Status the database decided (e.g. em_aprovacao above the approval limit). */
  status: ExpenseRow['status']
  /** Set when the expense was saved but creating the repetitions failed. */
  expansionError?: unknown
}

const savedSchema = z.object({
  id: z.string(),
  status: z.enum(['em_aprovacao', 'recusado', 'a_pagar', 'pago']),
})

export async function createExpense(
  ws: string,
  payload: ExpensePayload,
  vendors: Lookups['vendors'],
): Promise<SaveResult> {
  const sb = requireSupabase()
  const vendorId = await resolveVendorId(ws, payload.vendorName, vendors, payload.currency)
  const { data, error } = await sb
    .from('expenses')
    .insert({
      workspace_id: ws,
      project_id: payload.project_id,
      category_id: payload.category_id,
      vendor_id: vendorId,
      description: payload.description,
      occurred_on: payload.occurred_on,
      due_date: payload.due_date,
      amount_original: payload.amount_original,
      currency: payload.currency,
      fx_rate: payload.fx_rate,
      status: payload.status,
      recurrence: payload.recurrence,
      installments_total: payload.installments_total,
      notes: payload.notes,
    })
    .select('id,status')
    .single()
  if (error) throw error
  const saved = savedSchema.parse(data)

  if (payload.recurrence === 'none') return saved
  const exp = await sb.rpc('expand_recurrence', { p_expense_id: saved.id })
  return exp.error ? { ...saved, expansionError: exp.error } : saved
}

export async function updateExpense(
  ws: string,
  id: string,
  payload: ExpensePayload,
  vendors: Lookups['vendors'],
): Promise<SaveResult> {
  const vendorId = await resolveVendorId(ws, payload.vendorName, vendors, payload.currency)
  const { data, error } = await requireSupabase()
    .from('expenses')
    .update({
      project_id: payload.project_id,
      category_id: payload.category_id,
      vendor_id: vendorId,
      description: payload.description,
      occurred_on: payload.occurred_on,
      due_date: payload.due_date,
      amount_original: payload.amount_original,
      currency: payload.currency,
      fx_rate: payload.fx_rate,
      notes: payload.notes,
    })
    .eq('workspace_id', ws)
    .eq('id', id)
    .select('id,status')
    .single()
  if (error) throw error
  return savedSchema.parse(data)
}

export async function setExpensesPaid(ids: string[], paid: boolean): Promise<number> {
  const { data, error } = await requireSupabase().rpc('set_expense_paid', {
    p_ids: ids,
    p_paid: paid,
  })
  if (error) throw error
  return z.number().parse(data)
}

export async function deleteExpenses(ids: string[]): Promise<number> {
  const { data, error } = await requireSupabase().rpc('delete_expenses', { p_ids: ids })
  if (error) throw error
  return z.number().parse(data)
}

export async function restoreExpenses(ids: string[]): Promise<number> {
  const { data, error } = await requireSupabase().rpc('restore_expenses', { p_ids: ids })
  if (error) throw error
  return z.number().parse(data)
}

/* ---------------------------- Receipts (private bucket) ---------------------------- */

const BUCKET = 'receipts'

/** `<workspace_id>/<expense_id>/<sanitized-file-name>` as required by the storage policies. */
export function receiptPath(ws: string, expenseId: string, fileName: string): string {
  return `${ws}/${expenseId}/${sanitizeFileName(fileName)}`
}

/** Uploads the file and links it to the expense. Replaces (and cleans up) a previous file. */
export async function saveReceipt(
  ws: string,
  expenseId: string,
  file: File,
  previousPath: string | null,
): Promise<string> {
  const sb = requireSupabase()
  const contentType = receiptContentType(file)
  if (!contentType) throw new Error('Tipo de arquivo não permitido')
  const path = receiptPath(ws, expenseId, file.name)

  const up = await sb.storage.from(BUCKET).upload(path, file, {
    contentType,
    upsert: previousPath === path,
  })
  if (up.error) throw up.error

  const { error } = await sb
    .from('expenses')
    .update({ receipt_path: path })
    .eq('workspace_id', ws)
    .eq('id', expenseId)
  if (error) throw error

  if (previousPath && previousPath !== path) {
    await sb.storage.from(BUCKET).remove([previousPath])
  }
  return path
}

export async function removeReceipt(ws: string, expenseId: string, path: string): Promise<void> {
  const sb = requireSupabase()
  const { error } = await sb
    .from('expenses')
    .update({ receipt_path: null })
    .eq('workspace_id', ws)
    .eq('id', expenseId)
  if (error) throw error
  await sb.storage.from(BUCKET).remove([path])
}

/** Temporary link (1 hour). Never store or log it. */
export async function signedReceiptUrl(path: string, download?: string): Promise<string> {
  const { data, error } = await requireSupabase()
    .storage.from(BUCKET)
    .createSignedUrl(path, 3600, download ? { download } : undefined)
  if (error) throw error
  return data.signedUrl
}

/** Rows for an explicit set of ids (the "selected" scope of the export), always inside one workspace. */
export async function fetchExpensesByIds(ws: string, ids: string[]): Promise<ExpenseRow[]> {
  const out: ExpenseRow[] = []
  // Keep each request small enough for the URL.
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await requireSupabase()
      .from('expenses_view')
      .select('*')
      .eq('workspace_id', ws)
      .in('id', ids.slice(i, i + 100))
    if (error) throw error
    out.push(...z.array(expenseRowSchema).parse(data))
  }
  return out
}

/** Temporary links for many receipts at once (used only when the person asks for links in the export). */
export async function signedReceiptUrls(
  paths: string[],
  seconds: number,
): Promise<Record<string, string>> {
  if (paths.length === 0) return {}
  const { data, error } = await requireSupabase()
    .storage.from(BUCKET)
    .createSignedUrls(paths, seconds)
  if (error) throw error
  const out: Record<string, string> = {}
  for (const r of data) if (r.path && r.signedUrl) out[r.path] = r.signedUrl
  return out
}
