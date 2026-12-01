import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/AuthProvider'
import { createWorkspace, fetchAccount, fetchSpaceStats, updateWorkspace } from './api'

/** Account data is per person (not per workspace); the key carries the user id. */
export function useAccount() {
  const { userId } = useAuth()
  return useQuery({
    queryKey: ['account', userId],
    queryFn: () => fetchAccount(userId as string),
    enabled: userId !== null,
  })
}

/** Platform-level stats; the key carries every workspace id it covers. */
export function useSpaceStats(ids: string[]) {
  return useQuery({
    queryKey: ['space-stats', [...ids].sort().join(',')],
    queryFn: () => fetchSpaceStats(ids),
    enabled: ids.length > 0,
  })
}

export function useCreateWorkspace() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { name: string; description: string }) =>
      createWorkspace(v.name, v.description),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['account'] }),
  })
}

export function useSetArchived() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: updateWorkspace,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['account'] })
      await qc.invalidateQueries({ queryKey: ['space-stats'] })
    },
  })
}
