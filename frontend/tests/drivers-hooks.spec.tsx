// @vitest-environment jsdom
import type { PropsWithChildren } from 'react'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getDeletedDrivers, getDriver, getDrivers, createDriver, updateDriver, activateDriver, deactivateDriver, deleteDriver, restoreDriver } from '../src/features/drivers/api/drivers.api'
import {
  useActivateDriver,
  useCreateDriver,
  useDeactivateDriver,
  useDeleteDriver,
  useRestoreDriver,
  useUpdateDriver,
} from '../src/features/drivers/hooks/useDriverMutations'
import { driverKeys } from '../src/features/drivers/utils/queryKeys'
import type { DriverResponse } from '../src/features/drivers/types/driver.types'

vi.mock('../src/features/drivers/api/drivers.api', () => ({
  getDeletedDrivers: vi.fn(),
  getDriver: vi.fn(),
  getDrivers: vi.fn(),
  createDriver: vi.fn(),
  updateDriver: vi.fn(),
  activateDriver: vi.fn(),
  deactivateDriver: vi.fn(),
  deleteDriver: vi.fn(),
  restoreDriver: vi.fn(),
}))

const driver: DriverResponse = {
  id: 8, firstName: 'Ana', firstLastName: 'López', secondLastName: null, fullName: 'Ana López',
  curp: 'ABCDEFGHIJKLMNOPQR', bloodType: 'O_POSITIVE', employmentStatus: 'ACTIVE',
  createdAt: '', updatedAt: '',
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function setup() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  queryClient.setQueryData(['auth', 'current-user'], { id: 1, role: 'ADMIN' })
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return { queryClient, wrapper }
}

describe('Driver query mutations', () => {
  it('stores create detail and invalidates the active list', async () => {
    vi.mocked(createDriver).mockResolvedValue(driver)
    const test = setup()
    const invalidate = vi.spyOn(test.queryClient, 'invalidateQueries')
    const hook = renderHook(() => useCreateDriver(), { wrapper: test.wrapper })

    hook.result.current.mutate({
      firstName: 'Ana', firstLastName: 'López', curp: driver.curp, bloodType: 'O_POSITIVE',
    })
    await waitFor(() => expect(hook.result.current.isSuccess).toBe(true))

    expect(test.queryClient.getQueryData(driverKeys.detail(8))).toEqual(driver)
    expect(invalidate).toHaveBeenCalledWith({ queryKey: driverKeys.list() })
  })

  it('invalidates active list and detail after edit and status changes', async () => {
    vi.mocked(updateDriver).mockResolvedValue(driver)
    vi.mocked(activateDriver).mockResolvedValue(driver)
    vi.mocked(deactivateDriver).mockResolvedValue({ ...driver, employmentStatus: 'INACTIVE' })
    const test = setup()
    const invalidate = vi.spyOn(test.queryClient, 'invalidateQueries')
    const update = renderHook(() => useUpdateDriver(8), { wrapper: test.wrapper })
    update.result.current.mutate({
      firstName: 'Ana', firstLastName: 'López', secondLastName: null,
      bloodType: 'O_POSITIVE', employmentStatus: 'ACTIVE',
    })
    await waitFor(() => expect(update.result.current.isSuccess).toBe(true))
    expect(invalidate).toHaveBeenCalledWith({ queryKey: driverKeys.list() })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: driverKeys.detail(8) })

    const activate = renderHook(() => useActivateDriver(8), { wrapper: test.wrapper })
    activate.result.current.mutate()
    await waitFor(() => expect(activate.result.current.isSuccess).toBe(true))
    expect(activateDriver).toHaveBeenCalledWith(8)

    const deactivate = renderHook(() => useDeactivateDriver(8), { wrapper: test.wrapper })
    deactivate.result.current.mutate()
    await waitFor(() => expect(deactivate.result.current.isSuccess).toBe(true))
    expect(deactivateDriver).toHaveBeenCalledWith(8)
  })

  it('clears deleted detail and invalidates active and deleted lists on delete', async () => {
    vi.mocked(deleteDriver).mockResolvedValue()
    const test = setup()
    test.queryClient.setQueryData(driverKeys.detail(8), driver)
    const invalidate = vi.spyOn(test.queryClient, 'invalidateQueries')
    const hook = renderHook(() => useDeleteDriver(8), { wrapper: test.wrapper })

    hook.result.current.mutate()
    await waitFor(() => expect(hook.result.current.isSuccess).toBe(true))

    expect(test.queryClient.getQueryData(driverKeys.detail(8))).toBeUndefined()
    expect(invalidate).toHaveBeenCalledWith({ queryKey: driverKeys.list() })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: driverKeys.deleted() })
  })

  it('invalidates deleted and active lists after restoring a driver', async () => {
    vi.mocked(restoreDriver).mockResolvedValue({ ...driver, employmentStatus: 'INACTIVE' })
    const test = setup()
    const invalidate = vi.spyOn(test.queryClient, 'invalidateQueries')
    const hook = renderHook(() => useRestoreDriver(8), { wrapper: test.wrapper })

    hook.result.current.mutate()
    await waitFor(() => expect(hook.result.current.isSuccess).toBe(true))

    expect(invalidate).toHaveBeenCalledWith({ queryKey: driverKeys.list() })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: driverKeys.deleted() })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: driverKeys.detail(8) })
    expect(getDeletedDrivers).not.toHaveBeenCalled()
    expect(getDriver).not.toHaveBeenCalled()
    expect(getDrivers).not.toHaveBeenCalled()
  })
})
