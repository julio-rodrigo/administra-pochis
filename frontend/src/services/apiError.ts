import { isAxiosError } from 'axios'

export function apiErrorMessage(error: unknown): string | null {
  if (!isAxiosError(error)) return 'No fue posible completar la operación. Intenta nuevamente.'
  const status = error.response?.status
  if (status === 401) return null
  if (status === 403) return 'No fue posible completar la operación por permisos o seguridad de la sesión.'
  const data: unknown = error.response?.data
  if ((status === 400 || status === 409 || status === 404) && typeof data === 'object' && data !== null
    && 'detail' in data && typeof data.detail === 'string' && data.detail.trim()
    && data.detail !== 'Request validation failed') return data.detail
  if (status === 404) return 'No se encontró el recurso solicitado.'
  if (status === 409) return 'La operación entra en conflicto con el estado actual del registro.'
  if (status === 400) return 'Revisa los datos enviados.'
  return 'No fue posible completar la operación. Intenta nuevamente.'
}
