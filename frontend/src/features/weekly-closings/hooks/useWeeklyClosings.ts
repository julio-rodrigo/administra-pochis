import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { authKeys } from '../../auth/utils/queryKeys'
import { dailyStatusKeys } from '../../daily-statuses/utils/queryKeys'
import { createClosing, getClosing, getClosings, transitionClosing } from '../api/weeklyClosings.api'
import type { ClosingFilters, CreateClosing } from '../types/weeklyClosing.types'

export const closingKeys = {
  all: ['weekly-closings'] as const,
  list: (filters: ClosingFilters) => ['weekly-closings', 'list', filters] as const,
  detail: (id: number) => ['weekly-closings', 'detail', id] as const,
}

export function useWeeklyClosings(filters: ClosingFilters) {
  return useQuery({ queryKey: closingKeys.list(filters), queryFn: () => getClosings(filters) })
}

export function useWeeklyClosing(id: number) {
  return useQuery({ queryKey: closingKeys.detail(id), queryFn: () => getClosing(id), enabled: Number.isSafeInteger(id) && id > 0, refetchOnMount: 'always' })
}

function session(queryClient: ReturnType<typeof useQueryClient>) {
  return queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
}

export function useCreateClosing() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (request: CreateClosing) => createClosing(request),
    onMutate: () => session(client),
    onSuccess: async (_result, _request, current) => {
      if (current === session(client)) await client.invalidateQueries({ queryKey: closingKeys.all })
    },
    onError: async (error, _request, current) => {
      if (current === session(client) && isAxiosError(error) && error.response?.status === 409) {
        await client.invalidateQueries({ queryKey: closingKeys.all })
      }
    },
  })
}

export function useClosingTransition(id: number) {
  const client = useQueryClient()
  return useMutation({
    mutationKey: ['weekly-closings', 'mutation', id],
    mutationFn: ({ action, reason }: { action: 'admin-close' | 'reopen' | 'owner-close'; reason?: string }) => transitionClosing(id, action, reason),
    onMutate: () => session(client),
    onSuccess: async (_result, _variables, current) => {
      if (current === session(client)) await Promise.all([
        client.invalidateQueries({ queryKey: closingKeys.all }),
        client.invalidateQueries({ queryKey: dailyStatusKeys.all }),
      ])
    },
    onError: async (error, _variables, current) => {
      if (current === session(client) && isAxiosError(error) && error.response?.status === 409) {
        await client.invalidateQueries({ queryKey: closingKeys.all })
      }
    },
  })
}
