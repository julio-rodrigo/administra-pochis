import { useQuery } from '@tanstack/react-query'
import { getDailyStatus, getDailyStatuses } from '../api/dailyStatuses.api'
import type { DailyStatusFilters } from '../types/dailyStatus.types'
import { dailyStatusKeys } from '../utils/queryKeys'

export function useDailyStatuses(filters: DailyStatusFilters, enabled = true) {
  return useQuery({ queryKey: dailyStatusKeys.list(filters), queryFn: () => getDailyStatuses(filters), enabled })
}

export function useDailyStatus(id: number) {
  return useQuery({
    queryKey: dailyStatusKeys.detail(id),
    queryFn: () => getDailyStatus(id),
    enabled: Number.isSafeInteger(id) && id > 0,
  })
}
