// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { localDate, ruleValidity, useLocalToday } from './ruleValidity'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('civil date validity', () => {
  it('uses the local calendar date rather than UTC', () => {
    expect(localDate(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31')
  })

  it('includes both boundaries and handles open-ended rules', () => {
    expect(ruleValidity('2026-01-10', '2026-01-20', '2026-01-09')).toBe('Futura')
    expect(ruleValidity('2026-01-10', '2026-01-20', '2026-01-10')).toBe('Vigente')
    expect(ruleValidity('2026-01-10', '2026-01-20', '2026-01-20')).toBe('Vigente')
    expect(ruleValidity('2026-01-10', '2026-01-20', '2026-01-21')).toBe('Finalizada')
    expect(ruleValidity('2026-01-10', null, '2030-01-01')).toBe('Vigente')
  })

  it('updates the displayed date when local midnight passes', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 59))
    const { result } = renderHook(() => useLocalToday())
    expect(result.current).toBe('2026-12-31')
    act(() => vi.advanceTimersByTime(1100))
    expect(result.current).toBe('2027-01-01')
  })
})
