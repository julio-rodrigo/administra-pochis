import { isAxiosError } from 'axios'
import { apiErrorMessage } from '../../services/apiError'

export const selectClass = 'h-9 w-full rounded-md border bg-background px-3 text-sm'

export function errorMessage(error: unknown): string | null {
  if (isAxiosError(error)) {
    if (error.response?.status === 401 || error.response?.status === 403) return apiErrorMessage(error)
    const data: unknown = error.response?.data
    const detail = typeof data === 'object' && data !== null && 'detail' in data && typeof data.detail === 'string' ? data.detail : ''
    if (detail.includes('note is required when amount differs')) return 'El importe difiere del sugerido por el servidor. Agrega una nota que justifique el ajuste.'
    if (detail.includes('cannot be created for a date marked as')) return `El estado diario del Pochi impide crear el cobro. ${detail}`
    if (detail.includes('administration fee') && detail.includes('already exists') && detail.includes('period')) return `Ya existe una regla activa superpuesta en el mismo ámbito. ${detail}`
    if (detail.includes('Administration Charge already exists') || detail.includes('conflicts with an existing daily charge')) return `Ya existe un cobro diario o una liquidación asociada. ${detail}`
    if (detail.includes('No administration fee rule applies')) return `No hay una regla administrativa aplicable para ese Pochi y fecha. ${detail}`
    if (detail.includes('No Pochi Assignment exists')) return `No hay asignaciones del Pochi para esa fecha. ${detail}`
    if (detail.includes('Pochi Assignment has no Settlement')) return `Una asignación no tiene liquidación. ${detail}`
  }
  return apiErrorMessage(error)
}

export function parseId(value: string | undefined): number {
  if (!value || !/^[1-9]\d*$/.test(value)) return NaN
  const number = Number(value)
  return Number.isSafeInteger(number) ? number : NaN
}
