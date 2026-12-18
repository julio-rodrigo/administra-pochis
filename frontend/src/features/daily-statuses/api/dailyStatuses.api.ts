import { api } from '../../../services/api'
import { ensureCsrfToken } from '../../auth/api/csrf'
import { dailyStatusFiltersSchema } from '../schemas/dailyStatus.schema'
import type { DailyStatusCreateRequest, DailyStatusFilters, DailyStatusPage, DailyStatusResponse, DailyStatusUpdateRequest } from '../types/dailyStatus.types'

const endpoint = '/api/pochi-daily-statuses'

export async function getDailyStatuses(filters: DailyStatusFilters = {}) {
  const response = await api.get<DailyStatusPage>(endpoint, { params: dailyStatusFiltersSchema.parse(filters) })
  return response.data
}

export async function getDailyStatus(id: number) {
  const response = await api.get<DailyStatusResponse>(`${endpoint}/${id}`)
  return response.data
}

export async function createDailyStatus(request: DailyStatusCreateRequest) {
  await ensureCsrfToken()
  const response = await api.post<DailyStatusResponse>(endpoint, request)
  return response.data
}

export async function updateDailyStatus(id: number, request: DailyStatusUpdateRequest) {
  await ensureCsrfToken()
  const response = await api.put<DailyStatusResponse>(`${endpoint}/${id}`, request)
  return response.data
}

export async function deleteDailyStatus(id: number) {
  await ensureCsrfToken()
  await api.delete<void>(`${endpoint}/${id}`)
}
