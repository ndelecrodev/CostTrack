import Decimal from 'decimal.js'
import { z } from 'zod'
import { requireSupabase } from '@/lib/supabase'

const money = z.union([z.string(), z.number()])

/* ------------------------------ Categories ------------------------------ */

const categorySchema = z.object({ id: z.string(), name: z.string(), active: z.boolean() })
export type Category = z.infer<typeof categorySchema> & { expenses: number }

/** Categories with how many (non-deleted) expenses use each one. */
export async function fetchCategories(ws: string): Promise<Category[]> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('categories')
    .select('id,name,active')
    .eq('workspace_id', ws)
    .order('name')
  if (error) throw error
  const cats = z.array(categorySchema).parse(data)
  const counts = await Promise.all(
    cats.map(async (c) => {
      const res = await sb
        .from('expenses')
        .select('id', { count: 'exact', head: true })
        .eq('workspace_id', ws)
        .eq('category_id', c.id)
        .is('deleted_at', null)
      if (res.error) throw res.error
      return res.count ?? 0
    }),
  )
  return cats.map((c, i) => ({ ...c, expenses: counts[i] ?? 0 }))
}

export async function saveCategory(
  ws: string,
  input: { id: string | null; name: string; active: boolean },
): Promise<void> {
  const sb = requireSupabase()
  const res = input.id
    ? await sb
        .from('categories')
        .update({ name: input.name, active: input.active })
        .eq('workspace_id', ws)
        .eq('id', input.id)
    : await sb.from('categories').insert({ workspace_id: ws, name: input.name })
  if (res.error) throw res.error
}

/* ------------------------------- Vendors -------------------------------- */

const vendorSchema = z.object({
  id: z.string(),
  name: z.string(),
  default_currency: z.enum(['BRL', 'USD']),
})
const vendorExpenseSchema = z.object({ vendor_id: z.string().nullable(), amount_brl: money })

export interface VendorRow {
  id: string
  name: string
  currency: 'BRL' | 'USD'
  expenses: number
  total: Decimal
}

/** Pure aggregation (exact decimal math), so it can be tested without a database. */
export function aggregateVendors(
  vendors: z.infer<typeof vendorSchema>[],
  expenses: z.infer<typeof vendorExpenseSchema>[],
): VendorRow[] {
  const by = new Map<string, { n: number; total: Decimal }>()
  for (const e of expenses) {
    if (!e.vendor_id) continue
    const cur = by.get(e.vendor_id) ?? { n: 0, total: new Decimal(0) }
    by.set(e.vendor_id, { n: cur.n + 1, total: cur.total.plus(e.amount_brl) })
  }
  return vendors.map((v) => ({
    id: v.id,
    name: v.name,
    currency: v.default_currency,
    expenses: by.get(v.id)?.n ?? 0,
    total: by.get(v.id)?.total ?? new Decimal(0),
  }))
}

export const VENDOR_SCAN_LIMIT = 5000

/** Vendors with totals for the given period (counts only expenses in that range). */
export async function fetchVendors(
  ws: string,
  from: string,
  to: string,
): Promise<{ rows: VendorRow[]; truncated: boolean }> {
  const sb = requireSupabase()
  const [vendors, expenses] = await Promise.all([
    sb.from('vendors').select('id,name,default_currency').eq('workspace_id', ws).order('name'),
    sb
      .from('expenses')
      .select('vendor_id,amount_brl')
      .eq('workspace_id', ws)
      .is('deleted_at', null)
      .not('vendor_id', 'is', null)
      .gte('occurred_on', from)
      .lte('occurred_on', to)
      .limit(VENDOR_SCAN_LIMIT),
  ])
  if (vendors.error) throw vendors.error
  if (expenses.error) throw expenses.error
  const ex = z.array(vendorExpenseSchema).parse(expenses.data)
  return {
    rows: aggregateVendors(z.array(vendorSchema).parse(vendors.data), ex),
    truncated: ex.length >= VENDOR_SCAN_LIMIT,
  }
}

/* ----------------------------- Preferences ------------------------------ */

const settingsSchema = z.object({
  approval_required: z.boolean(),
  approval_limit: money,
  alert_pct: z.number(),
  default_usd_rate: money,
})
export type Settings = z.infer<typeof settingsSchema>

export async function fetchSettings(ws: string): Promise<Settings> {
  const { data, error } = await requireSupabase()
    .from('workspace_settings')
    .select('approval_required,approval_limit,alert_pct,default_usd_rate')
    .eq('workspace_id', ws)
    .single()
  if (error) throw error
  return settingsSchema.parse(data)
}

export interface SettingsPayload {
  approval_required: boolean
  approval_limit: string
  alert_pct: number
  default_usd_rate: string
}

export async function saveSettings(ws: string, p: SettingsPayload): Promise<void> {
  const { error } = await requireSupabase()
    .from('workspace_settings')
    .update(p)
    .eq('workspace_id', ws)
  if (error) throw error
}
