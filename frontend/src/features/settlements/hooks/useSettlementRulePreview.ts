import { useQuery } from '@tanstack/react-query'
import { getSettlementRule } from '../api/settlements.api'
import type { SettlementRuleResolveParams } from '../types/settlement.types'
import { settlementKeys } from '../utils/queryKeys'

export function useSettlementRulePreview(params: SettlementRuleResolveParams | null) {
  return useQuery({
    queryKey: params ? settlementKeys.rule(params) : settlementKeys.rules(),
    queryFn: () => {
      if (!params) throw new Error('Settlement rule parameters are required.')
      return getSettlementRule(params)
    },
    enabled: params !== null,
    staleTime: 0,
    refetchOnMount: 'always',
  })
}
