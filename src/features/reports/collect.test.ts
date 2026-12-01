import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExpenseRow } from '@/features/expenses/api'
import { DEFAULT_PARAMS } from '@/features/expenses/filters'
import {
  ExportTooLargeError,
  MAX_EXPORT_ROWS,
  fetchAllExpenses,
  fetchPayables,
  fetchSelected,
  periodLabel,
} from './collect'

const api = vi.hoisted(() => ({
  listExpenses: vi.fn(),
  fetchExpensesByIds: vi.fn(),
  signedReceiptUrls: vi.fn(),
}))
vi.mock('@/features/expenses/api', () => api)

const r = (id: string, due: string | null): ExpenseRow => ({ id, due_date: due }) as ExpenseRow

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
})

describe('fetchAllExpenses', () => {
  it('pages through every chunk and reports progress', async () => {
    const pages = [
      { rows: [r('1', null), r('2', null)], total: 3 },
      { rows: [r('3', null)], total: 3 },
    ]
    api.listExpenses.mockImplementation(() => Promise.resolve(pages.shift()))
    const progress = vi.fn()
    const rows = await fetchAllExpenses('ws', DEFAULT_PARAMS, progress)
    expect(rows.map((x) => x.id)).toEqual(['1', '2', '3'])
    expect(api.listExpenses).toHaveBeenNthCalledWith(
      1,
      'ws',
      expect.objectContaining({ page: 1, size: 1000 }),
    )
    expect(api.listExpenses).toHaveBeenNthCalledWith(2, 'ws', expect.objectContaining({ page: 2 }))
    expect(progress).toHaveBeenLastCalledWith(3, 3)
  })

  it('stops with a clear error when the result is beyond the safety cap', async () => {
    api.listExpenses.mockResolvedValue({ rows: [], total: MAX_EXPORT_ROWS + 1 })
    await expect(fetchAllExpenses('ws', DEFAULT_PARAMS)).rejects.toBeInstanceOf(ExportTooLargeError)
  })

  it('returns an empty list when nothing matches', async () => {
    api.listExpenses.mockResolvedValue({ rows: [], total: 0 })
    expect(await fetchAllExpenses('ws', DEFAULT_PARAMS)).toEqual([])
  })
})

describe('fetchPayables', () => {
  it('merges "a pagar" and "atrasado" ordered by due date, rows without one last', async () => {
    api.listExpenses.mockImplementation((_ws: string, p: { status: string }) =>
      Promise.resolve(
        p.status === 'atrasado'
          ? { rows: [r('late', '2026-11-01')], total: 1 }
          : { rows: [r('soon', '2026-12-15'), r('none', null), r('mid', '2026-12-01')], total: 3 },
      ),
    )
    const rows = await fetchPayables('ws', {
      from: '2026-01-01',
      to: '2026-12-31',
      project: '',
      projectLabel: 'x',
    })
    expect(rows.map((x) => x.id)).toEqual(['late', 'mid', 'soon', 'none'])
    expect(api.listExpenses.mock.calls.map((c) => (c[1] as { dateFrom: string }).dateFrom)).toEqual(
      ['2026-01-01', '2026-01-01'],
    )
  })
})

describe('fetchSelected', () => {
  it('keeps the order the person selected', async () => {
    api.fetchExpensesByIds.mockResolvedValue([r('b', null), r('a', null)])
    const rows = await fetchSelected('ws', ['a', 'b'])
    expect(rows.map((x) => x.id)).toEqual(['a', 'b'])
  })
})

describe('periodLabel', () => {
  it('describes closed and open ranges', () => {
    expect(periodLabel({ from: '2026-07-01', to: '2026-12-31' })).toBe('01/07/2026 a 31/12/2026')
    expect(periodLabel({ from: null, to: null })).toBe('Todo o período')
    expect(periodLabel({ from: '2026-07-01', to: null })).toBe('a partir de 01/07/2026')
  })
})
