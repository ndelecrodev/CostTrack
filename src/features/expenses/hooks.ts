import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ListParams } from './filters'
import type { ExpensePayload } from './form'
import {
  createExpense,
  deleteExpenses,
  fetchLookups,
  getExpense,
  listExpenses,
  removeReceipt,
  restoreExpenses,
  saveReceipt,
  setExpensesPaid,
  signedReceiptUrl,
  updateExpense,
  type Lookups,
} from './api'

/** Every key starts with the workspace id so a switch can never show another space's data. */
export const expenseKeys = {
  all: (ws: string) => ['expenses', ws] as const,
  list: (ws: string, p: ListParams) => ['expenses', ws, 'list', p] as const,
  one: (ws: string, id: string) => ['expenses', ws, 'one', id] as const,
  lookups: (ws: string) => ['expenses', ws, 'lookups'] as const,
  receipt: (ws: string, path: string) => ['expenses', ws, 'receipt', path] as const,
}

export function useExpenseList(ws: string, params: ListParams) {
  return useQuery({
    queryKey: expenseKeys.list(ws, params),
    queryFn: () => listExpenses(ws, params),
    placeholderData: keepPreviousData,
  })
}

export function useExpense(ws: string, id: string | undefined) {
  return useQuery({
    queryKey: expenseKeys.one(ws, id ?? ''),
    queryFn: () => getExpense(ws, id as string),
    enabled: Boolean(id),
  })
}

export function useLookups(ws: string) {
  return useQuery({ queryKey: expenseKeys.lookups(ws), queryFn: () => fetchLookups(ws) })
}

/** Refreshes lists and anything that sums expenses (dashboard, reports, approvals). */
function useRefresh(ws: string) {
  const qc = useQueryClient()
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: expenseKeys.all(ws) }),
      qc.invalidateQueries({ queryKey: ['dashboard', ws] }),
      qc.invalidateQueries({ queryKey: ['approvals', ws] }),
      qc.invalidateQueries({ queryKey: ['portfolio'] }),
    ])
}

export function useSaveExpense(ws: string) {
  const refresh = useRefresh(ws)
  return useMutation({
    mutationFn: (v: { id?: string; payload: ExpensePayload; vendors: Lookups['vendors'] }) =>
      v.id
        ? updateExpense(ws, v.id, v.payload, v.vendors)
        : createExpense(ws, v.payload, v.vendors),
    onSuccess: refresh,
  })
}

export function useSetPaid(ws: string) {
  const refresh = useRefresh(ws)
  return useMutation({
    mutationFn: (v: { ids: string[]; paid: boolean }) => setExpensesPaid(v.ids, v.paid),
    onSuccess: refresh,
  })
}

export function useDeleteExpenses(ws: string) {
  const refresh = useRefresh(ws)
  return useMutation({ mutationFn: (ids: string[]) => deleteExpenses(ids), onSuccess: refresh })
}

export function useRestoreExpenses(ws: string) {
  const refresh = useRefresh(ws)
  return useMutation({ mutationFn: (ids: string[]) => restoreExpenses(ids), onSuccess: refresh })
}

export function useSaveReceipt(ws: string) {
  const refresh = useRefresh(ws)
  return useMutation({
    mutationFn: (v: { expenseId: string; file: File; previousPath: string | null }) =>
      saveReceipt(ws, v.expenseId, v.file, v.previousPath),
    onSuccess: refresh,
  })
}

export function useRemoveReceipt(ws: string) {
  const refresh = useRefresh(ws)
  return useMutation({
    mutationFn: (v: { expenseId: string; path: string }) => removeReceipt(ws, v.expenseId, v.path),
    onSuccess: refresh,
  })
}

/** Signed links last 1 hour, so refetch well before that and never keep them across sessions. */
export function useReceiptUrl(ws: string, path: string | null) {
  return useQuery({
    queryKey: expenseKeys.receipt(ws, path ?? ''),
    queryFn: () => signedReceiptUrl(path as string),
    enabled: path !== null,
    staleTime: 30 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  })
}
