import { useQuery } from '@tanstack/react-query'
import { fetchActivity, type ActivityFilter } from './api'

/** Key carries the workspace and every filter value. */
export function useActivity(ws: string, f: ActivityFilter) {
  return useQuery({
    queryKey: ['activity', ws, 'list', f],
    queryFn: () => fetchActivity(ws, f),
    placeholderData: (prev) => prev,
  })
}
