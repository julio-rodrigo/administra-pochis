import { api } from '../../../services/api'
import { ensureCsrfToken } from '../../auth/api/csrf'
import type { ClosingFilters, CreateClosing, WeeklyClosing } from '../types/weeklyClosing.types'

const endpoint = '/api/weekly-closings'

export async function getClosings(filters: ClosingFilters) {
  return (await api.get<WeeklyClosing[]>(endpoint, { params: filters })).data
}

export async function getClosing(id: number) {
  return (await api.get<WeeklyClosing>(`${endpoint}/${id}`)).data
}

export async function createClosing(request: CreateClosing) {
  await ensureCsrfToken()
  return (await api.post<WeeklyClosing>(endpoint, request)).data
}

export async function transitionClosing(id: number, action: 'admin-close' | 'reopen' | 'owner-close', reason?: string) {
  await ensureCsrfToken()
  return (await api.post<WeeklyClosing>(`${endpoint}/${id}/${action}`, action === 'reopen' ? { reason } : undefined)).data
}
