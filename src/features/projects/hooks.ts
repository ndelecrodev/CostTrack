import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  fetchProject,
  fetchProjectCategories,
  fetchProjects,
  saveProject,
  type ProjectPayload,
} from './api'

/** Every key starts with ['projects', workspace]. */
export const projectKeys = {
  all: (ws: string) => ['projects', ws] as const,
  list: (ws: string) => ['projects', ws, 'list'] as const,
  one: (ws: string, id: string) => ['projects', ws, 'one', id] as const,
  categories: (ws: string, id: string) => ['projects', ws, 'categories', id] as const,
}

export function useProjects(ws: string) {
  return useQuery({ queryKey: projectKeys.list(ws), queryFn: () => fetchProjects(ws) })
}

export function useProject(ws: string, id: string | undefined) {
  return useQuery({
    queryKey: projectKeys.one(ws, id ?? ''),
    queryFn: () => fetchProject(ws, id as string),
    enabled: Boolean(id),
  })
}

export function useProjectCategories(ws: string, id: string | undefined) {
  return useQuery({
    queryKey: projectKeys.categories(ws, id ?? ''),
    queryFn: () => fetchProjectCategories(ws, id as string),
    enabled: Boolean(id),
  })
}

export function useSaveProject(ws: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: string | null; payload: ProjectPayload }) =>
      saveProject(ws, v.id, v.payload),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: projectKeys.all(ws) }),
        // The expense form and filters list projects, and totals depend on budgets.
        qc.invalidateQueries({ queryKey: ['expenses', ws, 'lookups'] }),
        qc.invalidateQueries({ queryKey: ['dashboard', ws] }),
        qc.invalidateQueries({ queryKey: ['portfolio'] }),
      ]),
  })
}
