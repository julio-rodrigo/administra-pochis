import { api } from '../../../services/api'
import { ensureCsrfToken } from '../../auth/api/csrf'
import type {
  DriverCreateRequest,
  DriverResponse,
  DriverUpdateRequest,
} from '../types/driver.types'

export async function getDrivers() {
  const response = await api.get<DriverResponse[]>('/api/drivers')
  return response.data
}

export async function getDeletedDrivers() {
  const response = await api.get<DriverResponse[]>('/api/drivers/deleted')
  return response.data
}

export async function getDriver(id: number) {
  const response = await api.get<DriverResponse>(`/api/drivers/${id}`)
  return response.data
}

export async function createDriver(request: DriverCreateRequest) {
  await ensureCsrfToken()
  const response = await api.post<DriverResponse>('/api/drivers', request)
  return response.data
}

export async function updateDriver(id: number, request: DriverUpdateRequest) {
  await ensureCsrfToken()
  const response = await api.put<DriverResponse>(`/api/drivers/${id}`, request)
  return response.data
}

export async function activateDriver(id: number) {
  await ensureCsrfToken()
  const response = await api.patch<DriverResponse>(`/api/drivers/${id}/activate`)
  return response.data
}

export async function deactivateDriver(id: number) {
  await ensureCsrfToken()
  const response = await api.patch<DriverResponse>(`/api/drivers/${id}/deactivate`)
  return response.data
}

export async function deleteDriver(id: number) {
  await ensureCsrfToken()
  await api.delete<void>(`/api/drivers/${id}`)
}

export async function restoreDriver(id: number) {
  await ensureCsrfToken()
  const response = await api.patch<DriverResponse>(`/api/drivers/${id}/restore`)
  return response.data
}
