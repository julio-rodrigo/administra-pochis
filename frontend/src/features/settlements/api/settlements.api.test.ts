// @vitest-environment jsdom
import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios'
import { afterEach, describe, expect, it } from 'vitest'
import { api } from '../../../services/api'
import { clearCsrfToken } from '../../auth/api/csrf'
import type { AssignmentResponse } from '../../assignments/types/assignment.types'
import { createSettlementFormSchema, settlementFiltersSchema } from '../schemas/settlement.schema'
import type { SettlementResponse } from '../types/settlement.types'
import { amountToMinorUnits, formatMinorUnits } from '../utils/settlementMoney'
import {
  createSettlement,
  deleteSettlement,
  getSettlementAvailability,
  getSettlementRule,
  updateSettlement,
} from './settlements.api'

const originalAdapter = api.defaults.adapter
const assignment = (id: number, shift: string): AssignmentResponse => ({
  id, assignmentDate: '2026-12-10', shift, pochiId: 5, pochiIdentifier: 'P-5',
  driverId: 7, driverName: 'Ana López', notes: null, createdAt: '', updatedAt: '',
  createdById: null, createdByName: null, updatedById: null, updatedByName: null,
})
const settlement = (id: number, assignmentId: number): SettlementResponse => ({
  id, driverId: 7, driverName: 'Ana López', pochiId: 5, pochiIdentifier: 'P-5',
  workDate: '2026-12-10', expectedAmount: 400, acceptedAmount: 400,
  adjustmentReason: null, notes: null, pochiAssignments: [assignment(assignmentId, 'MORNING')],
  createdById: 1, createdByName: 'Ana', modifiedById: null, modifiedByName: null,
  createdAt: '', updatedAt: '',
})

afterEach(() => {
  api.defaults.adapter = originalAdapter
  clearCsrfToken()
})

describe('settlement data contracts', () => {
  it('validates filters and requires an adjustment reason only when amounts differ', () => {
    expect(settlementFiltersSchema.safeParse({ workDate: '2026-12-10', workDateFrom: '2026-12-01' }).success).toBe(false)
    expect(settlementFiltersSchema.safeParse({ workDateFrom: '2026-12-11', workDateTo: '2026-12-10' }).success).toBe(false)
    expect(settlementFiltersSchema.safeParse({ page: -1 }).success).toBe(false)
    expect(settlementFiltersSchema.safeParse({ workDate: '2026-12-10', page: 0 }).success).toBe(true)

    const schema = createSettlementFormSchema(400)
    expect(schema.safeParse({ acceptedAmount: '400.00', adjustmentReason: '', notes: '' }).success).toBe(true)
    expect(schema.safeParse({ acceptedAmount: '350.50', adjustmentReason: '', notes: '' }).success).toBe(false)
    expect(schema.safeParse({ acceptedAmount: '350.50', adjustmentReason: 'Ajuste autorizado', notes: '' }).success).toBe(true)
    expect(schema.safeParse({ acceptedAmount: '100000000', adjustmentReason: '', notes: '' }).success).toBe(false)
    expect(amountToMinorUnits('0.10') - amountToMinorUnits('1.00')).toBe(-90n)
    expect(formatMinorUnits(-90n)).toBe('-$0.90')
  })

  it('reads every page from both existing endpoints before identifying settled assignment IDs', async () => {
    const calls: Array<{ url: string | undefined; params: unknown }> = []
    api.defaults.adapter = (async (config) => {
      calls.push({ url: config.url, params: config.params })
      const page = Number(config.params?.page ?? 0)
      const data = config.url === '/api/pochi-assignments'
        ? {
            content: [assignment(page === 0 ? 11 : 12, page === 0 ? 'MORNING' : 'AFTERNOON')],
            number: page, size: 20, totalElements: 2, totalPages: 2, last: page === 1,
          }
        : {
            content: [settlement(page + 30, page === 0 ? 11 : 12)],
            number: page, size: 20, totalElements: 2, totalPages: 2, last: page === 1,
          }
      return { data, status: 200, statusText: '', headers: new AxiosHeaders(), config }
    }) satisfies AxiosAdapter

    const result = await getSettlementAvailability({ workDate: '2026-12-10', pochiId: 5 })

    expect(result.assignments.map((item) => item.id)).toEqual([11, 12])
    expect(result.settledAssignmentIds).toEqual([11, 12])
    expect(calls.filter((call) => call.url === '/api/pochi-assignments')).toHaveLength(2)
    expect(calls.filter((call) => call.url === '/api/settlements')).toHaveLength(2)
    expect(calls).toContainEqual({
      url: '/api/pochi-assignments',
      params: { assignmentDate: '2026-12-10', pochiId: 5, page: 1, size: 20 },
    })
    expect(calls).toContainEqual({
      url: '/api/settlements',
      params: { workDate: '2026-12-10', pochiId: 5, page: 1, size: 20, sort: 'workDate,desc' },
    })
  })

  it.each(['/api/pochi-assignments', '/api/settlements'])('fails rather than returning partial availability when a later %s page fails', async (endpoint) => {
    api.defaults.adapter = (async (config) => {
      const page = Number(config.params?.page ?? 0)
      if (config.url === endpoint && page === 1) {
        const response = { data: {}, status: 500, statusText: '', headers: new AxiosHeaders(), config }
        throw new AxiosError('Page failed', undefined, config, undefined, response)
      }
      const data = {
        content: config.url === '/api/pochi-assignments' ? [assignment(11, 'MORNING')] : [settlement(30, 11)],
        number: page, size: 20, totalElements: 2, totalPages: 2, last: page === 1,
      }
      return { data, status: 200, statusText: '', headers: new AxiosHeaders(), config }
    }) satisfies AxiosAdapter
    await expect(getSettlementAvailability({ workDate: '2026-12-10', pochiId: 5 })).rejects.toMatchObject({ response: { status: 500 } })
  })

  it('uses the resolver endpoint and CSRF-protected Settlement mutations with exact contracts', async () => {
    const calls: Array<{ url: string | undefined; method: string | undefined; params: unknown; data: unknown; csrf: unknown }> = []
    const response = settlement(40, 11)
    api.defaults.adapter = (async (config) => {
      calls.push({
        url: config.url, method: config.method, params: config.params, data: config.data,
        csrf: config.headers.get('X-CSRF-TOKEN'),
      })
      const data = config.url === '/api/auth/csrf'
        ? { headerName: 'X-CSRF-TOKEN', parameterName: '_csrf', token: 'settlement-token' }
        : config.url === '/api/settlement-rules/resolve'
          ? { id: 2, pochiId: 5, pochiEconomicNumber: 'P-5', shiftCount: 1, amount: 250, validFrom: '2026-01-01', validTo: null, createdAt: '', updatedAt: '' }
          : response
      return { data, status: config.method === 'post' ? 201 : config.method === 'delete' ? 204 : 200, statusText: '', headers: new AxiosHeaders(), config }
    }) satisfies AxiosAdapter

    const rule = await getSettlementRule({ pochiId: 5, shiftCount: 1, date: '2026-12-10' })
    const request = { pochiAssignmentIds: [11], acceptedAmount: 250, adjustmentReason: null, notes: null }
    expect(await createSettlement(request)).toEqual(response)
    expect(await updateSettlement(40, { acceptedAmount: 230, adjustmentReason: 'Ajuste', notes: null })).toEqual(response)
    await deleteSettlement(40)
    expect(rule.amount).toBe(250)
    expect(calls.map(({ method, url }) => [method, url])).toEqual([
      ['get', '/api/settlement-rules/resolve'],
      ['get', '/api/auth/csrf'],
      ['post', '/api/settlements'],
      ['put', '/api/settlements/40'],
      ['delete', '/api/settlements/40'],
    ])
    expect(calls[0].params).toEqual({ pochiId: 5, shiftCount: 1, date: '2026-12-10' })
    expect(JSON.parse(String(calls[2].data))).toEqual(request)
    expect(calls.slice(2).map((call) => call.csrf)).toEqual(['settlement-token', 'settlement-token', 'settlement-token'])
  })
})
