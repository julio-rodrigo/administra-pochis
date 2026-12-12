import { isAxiosError } from 'axios'
import { apiErrorMessage } from '../../../services/apiError'

export function ruleErrorMessage(error: unknown) {
  if (isAxiosError(error) && error.response?.status === 409) {
    return 'La regla entra en conflicto con otra vigencia para el mismo ámbito y número de turnos.'
  }
  return apiErrorMessage(error)
}

export function ruleFieldErrors(error: unknown): Record<string, unknown> | null {
  if (!isAxiosError(error) || error.response?.status !== 400) return null
  const data: unknown = error.response.data
  if (typeof data !== 'object' || data === null || !('errors' in data)
    || typeof data.errors !== 'object' || data.errors === null || Array.isArray(data.errors)) return null
  return data.errors as Record<string, unknown>
}
