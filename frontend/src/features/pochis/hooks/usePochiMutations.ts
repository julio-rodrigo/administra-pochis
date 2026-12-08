import { useMutation, useQueryClient } from '@tanstack/react-query'
import { authKeys } from '../../auth/utils/queryKeys'
import {
  activatePochi,
  createPochi,
  deactivatePochi,
  updatePochi,
} from '../api/pochis.api'
import type {
  CreatePochiRequest,
  PochiResponse,
  UpdatePochiRequest,
} from '../types/pochi.types'
import { pochiKeys } from '../utils/queryKeys'

async function invalidatePochiQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  id?: number,
) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: pochiKeys.list() }),
    id
      ? queryClient.invalidateQueries({ queryKey: pochiKeys.detail(id) })
      : Promise.resolve(),
  ])
}

export function useCreatePochi() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (request: CreatePochiRequest) => createPochi(request),
    onSuccess: async (pochi: PochiResponse) => {
      queryClient.setQueryData(pochiKeys.detail(pochi.id), pochi)
      await invalidatePochiQueries(queryClient)
    },
  })
}

export function useUpdatePochi(id: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (request: UpdatePochiRequest) => updatePochi(id, request),
    onSuccess: async (pochi: PochiResponse) => {
      queryClient.setQueryData(pochiKeys.detail(pochi.id), pochi)
      await invalidatePochiQueries(queryClient, pochi.id)
    },
  })
}

function usePochiStatusMutation(id: number, mutateStatus: (id: number) => Promise<PochiResponse>) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationKey: pochiKeys.statusMutation(id),
    mutationFn: () => mutateStatus(id),
    onMutate: () => queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true }),
    onSuccess: async (pochi: PochiResponse, _variables, sessionQuery) => {
      // Do not restore private data after logout or a change of session.
      if (sessionQuery !== queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      queryClient.setQueryData(pochiKeys.detail(pochi.id), pochi)
      await invalidatePochiQueries(queryClient, pochi.id)
    },
  })
}

export function useActivatePochi(id: number) {
  return usePochiStatusMutation(id, activatePochi)
}

export function useDeactivatePochi(id: number) {
  return usePochiStatusMutation(id, deactivatePochi)
}
