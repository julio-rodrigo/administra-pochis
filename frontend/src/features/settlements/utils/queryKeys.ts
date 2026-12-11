import type {
  SettlementAvailabilityParams,
  SettlementFilters,
  SettlementRuleResolveParams,
} from '../types/settlement.types'

export const settlementKeys = {
  all: ['settlements'] as const,
  lists: () => [...settlementKeys.all, 'list'] as const,
  list: (filters: SettlementFilters = {}) => [...settlementKeys.lists(), filters] as const,
  details: () => [...settlementKeys.all, 'detail'] as const,
  detail: (id: number) => [...settlementKeys.details(), id] as const,
  availability: () => [...settlementKeys.all, 'availability'] as const,
  availabilityFor: (params: SettlementAvailabilityParams) => [...settlementKeys.availability(), params] as const,
  rules: () => [...settlementKeys.all, 'rule'] as const,
  rule: (params: SettlementRuleResolveParams) => [...settlementKeys.rules(), params] as const,
  mutation: (id?: number) => [...settlementKeys.all, 'mutation', id ?? 'new'] as const,
}
