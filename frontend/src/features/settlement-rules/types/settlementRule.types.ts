import type { SpringPage } from '../../assignments/types/assignment.types'
import type { SettlementRuleResponse } from '../../settlements/types/settlement.types'

export type { SettlementRuleResponse } from '../../settlements/types/settlement.types'

export type SettlementRulePage = SpringPage<SettlementRuleResponse>

export interface SettlementRuleCreateRequest {
  pochiId: number | null
  shiftCount: 1 | 2
  amount: number
  validFrom: string
  validTo: string | null
}

export type SettlementRuleUpdateRequest = SettlementRuleCreateRequest

export interface SettlementRuleValidToUpdateRequest {
  validTo: string
}

export interface SettlementRuleFilters {
  pochiId?: number
  shiftCount?: 1 | 2
  validOn?: string
  page?: number
  size?: number
  sort?: string
}
