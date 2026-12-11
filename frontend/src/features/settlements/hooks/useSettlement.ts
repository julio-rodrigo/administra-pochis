import { useQuery } from '@tanstack/react-query'
import { getSettlement } from '../api/settlements.api'
import { settlementKeys } from '../utils/queryKeys'

export function useSettlement(id: number) {
  return useQuery({
    queryKey: settlementKeys.detail(id),
    queryFn: () => getSettlement(id),
    enabled: Number.isSafeInteger(id) && id > 0,
  })
}
