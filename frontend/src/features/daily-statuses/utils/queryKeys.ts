import type { DailyStatusFilters } from '../types/dailyStatus.types'

export const dailyStatusKeys = {
  all: ['daily-statuses'] as const,
  lists: () => [...dailyStatusKeys.all, 'list'] as const,
  list: (filters: DailyStatusFilters) => [...dailyStatusKeys.lists(), filters] as const,
  detail: (id: number) => [...dailyStatusKeys.all, 'detail', id] as const,
  mutation: (id?: number) => [...dailyStatusKeys.all, 'mutation', id ?? 'new'] as const,
}
