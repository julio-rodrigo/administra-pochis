// @vitest-environment jsdom
import { AxiosHeaders, type AxiosAdapter } from 'axios'
import { afterEach, describe, expect, it } from 'vitest'
import {
  activateDriver,
  createDriver,
  deactivateDriver,
  deleteDriver,
  getDeletedDrivers,
  getDriver,
  getDrivers,
  restoreDriver,
  updateDriver,
} from '../src/features/drivers/api/drivers.api'
import { createDriverSchema, updateDriverSchema } from '../src/features/drivers/schemas/driver.schema'
import { clearCsrfToken } from '../src/features/auth/api/csrf'
import { driverKeys } from '../src/features/drivers/utils/queryKeys'
import type { DriverResponse } from '../src/features/drivers/types/driver.types'
import { api } from '../src/services/api'

const originalAdapter = api.defaults.adapter
const driver: DriverResponse = {
  id: 8,
  firstName: 'Ana',
  firstLastName: 'López',
  secondLastName: null,
  fullName: 'Ana López',
  curp: 'ABCDEFGHIJKLMNOPQR',
  bloodType: 'O_POSITIVE',
  employmentStatus: 'ACTIVE',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
}

afterEach(() => {
  api.defaults.adapter = originalAdapter
  clearCsrfToken()
})

describe('Driver data contracts', () => {
  it('normalizes create values and accepts the optional second surname', () => {
    expect(createDriverSchema.parse({
      firstName: ' Ana ',
      firstLastName: ' López ',
      secondLastName: '  ',
      curp: ' abcdefghijklmnopqr ',
      bloodType: 'O_POSITIVE',
    })).toEqual({
      firstName: 'Ana',
      firstLastName: 'López',
      secondLastName: null,
      curp: 'ABCDEFGHIJKLMNOPQR',
      bloodType: 'O_POSITIVE',
    })
  })

  it('validates required names, 40-character limits, CURP and blood type', () => {
    const base = {
      firstName: 'Ana',
      firstLastName: 'López',
      secondLastName: '',
      curp: 'ABCDEFGHIJKLMNOPQR',
      bloodType: 'A_POSITIVE',
    }
    expect(createDriverSchema.safeParse({ ...base, firstName: ' ' }).success).toBe(false)
    expect(createDriverSchema.safeParse({ ...base, firstName: 'A'.repeat(41) }).success).toBe(false)
    expect(createDriverSchema.safeParse({ ...base, firstLastName: 'A'.repeat(41) }).success).toBe(false)
    expect(createDriverSchema.safeParse({ ...base, secondLastName: 'A'.repeat(41) }).success).toBe(false)
    expect(createDriverSchema.safeParse({ ...base, curp: 'ABCDEFGHIJKLMNOPQ' }).success).toBe(false)
    expect(createDriverSchema.safeParse({ ...base, curp: 'ABCDEFGHIJKLMNOPQ!' }).success).toBe(false)
    expect(createDriverSchema.safeParse({ ...base, bloodType: '' }).success).toBe(false)
  })

  it('builds a complete update payload without CURP', () => {
    expect(updateDriverSchema.parse({
      firstName: 'Ana',
      firstLastName: 'López',
      secondLastName: null,
      bloodType: 'O_POSITIVE',
      employmentStatus: 'INACTIVE',
    })).toEqual({
      firstName: 'Ana',
      firstLastName: 'López',
      secondLastName: null,
      bloodType: 'O_POSITIVE',
      employmentStatus: 'INACTIVE',
    })
  })

  it('uses only the confirmed driver endpoints and HTTP methods', async () => {
    const requests: Array<{ url: string; method: string | undefined; data: unknown }> = []
    api.defaults.adapter = (async (config) => {
      const url = config.url ?? ''
      requests.push({ url, method: config.method, data: config.data })
      const data: unknown = url === '/api/auth/csrf'
        ? { headerName: 'X-CSRF-TOKEN', parameterName: '_csrf', token: 'driver-token' }
        : url.endsWith('/deleted') ? [driver] : driver
      return {
        data: config.method === 'delete' ? '' : data,
        status: config.method === 'post' ? 201 : config.method === 'delete' ? 204 : 200,
        statusText: '',
        headers: new AxiosHeaders(),
        config,
      }
    }) satisfies AxiosAdapter

    await getDrivers()
    await getDeletedDrivers()
    await getDriver(8)
    await createDriver({
      firstName: 'Ana',
      firstLastName: 'López',
      curp: driver.curp,
      bloodType: driver.bloodType,
    })
    await updateDriver(8, {
      firstName: 'Ana',
      firstLastName: 'López',
      secondLastName: null,
      bloodType: driver.bloodType,
      employmentStatus: 'ACTIVE',
    })
    await activateDriver(8)
    await deactivateDriver(8)
    await deleteDriver(8)
    await restoreDriver(8)

    expect(requests.map(({ url, method }) => ({ url, method }))).toEqual([
      { url: '/api/drivers', method: 'get' },
      { url: '/api/drivers/deleted', method: 'get' },
      { url: '/api/drivers/8', method: 'get' },
      { url: '/api/auth/csrf', method: 'get' },
      { url: '/api/drivers', method: 'post' },
      { url: '/api/drivers/8', method: 'put' },
      { url: '/api/drivers/8/activate', method: 'patch' },
      { url: '/api/drivers/8/deactivate', method: 'patch' },
      { url: '/api/drivers/8', method: 'delete' },
      { url: '/api/drivers/8/restore', method: 'patch' },
    ])
    expect(JSON.parse(String(requests[4].data))).toEqual({
      firstName: 'Ana',
      firstLastName: 'López',
      curp: driver.curp,
      bloodType: 'O_POSITIVE',
    })
    expect(JSON.parse(String(requests[5].data))).toEqual({
      firstName: 'Ana',
      firstLastName: 'López',
      secondLastName: null,
      bloodType: 'O_POSITIVE',
      employmentStatus: 'ACTIVE',
    })
    expect(requests.some(({ url }) => url.includes('employment-status'))).toBe(false)
  })

  it('defines query keys for active lists, deleted lists, details and mutations', () => {
    expect(driverKeys.list()).toEqual(['drivers', 'list'])
    expect(driverKeys.deleted()).toEqual(['drivers', 'deleted'])
    expect(driverKeys.detail(8)).toEqual(['drivers', 'detail', 8])
    expect(driverKeys.mutation(8)).toEqual(['drivers', 'mutation', 8])
  })
})
