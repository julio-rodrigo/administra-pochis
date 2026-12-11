import { useQuery } from '@tanstack/react-query'
import { getSettlements } from '../api/settlements.api'
import type { SettlementFilters } from '../types/settlement.types'
import { settlementKeys } from '../utils/queryKeys'

export function useSettlements(filters: SettlementFilters = {}) {
  return useQuery({
    queryKey: settlementKeys.list(filters),
    queryFn: () => getSettlements(filters),
  })
}
