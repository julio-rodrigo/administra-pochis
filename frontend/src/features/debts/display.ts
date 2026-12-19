import { isAxiosError } from 'axios'
import { apiErrorMessage } from '../../services/apiError'
import type { DebtStatus } from './types'

export const debtStatusLabels: Record<DebtStatus, string> = {
  PENDING: 'Pendiente',
  PARTIALLY_PAID: 'Parcialmente pagada',
  PAID: 'Pagada',
  CANCELLED: 'Cancelada',
}
export function debtError(error: unknown) {
  if (isAxiosError(error) && error.response?.status === 503) {
    return 'El servicio no está disponible. La cancelación puede requerir configuración de zona horaria; intenta más tarde.'
  }
  return apiErrorMessage(error) ?? 'La sesión ya no está disponible.'
}
