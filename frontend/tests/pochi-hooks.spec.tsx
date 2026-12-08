// @vitest-environment jsdom
import type { PropsWithChildren } from 'react'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePochis } from '../src/features/pochis/hooks/usePochis'
import { usePochi } from '../src/features/pochis/hooks/usePochi'
import { usePochiOwnerOptions } from '../src/features/pochis/hooks/usePochiOwnerOptions'
import {
  useActivatePochi,
  useCreatePochi,
  useDeactivatePochi,
  useUpdatePochi,
} from '../src/features/pochis/hooks/usePochiMutations'
import { pochiKeys } from '../src/features/pochis/utils/queryKeys'
import type { PochiResponse } from '../src/features/pochis/types/pochi.types'

vi.mock('../src/features/pochis/api/pochis.api', () => ({
  getPochis: vi.fn(),
  getPochi: vi.fn(),
  getPochiOwnerOptions: vi.fn(),
  createPochi: vi.fn(),
  updatePochi: vi.fn(),
  activatePochi: vi.fn(),
  deactivatePochi: vi.fn(),
}))

import {
  activatePochi,
  createPochi,
  deactivatePochi,
  getPochi,
  getPochiOwnerOptions,
  getPochis,
  updatePochi,
} from '../src/features/pochis/api/pochis.api'

const pochi: PochiResponse = {
  id: 7,
  economicNumber: 'P-07',
  licensePlate: 'ABC-123',
  unionName: 'UNTRAC',
  ownerId: 4,
  active: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function setup() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 30_000 },
      mutations: { retry: false },
    },
  })
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return { queryClient, wrapper }
}

describe('Pochi TanStack Query hooks', () => {
  it('loads the Pochi list and detail queries', async () => {
    vi.mocked(getPochis).mockResolvedValue([pochi])
    vi.mocked(getPochi).mockResolvedValue(pochi)
    const test = setup()

    const list = renderHook(() => usePochis(), { wrapper: test.wrapper })
    const detail = renderHook(() => usePochi(7), { wrapper: test.wrapper })

    await waitFor(() => expect(list.result.current.isSuccess).toBe(true))
    await waitFor(() => expect(detail.result.current.isSuccess).toBe(true))
    expect(list.result.current.data).toEqual([pochi])
    expect(detail.result.current.data).toEqual(pochi)
  })

  it('does not enable the detail query for an invalid id', () => {
    const test = setup()
    const hook = renderHook(() => usePochi(0), { wrapper: test.wrapper })

    expect(hook.result.current.fetchStatus).toBe('idle')
    expect(vi.mocked(getPochi)).not.toHaveBeenCalled()
  })

  it('loads owner options only for ADMIN', async () => {
    vi.mocked(getPochiOwnerOptions).mockResolvedValue([])
    const test = setup()

    const owner = renderHook(() => usePochiOwnerOptions('OWNER'), { wrapper: test.wrapper })
    expect(owner.result.current.fetchStatus).toBe('idle')
    expect(getPochiOwnerOptions).not.toHaveBeenCalled()

    const admin = renderHook(() => usePochiOwnerOptions('ADMIN'), { wrapper: test.wrapper })
    await waitFor(() => expect(admin.result.current.isSuccess).toBe(true))
    expect(getPochiOwnerOptions).toHaveBeenCalledOnce()
  })

  it('updates detail cache and invalidates list and detail after create', async () => {
    vi.mocked(createPochi).mockResolvedValue(pochi)
    const test = setup()
    const invalidateSpy = vi.spyOn(test.queryClient, 'invalidateQueries')
    test.queryClient.setQueryData(pochiKeys.list(), [])

    const hook = renderHook(() => useCreatePochi(), { wrapper: test.wrapper })
    hook.result.current.mutate({
      economicNumber: 'P-07',
      licensePlate: 'ABC-123',
      unionName: 'UNTRAC',
      ownerId: 4,
    })

    await waitFor(() => expect(hook.result.current.isSuccess).toBe(true))
    expect(test.queryClient.getQueryData(pochiKeys.detail(7))).toEqual(pochi)
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: pochiKeys.list() })
  })

  it('invalidates affected queries after update', async () => {
    vi.mocked(updatePochi).mockResolvedValue(pochi)
    const test = setup()
    const invalidateSpy = vi.spyOn(test.queryClient, 'invalidateQueries')

    const hook = renderHook(() => useUpdatePochi(7), { wrapper: test.wrapper })
    hook.result.current.mutate({
      economicNumber: 'P-07',
      licensePlate: 'ABC-123',
      ownerId: 4,
    })

    await waitFor(() => expect(hook.result.current.isSuccess).toBe(true))
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: pochiKeys.list() })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: pochiKeys.detail(7) })
  })

  it('uses matching mutation functions for activation and deactivation', async () => {
    vi.mocked(activatePochi).mockResolvedValue(pochi)
    vi.mocked(deactivatePochi).mockResolvedValue({ ...pochi, active: false })
    const test = setup()

    const activate = renderHook(() => useActivatePochi(7), { wrapper: test.wrapper })
    activate.result.current.mutate()
    await waitFor(() => expect(activate.result.current.isSuccess).toBe(true))
    expect(activatePochi).toHaveBeenCalledWith(7)

    const deactivate = renderHook(() => useDeactivatePochi(7), { wrapper: test.wrapper })
    deactivate.result.current.mutate()
    await waitFor(() => expect(deactivate.result.current.isSuccess).toBe(true))
    expect(deactivatePochi).toHaveBeenCalledWith(7)
  })
})
