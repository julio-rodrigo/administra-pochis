// @vitest-environment jsdom
import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios'
import { afterEach, describe, expect, it } from 'vitest'
import { clearCsrfToken } from '../../auth/api/csrf'
import { api } from '../../../services/api'
import {
  createSettlementRule,
  getSettlementRule,
  getSettlementRules,
  updateSettlementRule,
  updateSettlementRuleValidTo,
} from './settlementRules.api'

const originalAdapter = api.defaults.adapter
const general = { pochiId: null, shiftCount: 1 as const, amount: 250.5, validFrom: '2026-01-01', validTo: null }
const specific = { ...general, pochiId: 5, shiftCount: 2 as const, validTo: '2026-12-31' }

afterEach(() => {
  api.defaults.adapter = originalAdapter
  clearCsrfToken()
})

describe('settlement rule API', () => {
  it('uses the exact list, detail and mutation contracts with CSRF', async () => {
    const calls: Array<{ url: string | undefined; method: string | undefined; params: unknown; data: unknown; csrf: unknown }> = []
    const rule = { id: 8, ...general, pochiEconomicNumber: null, createdAt: '', updatedAt: '' }
    const page = { content: [rule], number: 1, totalPages: 2, totalElements: 21 }
    api.defaults.adapter = (async (config) => {
      calls.push({ url: config.url, method: config.method, params: config.params, data: config.data, csrf: config.headers.get('X-CSRF-TOKEN') })
      const data = config.url === '/api/auth/csrf'
        ? { headerName: 'X-CSRF-TOKEN', token: 'test-token' }
        : config.method === 'get' && config.url === '/api/settlement-rules' ? page : rule
      return { data, status: config.method === 'post' ? 201 : 200, statusText: '', headers: new AxiosHeaders(), config }
    }) satisfies AxiosAdapter

    const filters = { pochiId: 5, shiftCount: 2 as const, validOn: '2026-12-01', page: 1, size: 20, sort: 'validFrom,desc' }
    expect(await getSettlementRules(filters)).toEqual(page)
    expect(await getSettlementRule(8)).toEqual(rule)
    expect(await createSettlementRule(general)).toEqual(rule)
    expect(await updateSettlementRule(8, specific)).toEqual(rule)
    expect(await updateSettlementRuleValidTo(8, { validTo: '2026-11-30' })).toEqual(rule)
    expect(calls.map(({ method, url }) => [method, url])).toEqual([
      ['get', '/api/settlement-rules'], ['get', '/api/settlement-rules/8'],
      ['get', '/api/auth/csrf'], ['post', '/api/settlement-rules'],
      ['put', '/api/settlement-rules/8'], ['patch', '/api/settlement-rules/8'],
    ])
    expect(calls[0].params).toEqual(filters)
    expect(calls.slice(3).map((call) => call.csrf)).toEqual(['test-token', 'test-token', 'test-token'])
    expect(JSON.parse(String(calls[3].data))).toEqual(general)
    expect(JSON.parse(String(calls[4].data))).toEqual(specific)
    expect(JSON.parse(String(calls[5].data))).toEqual({ validTo: '2026-11-30' })
  })

  it('rejects invalid filters before calling the server', async () => {
    const calls: string[] = []
    api.defaults.adapter = (async (config) => {
      calls.push(config.url ?? '')
      throw new Error('Unexpected request')
    }) satisfies AxiosAdapter
    await expect(getSettlementRules({ page: -1 })).rejects.toThrow()
    expect(calls).toEqual([])
  })

  it.each([400, 404, 409])('propagates backend error %i without changing it', async (status) => {
    const calls: string[] = []
    api.defaults.adapter = (async (config) => {
      calls.push(config.url ?? '')
      if (config.url === '/api/auth/csrf') {
        return { data: { headerName: 'X-CSRF-TOKEN', token: 'test-token' }, status: 200, statusText: '', headers: new AxiosHeaders(), config }
      }
      const response = { data: { detail: 'Backend error' }, status, statusText: '', headers: new AxiosHeaders(), config }
      throw new AxiosError('Request failed', undefined, config, undefined, response)
    }) satisfies AxiosAdapter
    await expect(createSettlementRule(general)).rejects.toMatchObject({ response: { status, data: { detail: 'Backend error' } } })
    expect(calls).toEqual(['/api/auth/csrf', '/api/settlement-rules'])
  })
})
