import { api } from '../../services/api'
import { ensureCsrfToken } from '../auth/api/csrf'
import { ruleFiltersSchema } from './schemas'
import type { AdministrationFeeRule, AdministrationFeeRuleCreate, AdministrationFeeRuleFilters, AdministrationFeeRuleUpdate } from './types'

const endpoint = '/api/administration-fee-rules'
export async function getRules(filters: AdministrationFeeRuleFilters) {
  return (await api.get<AdministrationFeeRule[]>(endpoint, { params: ruleFiltersSchema.parse(filters) })).data
}
export async function getRule(id: number) {
  return (await api.get<AdministrationFeeRule>(`${endpoint}/${id}`)).data
}
export async function getApplicableRule(pochiId: number, date: string) {
  return (await api.get<AdministrationFeeRule>(`${endpoint}/applicable`, { params: { pochiId, date } })).data
}
export async function createRule(request: AdministrationFeeRuleCreate) {
  await ensureCsrfToken()
  return (await api.post<AdministrationFeeRule>(endpoint, request)).data
}
export async function updateRule(id: number, request: AdministrationFeeRuleUpdate) {
  await ensureCsrfToken()
  return (await api.put<AdministrationFeeRule>(`${endpoint}/${id}`, request)).data
}
export async function deactivateRule(id: number) {
  await ensureCsrfToken()
  return (await api.patch<AdministrationFeeRule>(`${endpoint}/${id}/deactivate`)).data
}
