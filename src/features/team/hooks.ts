import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addMember, fetchMembers, removeMember, setMemberRole, type MemberRole } from './api'

const key = (ws: string) => ['team', ws] as const

export function useMembers(ws: string) {
  return useQuery({ queryKey: key(ws), queryFn: () => fetchMembers(ws) })
}

/** The roster changes who can see what, so the account, approvals badge and activity log refresh too. */
function useRefresh(ws: string) {
  const qc = useQueryClient()
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: key(ws) }),
      qc.invalidateQueries({ queryKey: ['activity', ws] }),
      qc.invalidateQueries({ queryKey: ['account'] }),
      qc.invalidateQueries({ queryKey: ['space-stats'] }),
    ])
}

export function useAddMember(ws: string) {
  const refresh = useRefresh(ws)
  return useMutation({
    mutationFn: (v: { email: string; role: MemberRole }) => addMember(ws, v.email, v.role),
    onSuccess: refresh,
  })
}

export function useSetRole(ws: string) {
  const refresh = useRefresh(ws)
  return useMutation({
    mutationFn: (v: { userId: string; role: MemberRole }) => setMemberRole(ws, v.userId, v.role),
    onSuccess: refresh,
  })
}

export function useRemoveMember(ws: string) {
  const refresh = useRefresh(ws)
  return useMutation({
    mutationFn: (userId: string) => removeMember(ws, userId),
    onSuccess: refresh,
  })
}
