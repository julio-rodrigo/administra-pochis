import { api } from '../../../services/api'
import { ensureCsrfToken } from '../../auth/api/csrf'
import type {
  PochiOwnerOption,
  PochiResponse,
  CreatePochiRequest,
  UpdatePochiRequest,
} from '../types/pochi.types'

export async function getPochis() {
  const response = await api.get<PochiResponse[]>('/api/pochis')
  return response.data
}

export async function getPochi(id: number) {
  const response = await api.get<PochiResponse>(`/api/pochis/${id}`)
  return response.data
}

export async function getPochiOwnerOptions() {
  const response = await api.get<PochiOwnerOption[]>('/api/users')
  return response.data
}

export async function createPochi(request: CreatePochiRequest) {
  await ensureCsrfToken()
  const response = await api.post<PochiResponse>('/api/pochis', request)
  return response.data
}

export async function updatePochi(id: number, request: UpdatePochiRequest) {
  await ensureCsrfToken()
  const response = await api.put<PochiResponse>(`/api/pochis/${id}`, request)
  return response.data
}

export async function activatePochi(id: number) {
  await ensureCsrfToken()
  const response = await api.patch<PochiResponse>(`/api/pochis/${id}/activate`)
  return response.data
}

export async function deactivatePochi(id: number) {
  await ensureCsrfToken()
  const response = await api.patch<PochiResponse>(`/api/pochis/${id}/deactivate`)
  return response.data
}
