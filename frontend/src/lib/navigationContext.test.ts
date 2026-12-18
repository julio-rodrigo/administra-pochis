import { describe, expect, it } from 'vitest'
import { readCreationContext, safeReturnTo, withReturnTo } from './navigationContext'

describe('Internal navigation context', () => {
  it('allows only known internal return destinations, not external redirects', () => {
    expect(safeReturnTo('/app/weekly-closings/10')).toBe('/app/weekly-closings/10')
    expect(safeReturnTo('/app/daily-statuses?page=2&status=DAY_OFF')).toBe('/app/daily-statuses?page=2&status=DAY_OFF')
    for (const value of ['https://evil.test', '//evil.test', '/\\evil.test', '/app/../login', '/app/assignments/new', '/app/weekly-closings/0']) {
      expect(safeReturnTo(value)).toBeNull()
    }
    expect(withReturnTo('/app/daily-statuses/7', '/app/daily-statuses?page=2'))
      .toBe('/app/daily-statuses/7?returnTo=%2Fapp%2Fdaily-statuses%3Fpage%3D2')
  })

  it('preloads only valid date/id context and reports malformed input explicitly', () => {
    expect(readCreationContext(new URLSearchParams('pochiId=5&assignmentDate=2026-12-10'), 'assignmentDate'))
      .toEqual({ pochiId: 5, date: '2026-12-10', returnTo: null, error: null })
    const invalid = readCreationContext(new URLSearchParams('pochiId=1e2&workDate=2026-02-30&returnTo=https://evil.test'), 'workDate')
    expect(invalid.pochiId).toBe(0)
    expect(invalid.date).toBe('')
    expect(invalid.returnTo).toBeNull()
    expect(invalid.error).toBeTruthy()
  })
})
