// @vitest-environment jsdom
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { PropsWithChildren } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { authKeys } from '../../auth/utils/queryKeys'
import { createAssignment, deleteAssignment, updateAssignment } from '../api/assignments.api'
import type { AssignmentResponse } from '../types/assignment.types'
import { assignmentKeys } from '../utils/queryKeys'
import { closingKeys } from '../../weekly-closings/hooks/useWeeklyClosings'
import { useAssignment } from './useAssignment'
import { useCreateAssignment, useDeleteAssignment, useUpdateAssignment } from './useAssignmentMutations'

vi.mock('../api/assignments.api', () => ({
  getAssignment: vi.fn(),
  createAssignment: vi.fn(),
  updateAssignment: vi.fn(),
  deleteAssignment: vi.fn(),
}))

const item: AssignmentResponse = {
  id: 1, assignmentDate: '2026-01-01', shift: 'MORNING', pochiId: 2, pochiIdentifier: 'P1',
  driverId: 3, driverName: 'Ana', notes: null, createdAt: '', updatedAt: '',
  createdById: null, createdByName: null, updatedById: null, updatedByName: null,
}
const request = { assignmentDate: '2026-01-01', pochiId: 2, driverId: 3, shift: 'MORNING' as const }

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  client.setQueryData(authKeys.currentUser(), { id: 1 })
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return { client, wrapper }
}

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('assignment hooks', () => {
  it('invalidates all filtered pages after create and returns the full array', async () => {
    vi.mocked(createAssignment).mockResolvedValue([item, { ...item, id: 2 }])
    const { client, wrapper } = setup()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const hook = renderHook(() => useCreateAssignment(), { wrapper })
    const result = await hook.result.current.mutateAsync({ ...request, shift: 'FULL_DAY' })
    expect(result).toHaveLength(2)
    expect(invalidate).toHaveBeenCalledWith({ queryKey: assignmentKeys.lists() })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: closingKeys.all })
  })

  it('updates and deletes detail, invalidating lists', async () => {
    vi.mocked(updateAssignment).mockResolvedValue(item)
    vi.mocked(deleteAssignment).mockResolvedValue()
    const { client, wrapper } = setup()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const update = renderHook(() => useUpdateAssignment(1), { wrapper })
    await update.result.current.mutateAsync(request)
    expect(client.getQueryData(assignmentKeys.detail(1))).toEqual(item)
    expect(invalidate).toHaveBeenCalledWith({ queryKey: assignmentKeys.detail(1), exact: true })
    const remove = renderHook(() => useDeleteAssignment(1), { wrapper })
    await remove.result.current.mutateAsync()
    expect(client.getQueryData(assignmentKeys.detail(1))).toBeUndefined()
    expect(invalidate).toHaveBeenCalledWith({ queryKey: assignmentKeys.lists() })
  })

  it('does not repopulate cache when a mutation completes after logout', async () => {
    let finish!: (value: AssignmentResponse) => void
    vi.mocked(updateAssignment).mockReturnValue(new Promise((resolve) => { finish = resolve }))
    const { client, wrapper } = setup()
    const update = renderHook(() => useUpdateAssignment(1), { wrapper })
    const pending = update.result.current.mutateAsync(request)
    await waitFor(() => expect(updateAssignment).toHaveBeenCalled())
    client.clear()
    client.setQueryData(authKeys.currentUser(), { id: 2 })
    finish(item)
    await pending
    expect(client.getQueryData(assignmentKeys.detail(1))).toBeUndefined()
    expect(client.getQueryData(assignmentKeys.list())).toBeUndefined()
  })

  it('does not fetch an invalid id', () => {
    const { wrapper } = setup()
    const hook = renderHook(() => useAssignment(NaN), { wrapper })
    expect(hook.result.current.fetchStatus).toBe('idle')
  })
})
