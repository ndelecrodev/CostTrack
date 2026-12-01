import type { PeriodPreset } from '@/lib/dates'
import type { ExpenseStatus } from '@/components/StatusChip'

export type SortKey = 'data' | 'descricao' | 'projeto' | 'categoria' | 'status' | 'valor'
export type SortDir = 'asc' | 'desc'

export const PAGE_SIZES = [10, 15, 25] as const

export interface ListParams {
  q: string
  project: string
  category: string
  status: ExpenseStatus | ''
  period: PeriodPreset
  sort: SortKey
  dir: SortDir
  page: number
  size: number
  /** Explicit date range (exports); when set it replaces period. Not part of the URL. */
  dateFrom?: string | null
  dateTo?: string | null
}

export const DEFAULT_PARAMS: ListParams = {
  q: '',
  project: '',
  category: '',
  status: '',
  period: 'todos',
  sort: 'data',
  dir: 'desc',
  page: 1,
  size: 10,
}

export const SORT_COLUMN: Record<SortKey, string> = {
  data: 'occurred_on',
  descricao: 'description',
  projeto: 'project_name',
  categoria: 'category_name',
  status: 'status_display',
  valor: 'amount_brl',
}

const STATUSES: ExpenseStatus[] = ['pago', 'a_pagar', 'atrasado', 'em_aprovacao', 'recusado']
const PERIODS: PeriodPreset[] = ['todos', 'mes', '3m', 'ano']
const SORTS = Object.keys(SORT_COLUMN) as SortKey[]
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function oneOf<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return allowed.find((a) => a === value) ?? fallback
}

/** Reads the list state from the URL. Anything invalid falls back to the default. */
export function parseParams(sp: URLSearchParams): ListParams {
  const page = Number(sp.get('pagina'))
  const size = Number(sp.get('por'))
  const project = sp.get('projeto') ?? ''
  const category = sp.get('categoria') ?? ''
  return {
    q: (sp.get('q') ?? '').slice(0, 100),
    project: UUID.test(project) ? project : '',
    category: UUID.test(category) ? category : '',
    status: oneOf(sp.get('status'), STATUSES, '' as ExpenseStatus | '') as ExpenseStatus | '',
    period: oneOf(sp.get('periodo'), PERIODS, DEFAULT_PARAMS.period),
    sort: oneOf(sp.get('ordem'), SORTS, DEFAULT_PARAMS.sort),
    dir: oneOf(sp.get('dir'), ['asc', 'desc'] as const, DEFAULT_PARAMS.dir),
    page: Number.isInteger(page) && page >= 1 ? page : 1,
    size: PAGE_SIZES.find((s) => s === size) ?? DEFAULT_PARAMS.size,
  }
}

/** Writes only non-default values, keeping URLs short and shareable. */
export function toSearchParams(p: ListParams): URLSearchParams {
  const sp = new URLSearchParams()
  const d = DEFAULT_PARAMS
  if (p.q) sp.set('q', p.q)
  if (p.project) sp.set('projeto', p.project)
  if (p.category) sp.set('categoria', p.category)
  if (p.status) sp.set('status', p.status)
  if (p.period !== d.period) sp.set('periodo', p.period)
  if (p.sort !== d.sort) sp.set('ordem', p.sort)
  if (p.dir !== d.dir) sp.set('dir', p.dir)
  if (p.page !== d.page) sp.set('pagina', String(p.page))
  if (p.size !== d.size) sp.set('por', String(p.size))
  return sp
}

export function hasActiveFilters(p: ListParams): boolean {
  return Boolean(p.q || p.project || p.category || p.status || p.period !== 'todos')
}

/** Characters that have meaning in a PostgREST `or(...)` filter or in LIKE patterns. */
export function sanitizeSearch(q: string): string {
  return q
    .replace(/[,()*%_\\"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
