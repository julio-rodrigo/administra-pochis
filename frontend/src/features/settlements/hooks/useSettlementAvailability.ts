import { useQuery } from '@tanstack/react-query'
import { getSettlementAvailability } from '../api/settlements.api'
import type { SettlementAvailabilityParams } from '../types/settlement.types'
import { settlementKeys } from '../utils/queryKeys'

export function useSettlementAvailability(params: SettlementAvailabilityParams | null) {
  return useQuery({
    queryKey: params ? settlementKeys.availabilityFor(params) : settlementKeys.availability(),
    queryFn: () => {
      if (!params) throw new Error('Settlement availability parameters are required.')
      return getSettlementAvailability(params)
    },
    enabled: params !== null,
    staleTime: 0,
    refetchOnMount: 'always',
  })
}
