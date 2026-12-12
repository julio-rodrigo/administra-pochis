import { useQuery } from '@tanstack/react-query'
import { getSettlementRule } from '../api/settlementRules.api'
import { settlementRuleKeys } from '../utils/queryKeys'

export function useSettlementRule(id: number) {
  return useQuery({
    queryKey: settlementRuleKeys.detail(id),
    queryFn: () => getSettlementRule(id),
    enabled: Number.isSafeInteger(id) && id > 0,
  })
}
