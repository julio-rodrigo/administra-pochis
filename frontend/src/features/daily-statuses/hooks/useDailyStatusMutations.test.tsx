// @vitest-environment jsdom
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { PropsWithChildren } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { authKeys } from '../../auth/utils/queryKeys'
import { closingKeys } from '../../weekly-closings/hooks/useWeeklyClosings'
import { createDailyStatus, updateDailyStatus } from '../api/dailyStatuses.api'
import type { DailyStatusResponse } from '../types/dailyStatus.types'
import { dailyStatusKeys } from '../utils/queryKeys'
import { useCreateDailyStatus, useUpdateDailyStatus } from './useDailyStatusMutations'

vi.mock('../api/dailyStatuses.api', () => ({ createDailyStatus: vi.fn(), updateDailyStatus: vi.fn(), deleteDailyStatus: vi.fn() }))
afterEach(() => { cleanup(); vi.clearAllMocks() })

const item: DailyStatusResponse = { id: 8, pochiId: 5, pochiIdentifier: 'P-5', statusDate: '2026-12-10', status: 'DAY_OFF', comment: null, createdBy: 1, createdAt: '', updatedBy: null, updatedAt: null }
const request = { pochiId: 5, statusDate: item.statusDate, status: item.status }

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(authKeys.currentUser(), { id: 1 })
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return { client, wrapper }
}

it('invalidates Daily Status and server closing completeness after saving', async () => {
  vi.mocked(createDailyStatus).mockResolvedValue(item)
  const { client, wrapper } = setup()
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  const hook = renderHook(() => useCreateDailyStatus(), { wrapper })
  await hook.result.current.mutateAsync(request)
  expect(invalidate).toHaveBeenCalledWith({ queryKey: dailyStatusKeys.all })
  expect(invalidate).toHaveBeenCalledWith({ queryKey: closingKeys.all })
  expect(client.getQueryData(dailyStatusKeys.detail(8))).toEqual(item)
})

it('does not repopulate another session when a save completes after logout', async () => {
  let resolve!: (value: DailyStatusResponse) => void
  vi.mocked(updateDailyStatus).mockReturnValue(new Promise((finish) => { resolve = finish }))
  const { client, wrapper } = setup()
  const hook = renderHook(() => useUpdateDailyStatus(8), { wrapper })
  const pending = hook.result.current.mutateAsync(request)
  await waitFor(() => expect(updateDailyStatus).toHaveBeenCalled())
  client.clear()
  client.setQueryData(authKeys.currentUser(), { id: 2 })
  resolve(item)
  await pending
  expect(client.getQueryData(dailyStatusKeys.detail(8))).toBeUndefined()
})
