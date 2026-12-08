// @vitest-environment jsdom
import { AxiosHeaders, type AxiosAdapter } from 'axios'
import { afterEach, describe, expect, it } from 'vitest'
import {
  activatePochi,
  createPochi,
  deactivatePochi,
  getPochi,
  getPochiOwnerOptions,
  getPochis,
  updatePochi,
} from '../src/features/pochis/api/pochis.api'
import {
  createPochiSchema,
  updatePochiSchema,
} from '../src/features/pochis/schemas/pochi.schema'
import { pochiKeys } from '../src/features/pochis/utils/queryKeys'
import { clearCsrfToken } from '../src/features/auth/api/csrf'
import { api } from '../src/services/api'

const originalAdapter = api.defaults.adapter

afterEach(() => {
  api.defaults.adapter = originalAdapter
  clearCsrfToken()
})

describe('Pochi data contracts', () => {
  it('normalizes create and update form values consistently', () => {
    const create = createPochiSchema.parse({
      economicNumber: '  p-01  ',
      licensePlate: '  ab-123  ',
      unionName: 'UNTRAC',
      ownerId: 4,
    })
    expect(create).toEqual({
      economicNumber: 'P-01',
      licensePlate: 'AB-123',
      unionName: 'UNTRAC',
      ownerId: 4,
    })

    expect(createPochiSchema.parse({
      economicNumber: 'P-02',
      licensePlate: '   ',
      unionName: 'UNTRAC',
      ownerId: 4,
    }).licensePlate).toBeNull()

    expect(updatePochiSchema.parse({
      economicNumber: ' p-02 ',
      licensePlate: '',
      ownerId: 5,
    })).toEqual({
      economicNumber: 'P-02',
      licensePlate: null,
      ownerId: 5,
    })
  })

  it('rejects required and excessive Pochi values', () => {
    expect(createPochiSchema.safeParse({
      economicNumber: ' ',
      unionName: 'UNTRAC',
      ownerId: 1,
    }).success).toBe(false)

    expect(createPochiSchema.safeParse({
      economicNumber: 'ABCDEFGHIJK',
      unionName: 'UNTRAC',
      ownerId: 1,
    }).success).toBe(false)

    expect(updatePochiSchema.safeParse({
      economicNumber: 'P-01',
      licensePlate: 'ABCDEFGHIJK',
      ownerId: 0,
    }).success).toBe(false)

    expect(updatePochiSchema.safeParse({
      economicNumber: 'ßßßßßß',
      ownerId: 1,
    }).success).toBe(false)
  })

  it('uses confirmed Pochi and users endpoints', async () => {
    const requests: string[] = []
    api.defaults.adapter = (async (config) => {
      requests.push(config.url ?? '')
      const data = config.url === '/api/users'
        ? [{ id: 4, name: 'Propietario', username: 'owner', phone: '555', role: 'OWNER', active: true, createdAt: '2026-01-01T00:00:00Z' }]
        : config.url === '/api/pochis'
          ? [{ id: 1, economicNumber: 'P-01', licensePlate: null, unionName: 'UNTRAC', ownerId: 4, active: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' }]
          : { id: 1, economicNumber: 'P-01', licensePlate: null, unionName: 'UNTRAC', ownerId: 4, active: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' }
      return { data, status: 200, statusText: '', headers: new AxiosHeaders(), config }
    }) satisfies AxiosAdapter

    await getPochis()
    await getPochi(1)
    await getPochiOwnerOptions()

    expect(requests).toEqual(['/api/pochis', '/api/pochis/1', '/api/users'])
  })

  it('ensures CSRF and sends exact mutation payloads', async () => {
    const requests: Array<{ url?: string; method?: string; data?: unknown }> = []
    api.defaults.adapter = (async (config) => {
      requests.push({ url: config.url, method: config.method, data: config.data })
      let data: unknown = { id: 1, economicNumber: 'P-01', licensePlate: null, unionName: 'UNTRAC', ownerId: 4, active: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' }
      if (config.url === '/api/auth/csrf') {
        data = { headerName: 'X-CSRF-TOKEN', parameterName: '_csrf', token: 'pochi-token' }
      }
      return { data, status: config.url === '/api/pochis' ? 201 : 200, statusText: '', headers: new AxiosHeaders(), config }
    }) satisfies AxiosAdapter

    await createPochi({
      economicNumber: 'P-01',
      licensePlate: null,
      unionName: 'UNTRAC',
      ownerId: 4,
    })
    await updatePochi(1, {
      economicNumber: 'P-01',
      licensePlate: null,
      ownerId: 4,
    })
    await activatePochi(1)
    await deactivatePochi(1)

    expect(requests.map(({ url, method }) => ({ url, method }))).toEqual([
      { url: '/api/auth/csrf', method: 'get' },
      { url: '/api/pochis', method: 'post' },
      { url: '/api/pochis/1', method: 'put' },
      { url: '/api/pochis/1/activate', method: 'patch' },
      { url: '/api/pochis/1/deactivate', method: 'patch' },
    ])
    expect(requests[1].data).toEqual(JSON.stringify({
      economicNumber: 'P-01',
      licensePlate: null,
      unionName: 'UNTRAC',
      ownerId: 4,
    }))
    expect(requests[2].data).toEqual(JSON.stringify({
      economicNumber: 'P-01',
      licensePlate: null,
      ownerId: 4,
    }))
  })

  it('defines stable Pochi query keys', () => {
    expect(pochiKeys.list()).toEqual(['pochis', 'list'])
    expect(pochiKeys.detail(7)).toEqual(['pochis', 'detail', 7])
    expect(pochiKeys.ownerOptions()).toEqual(['pochis', 'owner-options'])
  })
})
