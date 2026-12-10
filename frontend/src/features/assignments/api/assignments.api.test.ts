// @vitest-environment jsdom
import { AxiosHeaders, type AxiosAdapter } from 'axios'
import { afterEach, describe, expect, it } from 'vitest'
import { api } from '../../../services/api'
import { clearCsrfToken } from '../../auth/api/csrf'
import { assignmentFiltersSchema, createAssignmentSchema, updateAssignmentSchema } from '../schemas/assignment.schema'
import { createAssignment, deleteAssignment, getAssignment, getAssignments, updateAssignment } from './assignments.api'

const adapter = api.defaults.adapter
const request = { assignmentDate: '2024-02-29', pochiId: 1, driverId: 2, shift: 'MORNING' as const }

afterEach(() => {
  api.defaults.adapter = adapter
  clearCsrfToken()
})

describe('assignment data contracts', () => {
  it('validates dates, identifiers, notes and create-only FULL_DAY', () => {
    expect(createAssignmentSchema.safeParse({ ...request, shift: 'FULL_DAY', notes: null }).success).toBe(true)
    expect(updateAssignmentSchema.safeParse({ ...request, shift: 'FULL_DAY' }).success).toBe(false)
    expect(createAssignmentSchema.safeParse({ ...request, assignmentDate: '2023-02-29' }).success).toBe(false)
    expect(createAssignmentSchema.safeParse({ ...request, assignmentDate: '2024-2-29' }).success).toBe(false)
    expect(createAssignmentSchema.safeParse({ ...request, pochiId: 0 }).success).toBe(false)
    expect(createAssignmentSchema.safeParse({ ...request, driverId: 1.5 }).success).toBe(false)
    expect(createAssignmentSchema.safeParse({ ...request, notes: 'x'.repeat(500) }).success).toBe(true)
    expect(createAssignmentSchema.safeParse({ ...request, notes: 'x'.repeat(501) }).success).toBe(false)
  })

  it('rejects invalid date filters and paging', () => {
    expect(assignmentFiltersSchema.safeParse({ assignmentDate: '2024-01-01', startDate: '2024-01-01' }).success).toBe(false)
    expect(assignmentFiltersSchema.safeParse({ startDate: '2024-02-01', endDate: '2024-01-31' }).success).toBe(false)
    expect(assignmentFiltersSchema.safeParse({ page: -1 }).success).toBe(false)
    expect(assignmentFiltersSchema.safeParse({ startDate: '2024-01-01', endDate: '2024-01-01', page: 0 }).success).toBe(true)
  })

  it('uses the paginated endpoint and CSRF for each mutation, preserving responses and errors', async () => {
    const calls: Array<{ url: string | undefined; method: string | undefined; params: unknown; data: unknown; csrf: unknown }> = []
    const item = { id: 1 }
    const page = { content: [item], number: 1, size: 20, totalElements: 21, totalPages: 2 }
    api.defaults.adapter = (async (config) => {
      calls.push({ url: config.url, method: config.method, params: config.params, data: config.data, csrf: config.headers.get('X-CSRF-TOKEN') })
      const data = config.url === '/api/auth/csrf' ? { headerName: 'X-CSRF-TOKEN', token: 'token' }
        : config.method === 'post' ? [item, { id: 2 }]
          : config.url === '/api/pochi-assignments' ? page : item
      return { data, status: config.method === 'delete' ? 204 : 200, statusText: '', headers: new AxiosHeaders(), config }
    }) satisfies AxiosAdapter
    const filters = { startDate: '2024-01-01', shift: 'MORNING' as const, page: 1, size: 20 }
    expect(await getAssignments(filters)).toEqual(page)
    expect(await getAssignment(1)).toEqual(item)
    expect(await createAssignment({ ...request, shift: 'FULL_DAY' })).toEqual([item, { id: 2 }])
    expect(await updateAssignment(1, request)).toEqual(item)
    await deleteAssignment(1)
    await expect(getAssignments({ assignmentDate: '2024-01-01', endDate: '2024-01-02' })).rejects.toThrow()
    expect(calls.map(({ method, url }) => [method, url])).toEqual([
      ['get', '/api/pochi-assignments'], ['get', '/api/pochi-assignments/1'],
      ['get', '/api/auth/csrf'], ['post', '/api/pochi-assignments'],
      ['put', '/api/pochi-assignments/1'], ['delete', '/api/pochi-assignments/1'],
    ])
    expect(calls[0].params).toEqual(filters)
    expect(calls.slice(3).map((call) => call.csrf)).toEqual(['token', 'token', 'token'])
    expect(JSON.parse(String(calls[3].data)).shift).toBe('FULL_DAY')
  })
})
