import type { SettlementRuleFilters } from '../types/settlementRule.types'

export const settlementRuleKeys = {
  all: ['settlement-rules'] as const,
  lists: () => [...settlementRuleKeys.all, 'list'] as const,
  list: (filters: SettlementRuleFilters = {}) => [...settlementRuleKeys.lists(), filters] as const,
  details: () => [...settlementRuleKeys.all, 'detail'] as const,
  detail: (id: number) => [...settlementRuleKeys.details(), id] as const,
  mutation: (id?: number) => [...settlementRuleKeys.all, 'mutation', id ?? 'new'] as const,
}
