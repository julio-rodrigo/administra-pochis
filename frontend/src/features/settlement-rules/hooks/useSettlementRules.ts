import { useQuery } from '@tanstack/react-query'
import { getSettlementRules } from '../api/settlementRules.api'
import type { SettlementRuleFilters } from '../types/settlementRule.types'
import { settlementRuleKeys } from '../utils/queryKeys'

export function useSettlementRules(filters: SettlementRuleFilters = {}) {
  return useQuery({
    queryKey: settlementRuleKeys.list(filters),
    queryFn: () => getSettlementRules(filters),
  })
}
