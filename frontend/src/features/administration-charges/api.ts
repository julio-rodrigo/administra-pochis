import { api } from '../../services/api'
import { ensureCsrfToken } from '../auth/api/csrf'
import { chargeFiltersSchema, chargePreviewSchema } from './schemas'
import type { AdministrationCharge, AdministrationChargeCreate, AdministrationChargeFilters, AdministrationChargePage } from './types'

const endpoint = '/api/administration-charges'
export async function getCharges(filters: AdministrationChargeFilters) {
  return (await api.get<AdministrationChargePage>(endpoint, { params: chargeFiltersSchema.parse(filters) })).data
}
export async function getCharge(id: number) {
  return (await api.get<AdministrationCharge>(`${endpoint}/${id}`)).data
}
export async function getChargePreview(pochiId: number, chargeDate: string, signal?: AbortSignal) {
  const response = await api.get<unknown>(`${endpoint}/preview`, { params: { pochiId, chargeDate }, signal })
  return chargePreviewSchema.parse(response.data)
}
export async function createCharge(request: AdministrationChargeCreate) {
  await ensureCsrfToken()
  return (await api.post<AdministrationCharge>(endpoint, request)).data
}
