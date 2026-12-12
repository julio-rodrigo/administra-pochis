import { describe, expect, it } from 'vitest'
import {
  createSettlementRuleFormSchema,
  createSettlementRuleValidToSchema,
  settlementRuleFiltersSchema,
} from './settlementRule.schema'

const generalRule = {
  scope: 'GENERAL' as const,
  pochiId: null,
  shiftCount: 1 as const,
  amount: '250.50',
  validFrom: '2026-01-01',
  validTo: '',
}

describe('settlement rule form validation', () => {
  it('converts general and specific rules to the complete backend request', () => {
    expect(createSettlementRuleFormSchema.parse(generalRule)).toEqual({
      pochiId: null, shiftCount: 1, amount: 250.5, validFrom: '2026-01-01', validTo: null,
    })
    expect(createSettlementRuleFormSchema.parse({
      ...generalRule, scope: 'SPECIFIC', pochiId: 5, shiftCount: 2,
      amount: '99999999.99', validTo: '2026-01-01',
    })).toEqual({
      pochiId: 5, shiftCount: 2, amount: 99999999.99, validFrom: '2026-01-01', validTo: '2026-01-01',
    })
  })

  it.each(['0', '0.00', '-1', '1.001', '100000000', '', '1,50'])(
    'rejects invalid amount %s without rounding',
    (amount) => {
      expect(createSettlementRuleFormSchema.safeParse({ ...generalRule, amount }).success).toBe(false)
    },
  )

  it.each(['0.01', '1', '1.2', '99999999.99'])('accepts valid amount %s', (amount) => {
    expect(createSettlementRuleFormSchema.safeParse({ ...generalRule, amount }).success).toBe(true)
  })

  it('requires a valid scope, Pochi, shifts and civil date range', () => {
    const invalid = [
      { scope: 'GENERAL', pochiId: 5 },
      { scope: 'SPECIFIC', pochiId: null },
      { scope: 'SPECIFIC', pochiId: 0 },
      { shiftCount: 3 },
      { validFrom: '' },
      { validFrom: '2026-02-29' },
      { validTo: '2025-12-31' },
      { validTo: '2026-2-01' },
    ]
    for (const change of invalid) {
      expect(createSettlementRuleFormSchema.safeParse({ ...generalRule, ...change }).success).toBe(false)
    }
  })

  it('validates a non-null final date for PATCH against the start', () => {
    const schema = createSettlementRuleValidToSchema('2026-01-01')
    expect(schema.parse({ validTo: '2026-01-01' })).toEqual({ validTo: '2026-01-01' })
    for (const validTo of [null, '', '2025-12-31', '2026-02-30']) {
      expect(schema.safeParse({ validTo }).success).toBe(false)
    }
    expect(() => createSettlementRuleValidToSchema('2026-02-30')).toThrow()
  })
})

describe('settlement rule filters', () => {
  it('accepts server filters and rejects invalid paging, shifts and dates', () => {
    const filters = { pochiId: 5, shiftCount: 2, validOn: '2026-12-01', page: 0, size: 20, sort: 'validFrom,desc' }
    expect(settlementRuleFiltersSchema.parse(filters)).toEqual(filters)
    expect(settlementRuleFiltersSchema.parse({})).toEqual({})
    for (const invalid of [{ page: -1 }, { size: 0 }, { shiftCount: 3 }, { validOn: '2026-02-30' }, { pochiId: 0 }]) {
      expect(settlementRuleFiltersSchema.safeParse(invalid).success).toBe(false)
    }
  })
})
