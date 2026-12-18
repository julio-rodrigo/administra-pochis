import { useMutation, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { authKeys } from '../../auth/utils/queryKeys'
import { assignmentKeys } from '../../assignments/utils/queryKeys'
import { closingKeys } from '../../weekly-closings/hooks/useWeeklyClosings'
import {
  createSettlement,
  deleteSettlement,
  updateSettlement,
} from '../api/settlements.api'
import type { SettlementCreateRequest, SettlementUpdateRequest } from '../types/settlement.types'
import { settlementKeys } from '../utils/queryKeys'

function currentSessionQuery(queryClient: ReturnType<typeof useQueryClient>) {
  return queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
}

async function invalidateAvailability(queryClient: ReturnType<typeof useQueryClient>) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: settlementKeys.lists() }),
    queryClient.invalidateQueries({ queryKey: settlementKeys.availability() }),
    queryClient.invalidateQueries({ queryKey: assignmentKeys.lists() }),
    queryClient.invalidateQueries({ queryKey: closingKeys.all }),
  ])
}

export function useCreateSettlement() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: settlementKeys.mutation(),
    mutationFn: (request: SettlementCreateRequest) => createSettlement(request),
    onMutate: () => currentSessionQuery(queryClient),
    onSuccess: async (settlement, _request, session) => {
      if (session !== currentSessionQuery(queryClient)) return
      queryClient.setQueryData(settlementKeys.detail(settlement.id), settlement)
      await invalidateAvailability(queryClient)
    },
    onError: async (error, _request, session) => {
      if (session !== currentSessionQuery(queryClient)) return
      if (isAxiosError(error) && error.response?.status === 409) await invalidateAvailability(queryClient)
    },
  })
}

export function useUpdateSettlement(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: settlementKeys.mutation(id),
    mutationFn: (request: SettlementUpdateRequest) => updateSettlement(id, request),
    onMutate: () => currentSessionQuery(queryClient),
    onSuccess: async (settlement, _request, session) => {
      if (session !== currentSessionQuery(queryClient)) return
      queryClient.setQueryData(settlementKeys.detail(id), settlement)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: settlementKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: settlementKeys.detail(id), exact: true }),
        queryClient.invalidateQueries({ queryKey: closingKeys.all }),
      ])
    },
  })
}

export function useDeleteSettlement(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: settlementKeys.mutation(id),
    mutationFn: () => deleteSettlement(id),
    onMutate: () => currentSessionQuery(queryClient),
    onSuccess: async (_data, _variables, session) => {
      if (session !== currentSessionQuery(queryClient)) return
      await queryClient.cancelQueries({ queryKey: settlementKeys.detail(id), exact: true })
      if (session !== currentSessionQuery(queryClient)) return
      queryClient.removeQueries({ queryKey: settlementKeys.detail(id), exact: true })
      await invalidateAvailability(queryClient)
    },
    onError: async (error, _variables, session) => {
      if (session !== currentSessionQuery(queryClient)) return
      if (isAxiosError(error) && error.response?.status === 409) await invalidateAvailability(queryClient)
    },
  })
}
