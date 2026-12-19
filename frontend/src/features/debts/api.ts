import { api } from '../../services/api'
import { ensureCsrfToken } from '../auth/api/csrf'
import type { CreateDebt, CreatePayment, Debt, DebtFilters, DebtPage, DebtPayment } from './types'

const endpoint = '/api/driver-debts'
export async function getDebts(filters: DebtFilters) {
  return (await api.get<DebtPage>(endpoint, { params: filters })).data
}
export async function getDebt(id: number) {
  return (await api.get<Debt>(`${endpoint}/${id}`)).data
}
export async function getDebtPayments(id: number) {
  return (await api.get<DebtPayment[]>(`${endpoint}/${id}/payments`)).data
}
export async function createDebt(request: CreateDebt) {
  await ensureCsrfToken()
  return (await api.post<Debt>(endpoint, request)).data
}
export async function createDebtPayment(id: number, request: CreatePayment) {
  await ensureCsrfToken()
  return (await api.post<DebtPayment>(`${endpoint}/${id}/payments`, request)).data
}
export async function cancelDebt(id: number, cancellationReason: string) {
  await ensureCsrfToken()
  return (await api.patch<Debt>(`${endpoint}/${id}/cancel`, { cancellationReason })).data
}
