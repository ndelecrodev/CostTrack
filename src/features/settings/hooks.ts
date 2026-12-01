import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchActivity, type ActivityFilter } from '@/features/activity/api'
import {
  fetchCategories,
  fetchSettings,
  fetchVendors,
  saveCategory,
  saveSettings,
  type SettingsPayload,
} from './api'

/** Every key starts with ['settings', workspace]. */
export const settingsKeys = {
  categories: (ws: string) => ['settings', ws, 'categories'] as const,
  vendors: (ws: string, from: string, to: string) => ['settings', ws, 'vendors', from, to] as const,
  prefs: (ws: string) => ['settings', ws, 'prefs'] as const,
}

export function useCategories(ws: string) {
  return useQuery({ queryKey: settingsKeys.categories(ws), queryFn: () => fetchCategories(ws) })
}

export function useVendors(ws: string, from: string, to: string) {
  return useQuery({
    queryKey: settingsKeys.vendors(ws, from, to),
    queryFn: () => fetchVendors(ws, from, to),
  })
}

export function usePrefs(ws: string) {
  return useQuery({ queryKey: settingsKeys.prefs(ws), queryFn: () => fetchSettings(ws) })
}

/** Last few activity entries for the side panel. */
export function useRecentActivity(ws: string) {
  const filter: ActivityFilter = {
    action: '',
    entity: '',
    q: '',
    from: '',
    to: '',
    page: 1,
    size: 5,
  }
  return useQuery({
    queryKey: ['activity', ws, 'recent'],
    queryFn: () => fetchActivity(ws, filter),
  })
}

/** Rules and categories feed the expense form, the dashboard alerts and approvals, so refresh them too. */
function useRefresh(ws: string) {
  const qc = useQueryClient()
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['settings', ws] }),
      qc.invalidateQueries({ queryKey: ['expenses', ws, 'lookups'] }),
      qc.invalidateQueries({ queryKey: ['activity', ws] }),
      qc.invalidateQueries({ queryKey: ['dashboard', ws] }),
      qc.invalidateQueries({ queryKey: ['approvals', ws] }),
    ])
}

export function useSaveCategory(ws: string) {
  const refresh = useRefresh(ws)
  return useMutation({
    mutationFn: (v: { id: string | null; name: string; active: boolean }) => saveCategory(ws, v),
    onSuccess: refresh,
  })
}

export function useSaveSettings(ws: string) {
  const refresh = useRefresh(ws)
  return useMutation({
    mutationFn: (p: SettingsPayload) => saveSettings(ws, p),
    onSuccess: refresh,
  })
}
