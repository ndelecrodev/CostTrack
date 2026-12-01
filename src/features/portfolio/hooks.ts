import { useQueries, useQuery } from '@tanstack/react-query'
import { fetchAlertThresholds, fetchOverview, fetchSpaceMonths, type PortfolioFilter } from './api'

/** Platform-level queries: keys start with ['portfolio'] and carry every workspace id they cover. */
export function useOverview(f: PortfolioFilter) {
  return useQuery({ queryKey: ['portfolio', 'overview', f], queryFn: () => fetchOverview(f) })
}

export function useSpaceMonths(ids: string[], f: PortfolioFilter) {
  return useQueries({
    queries: ids.map((ws) => ({
      queryKey: ['portfolio', 'month', ws, f],
      queryFn: () => fetchSpaceMonths(ws, f),
    })),
  })
}

export function useThresholds(ids: string[]) {
  return useQuery({
    queryKey: ['portfolio', 'thresholds', [...ids].sort().join(',')],
    queryFn: () => fetchAlertThresholds(ids),
    enabled: ids.length > 0,
  })
}
