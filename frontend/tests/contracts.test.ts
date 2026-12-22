// @vitest-environment jsdom
import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios'
import { afterEach, describe, expect, it } from 'vitest'
import { api } from '../src/services/api'
import { clearCsrfToken } from '../src/features/auth/api/csrf'
import { createCharge, getCharge, getChargePreview, getCharges } from '../src/features/administration-charges/api'
import { createRule, deactivateRule, getApplicableRule, getRule, getRules, updateRule } from '../src/features/administration-fee-rules/api'
import { chargeFiltersSchema, chargeFormSchema, chargePreviewSchema } from '../src/features/administration-charges/schemas'
import { ruleFiltersSchema, ruleFormSchema } from '../src/features/administration-fee-rules/schemas'
import { errorMessage } from '../src/features/administration-management/utils'

const originalAdapter = api.defaults.adapter
afterEach(() => { api.defaults.adapter = originalAdapter; clearCsrfToken() })

describe('contratos administrativos', () => {
  it('consulta la vista previa con Pochi y fecha y valida la respuesta', async () => {
    const preview = { pochiId: 5, chargeDate: '2026-01-01', shiftCount: 2, ruleId: 8, suggestedAmount: 30, available: true, reason: null }
    const signal = new AbortController().signal
    api.defaults.adapter = (async (config) => {
      expect(config.url).toBe('/api/administration-charges/preview')
      expect(config.method).toBe('get')
      expect(config.params).toEqual({ pochiId: 5, chargeDate: '2026-01-01' })
      expect(config.signal).toBe(signal)
      return { data: preview, status: 200, statusText: '', headers: new AxiosHeaders(), config }
    }) satisfies AxiosAdapter
    expect(await getChargePreview(5, '2026-01-01', signal)).toEqual(preview)
    expect(chargePreviewSchema.safeParse({ ...preview, suggestedAmount: null }).success).toBe(false)
    expect(chargePreviewSchema.safeParse({ ...preview, available: false, reason: 'CHARGE_ALREADY_EXISTS', shiftCount: null, ruleId: null, suggestedAmount: null }).success).toBe(true)
    expect(chargePreviewSchema.safeParse({ ...preview, available: false, reason: 'DESCONOCIDO' }).success).toBe(false)
  })

  it('usa rutas, filtros, lista sin paginar y CSRF en las mutaciones', async () => {
    const calls: Array<{ url: string | undefined; method: string | undefined; params: unknown; data: unknown; csrf: unknown }> = []
    const rule = { id: 8, global: true }
    const page = { content: [{ id: 4 }], number: 0, totalPages: 1 }
    api.defaults.adapter = (async (config) => {
      calls.push({ url: config.url, method: config.method, params: config.params, data: config.data, csrf: config.headers.get('X-CSRF-TOKEN') })
      const data = config.url === '/api/auth/csrf' ? { headerName: 'X-CSRF-TOKEN', token: 'test-token' }
        : config.url === '/api/administration-charges' && config.method === 'get' ? page
          : config.url === '/api/administration-fee-rules' && config.method === 'get' ? [rule] : rule
      return { data, status: 200, statusText: '', headers: new AxiosHeaders(), config }
    }) satisfies AxiosAdapter
    const chargeFilters = { pochiId: 5, adjusted: false, chargeDateFrom: '2026-01-01', page: 0, size: 20 }
    expect(await getCharges(chargeFilters)).toEqual(page)
    await getCharge(4)
    await createCharge({ pochiId: 5, chargeDate: '2026-01-01', amount: 25, note: 'Motivo' })
    const ruleFilters = { global: false, active: true, pochiId: 5, validOn: '2026-01-01' }
    expect(await getRules(ruleFilters)).toEqual([rule])
    await getRule(8)
    await getApplicableRule(5, '2026-01-01')
    const created = { pochiId: null, oneShiftAmount: 20, twoShiftsAmount: 30, validFrom: '2026-01-01', validTo: null }
    await createRule(created)
    await updateRule(8, { oneShiftAmount: 20, twoShiftsAmount: 30, validFrom: '2026-01-01', validTo: null, active: true })
    await deactivateRule(8)
    expect(calls.map(({ method, url }) => [method, url])).toEqual([
      ['get', '/api/administration-charges'], ['get', '/api/administration-charges/4'], ['get', '/api/auth/csrf'],
      ['post', '/api/administration-charges'], ['get', '/api/administration-fee-rules'],
      ['get', '/api/administration-fee-rules/8'], ['get', '/api/administration-fee-rules/applicable'],
      ['post', '/api/administration-fee-rules'], ['put', '/api/administration-fee-rules/8'],
      ['patch', '/api/administration-fee-rules/8/deactivate'],
    ])
    expect(calls[0].params).toEqual(chargeFilters)
    expect(calls[4].params).toEqual(ruleFilters)
    expect(calls[6].params).toEqual({ pochiId: 5, date: '2026-01-01' })
    expect(JSON.parse(String(calls[7].data))).toEqual(created)
    expect(JSON.parse(String(calls[8].data))).toMatchObject({ active: true })
    expect([calls[3], calls[7], calls[8], calls[9]].map((call) => call.csrf)).toEqual(Array(4).fill('test-token'))
  })

  it.each([400, 404, 409])('propaga el error HTTP %i', async (status) => {
    api.defaults.adapter = (async (config) => {
      if (config.url === '/api/auth/csrf') return { data: { headerName: 'X-CSRF-TOKEN', token: 'test-token' }, status: 200, statusText: '', headers: new AxiosHeaders(), config }
      const response = { data: { detail: 'Detalle del servidor' }, status, statusText: '', headers: new AxiosHeaders(), config }
      throw new AxiosError('error', undefined, config, undefined, response)
    }) satisfies AxiosAdapter
    await expect(createCharge({ pochiId: 5, chargeDate: '2026-01-01' })).rejects.toMatchObject({ response: { status, data: { detail: 'Detalle del servidor' } } })
    await expect(deactivateRule(8)).rejects.toMatchObject({ response: { status } })
  })
})

describe('validación administrativa', () => {
  it('valida fechas, filtros mutuamente excluyentes y valores monetarios', () => {
    expect(chargeFiltersSchema.safeParse({ chargeDate: '2026-01-01', chargeDateFrom: '2026-01-01' }).success).toBe(false)
    expect(chargeFiltersSchema.safeParse({ chargeDateFrom: '2026-02-01', chargeDateTo: '2026-01-01' }).success).toBe(false)
    expect(ruleFiltersSchema.safeParse({ global: true, pochiId: 1 }).success).toBe(false)
    expect(chargeFormSchema.safeParse({ pochiId: '5', chargeDate: '2026-01-01', amount: '', note: '' }).success).toBe(true)
    expect(chargeFormSchema.safeParse({ pochiId: '5', chargeDate: '2026-01-01', amount: '0', note: '' }).success).toBe(false)
    const rule = { pochiId: '', oneShiftAmount: '10.00', twoShiftsAmount: '10.00', validFrom: '2026-01-01', validTo: '2026-01-01', active: true }
    expect(ruleFormSchema.safeParse(rule).success).toBe(true)
    expect(ruleFormSchema.safeParse({ ...rule, twoShiftsAmount: '9.99' }).success).toBe(false)
    expect(ruleFormSchema.safeParse({ ...rule, validTo: '2025-12-31' }).success).toBe(false)
    expect(ruleFormSchema.safeParse({ ...rule, oneShiftAmount: '1.001' }).success).toBe(false)
  })
  it('conserva 401/403 y presenta los conflictos identificados', () => {
    const failure = (status: number, detail: string) => new AxiosError('error', undefined, undefined, undefined, { data: { detail }, status, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } })
    expect(errorMessage(failure(401, ''))).toBeNull()
    expect(errorMessage(failure(403, ''))).toContain('permisos')
    expect(errorMessage(failure(409, 'An administration fee global rule already exists for the requested validity period.'))).toContain('superpuesta')
    expect(errorMessage(failure(409, 'An Administration Charge cannot be created for a date marked as DAY_OFF.'))).toContain('estado diario')
    expect(errorMessage(failure(409, 'Los movimientos para el Pochi 5 estan bloqueados por el cierre.'))).toContain('cierre')
    expect(errorMessage(failure(400, 'note is required when amount differs from suggestedAmount.'))).toContain('justifique')
    expect(errorMessage(failure(404, 'No administration fee rule applies to Pochi 5 on 2026-01-01.'))).toContain('No hay una regla administrativa aplicable')
  })
})
