import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Space } from '@/features/workspaces/api'
import {
  approveExpense,
  countDecisions,
  countPending,
  listDecisions,
  listQueue,
  rejectExpense,
  resubmitExpense,
} from './api'

/** Every key starts with ['approvals', workspace] so a save elsewhere refreshes all of them. */
export const approvalKeys = {
  queue: (ws: string, scope: string) => ['approvals', ws, 'queue', scope] as const,
  decisions: (ws: string) => ['approvals', ws, 'decisions'] as const,
  counts: (ws: string) => ['approvals', ws, 'decision-counts'] as const,
  pending: (ws: string) => ['approvals', ws, 'pending-count'] as const,
}

/** Pending counts for the menu badge, only for workspaces where this person is an admin. */
export function usePendingCounts(spaces: Space[]): Record<string, number> {
  const admin = spaces.filter((s) => s.role === 'admin' && !s.archived)
  const results = useQueries({
    queries: admin.map((s) => ({
      queryKey: approvalKeys.pending(s.id),
      queryFn: () => countPending(s.id),
      refetchInterval: 60_000,
      staleTime: 30_000,
    })),
  })
  const out: Record<string, number> = {}
  admin.forEach((s, i) => {
    out[s.id] = results[i]?.data ?? 0
  })
  return out
}

/** `onlyMine` narrows the queue to the person's own requests (gestor). */
export function useQueue(ws: string, userId: string, onlyMine: boolean) {
  return useQuery({
    queryKey: approvalKeys.queue(ws, onlyMine ? userId : 'all'),
    queryFn: () => listQueue(ws, onlyMine ? userId : null),
  })
}

export function useDecisions(ws: string, enabled: boolean) {
  return useQuery({
    queryKey: approvalKeys.decisions(ws),
    queryFn: () => listDecisions(ws),
    enabled,
  })
}

export function useDecisionCounts(ws: string, enabled: boolean) {
  return useQuery({ queryKey: approvalKeys.counts(ws), queryFn: () => countDecisions(ws), enabled })
}

function useRefreshAll(ws: string) {
  const qc = useQueryClient()
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['approvals', ws] }),
      qc.invalidateQueries({ queryKey: ['expenses', ws] }),
      qc.invalidateQueries({ queryKey: ['dashboard', ws] }),
      qc.invalidateQueries({ queryKey: ['portfolio'] }),
    ])
}

export function useApprove(ws: string) {
  const refresh = useRefreshAll(ws)
  return useMutation({ mutationFn: (id: string) => approveExpense(id), onSuccess: refresh })
}

export function useReject(ws: string) {
  const refresh = useRefreshAll(ws)
  return useMutation({
    mutationFn: (v: { id: string; reason: string }) => rejectExpense(v.id, v.reason),
    onSuccess: refresh,
  })
}

export function useResubmit(ws: string) {
  const refresh = useRefreshAll(ws)
  return useMutation({ mutationFn: (id: string) => resubmitExpense(id), onSuccess: refresh })
}
