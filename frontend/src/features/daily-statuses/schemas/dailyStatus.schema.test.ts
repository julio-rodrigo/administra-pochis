import { describe, expect, it } from 'vitest'
import { createDailyStatusSchema, dailyStatusFiltersSchema, updateDailyStatusSchema } from './dailyStatus.schema'

describe('Daily Status validation', () => {
  const request = { pochiId: 5, statusDate: '2026-12-10', status: 'DAY_OFF', comment: '' }

  it('requires a meaningful comment only for NOT_WORKED and limits raw length', () => {
    expect(createDailyStatusSchema.safeParse(request).success).toBe(true)
    expect(createDailyStatusSchema.safeParse({ ...request, status: 'UNION_REST' }).success).toBe(true)
    expect(createDailyStatusSchema.safeParse({ ...request, status: 'NOT_WORKED', comment: ' \t ' }).success).toBe(false)
    expect(createDailyStatusSchema.parse({ ...request, status: 'NOT_WORKED', comment: ' Taller ' }).comment).toBe('Taller')
    expect(createDailyStatusSchema.safeParse({ ...request, comment: ' '.repeat(501) }).success).toBe(false)
  })

  it('rejects invalid dates, ids and non-persisted statuses without restricting past dates', () => {
    expect(createDailyStatusSchema.safeParse({ ...request, statusDate: '2026-02-30' }).success).toBe(false)
    expect(createDailyStatusSchema.safeParse({ ...request, pochiId: 0 }).success).toBe(false)
    expect(createDailyStatusSchema.safeParse({ ...request, status: 'WORKED' }).success).toBe(false)
    expect(createDailyStatusSchema.safeParse({ ...request, statusDate: '2020-01-01' }).success).toBe(true)
    expect(updateDailyStatusSchema.parse(request)).not.toHaveProperty('pochiId')
  })

  it('validates mutually exclusive exact/range filters and ordered inclusive ranges', () => {
    expect(dailyStatusFiltersSchema.safeParse({ statusDate: '2026-12-10', dateFrom: '2026-12-10' }).success).toBe(false)
    expect(dailyStatusFiltersSchema.safeParse({ dateFrom: '2026-12-11', dateTo: '2026-12-10' }).success).toBe(false)
    expect(dailyStatusFiltersSchema.safeParse({ dateFrom: '2026-12-10', dateTo: '2026-12-10', page: 0, size: 20 }).success).toBe(true)
  })
})
