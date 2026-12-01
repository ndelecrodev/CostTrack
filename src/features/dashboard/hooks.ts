import { useQuery } from '@tanstack/react-query'
import {
  fetchByCategory,
  fetchByMonth,
  fetchByProject,
  fetchKpis,
  type DashboardFilter,
} from './api'

/** Every key starts with ['dashboard', workspace]; expense changes invalidate that prefix. */
const key = (ws: string, name: string, f: DashboardFilter) => ['dashboard', ws, name, f] as const

export function useKpis(ws: string, f: DashboardFilter) {
  return useQuery({ queryKey: key(ws, 'kpis', f), queryFn: () => fetchKpis(ws, f) })
}

export function useByMonth(ws: string, f: DashboardFilter) {
  return useQuery({ queryKey: key(ws, 'month', f), queryFn: () => fetchByMonth(ws, f) })
}

export function useByCategory(ws: string, f: DashboardFilter) {
  return useQuery({ queryKey: key(ws, 'category', f), queryFn: () => fetchByCategory(ws, f) })
}

export function useByProject(ws: string, f: DashboardFilter) {
  return useQuery({ queryKey: key(ws, 'project', f), queryFn: () => fetchByProject(ws, f) })
}
