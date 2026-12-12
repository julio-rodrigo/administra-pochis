import { api } from '../../../services/api'
import { ensureCsrfToken } from '../../auth/api/csrf'
import { settlementRuleFiltersSchema } from '../schemas/settlementRule.schema'
import type {
  SettlementRuleCreateRequest,
  SettlementRuleFilters,
  SettlementRulePage,
  SettlementRuleResponse,
  SettlementRuleUpdateRequest,
  SettlementRuleValidToUpdateRequest,
} from '../types/settlementRule.types'

const endpoint = '/api/settlement-rules'

export async function getSettlementRules(filters: SettlementRuleFilters = {}) {
  const params = settlementRuleFiltersSchema.parse(filters)
  const response = await api.get<SettlementRulePage>(endpoint, { params })
  return response.data
}

export async function getSettlementRule(id: number) {
  const response = await api.get<SettlementRuleResponse>(`${endpoint}/${id}`)
  return response.data
}

export async function createSettlementRule(request: SettlementRuleCreateRequest) {
  await ensureCsrfToken()
  const response = await api.post<SettlementRuleResponse>(endpoint, request)
  return response.data
}

export async function updateSettlementRule(id: number, request: SettlementRuleUpdateRequest) {
  await ensureCsrfToken()
  const response = await api.put<SettlementRuleResponse>(`${endpoint}/${id}`, request)
  return response.data
}

export async function updateSettlementRuleValidTo(id: number, request: SettlementRuleValidToUpdateRequest) {
  await ensureCsrfToken()
  const response = await api.patch<SettlementRuleResponse>(`${endpoint}/${id}`, request)
  return response.data
}
