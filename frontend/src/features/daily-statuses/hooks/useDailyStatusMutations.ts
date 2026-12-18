import { useMutation, useQueryClient } from '@tanstack/react-query'
import { authKeys } from '../../auth/utils/queryKeys'
import { closingKeys } from '../../weekly-closings/hooks/useWeeklyClosings'
import { createDailyStatus, deleteDailyStatus, updateDailyStatus } from '../api/dailyStatuses.api'
import type { DailyStatusCreateRequest, DailyStatusUpdateRequest } from '../types/dailyStatus.types'
import { dailyStatusKeys } from '../utils/queryKeys'

function session(client: ReturnType<typeof useQueryClient>) {
  return client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
}

async function invalidate(client: ReturnType<typeof useQueryClient>) {
  await Promise.all([
    client.invalidateQueries({ queryKey: dailyStatusKeys.all }),
    client.invalidateQueries({ queryKey: closingKeys.all }),
  ])
}

export function useCreateDailyStatus() {
  const client = useQueryClient()
  return useMutation({
    mutationKey: dailyStatusKeys.mutation(),
    mutationFn: (request: DailyStatusCreateRequest) => createDailyStatus(request),
    onMutate: () => session(client),
    onSuccess: async (item, _request, current) => {
      if (current !== session(client)) return
      client.setQueryData(dailyStatusKeys.detail(item.id), item)
      await invalidate(client)
    },
  })
}

export function useUpdateDailyStatus(id: number) {
  const client = useQueryClient()
  return useMutation({
    mutationKey: dailyStatusKeys.mutation(id),
    mutationFn: (request: DailyStatusUpdateRequest) => updateDailyStatus(id, request),
    onMutate: () => session(client),
    onSuccess: async (item, _request, current) => {
      if (current !== session(client)) return
      client.setQueryData(dailyStatusKeys.detail(id), item)
      await invalidate(client)
    },
  })
}

export function useDeleteDailyStatus(id: number) {
  const client = useQueryClient()
  return useMutation({
    mutationKey: dailyStatusKeys.mutation(id),
    mutationFn: () => deleteDailyStatus(id),
    onMutate: () => session(client),
    onSuccess: async (_result, _request, current) => {
      if (current !== session(client)) return
      await client.cancelQueries({ queryKey: dailyStatusKeys.detail(id), exact: true })
      if (current !== session(client)) return
      client.removeQueries({ queryKey: dailyStatusKeys.detail(id), exact: true })
      await invalidate(client)
    },
  })
}
