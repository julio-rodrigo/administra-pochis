import { isAxiosError } from 'axios'
import type { UnresolvedDay } from '../types/weeklyClosing.types'

export function unresolvedDaysFromError(error: unknown): UnresolvedDay[] | null {
  if (!isAxiosError(error) || error.response?.status !== 409) return null
  const data: unknown = error.response.data
  if (typeof data !== 'object' || data === null || !('unresolvedDays' in data) || !Array.isArray(data.unresolvedDays)) return null
  const days: UnresolvedDay[] = []
  for (const item of data.unresolvedDays) {
    if (typeof item !== 'object' || item === null || !('pochiId' in item) || typeof item.pochiId !== 'number'
      || !Number.isInteger(item.pochiId) || item.pochiId <= 0 || !('date' in item) || typeof item.date !== 'string'
      || !('reason' in item) || (item.reason !== 'MISSING_ACTIVITY' && item.reason !== 'MISSING_SETTLEMENT')) return null
    days.push({ pochiId: item.pochiId, date: item.date, reason: item.reason })
  }
  return days
}
