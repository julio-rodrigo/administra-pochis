import { useMutation, useQueryClient } from '@tanstack/react-query'
import { authKeys } from '../../auth/utils/queryKeys'
import { settlementKeys } from '../../settlements/utils/queryKeys'
import { createSettlementRule, updateSettlementRule, updateSettlementRuleValidTo } from '../api/settlementRules.api'
import type { SettlementRuleCreateRequest, SettlementRuleUpdateRequest, SettlementRuleValidToUpdateRequest } from '../types/settlementRule.types'
import { settlementRuleKeys } from '../utils/queryKeys'

function currentSession(queryClient: ReturnType<typeof useQueryClient>) {
  return queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
}

function useRuleMutationRefresh() {
  const queryClient = useQueryClient()
  async function refresh(session: ReturnType<typeof currentSession>) {
    if (session !== currentSession(queryClient)) return
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: settlementRuleKeys.lists() }),
      queryClient.invalidateQueries({ queryKey: settlementRuleKeys.details() }),
      queryClient.invalidateQueries({ queryKey: settlementKeys.rules() }),
    ])
  }
  return { queryClient, refresh }
}

export function useCreateSettlementRule() {
  const { queryClient, refresh } = useRuleMutationRefresh()
  return useMutation({
    mutationKey: settlementRuleKeys.mutation(),
    mutationFn: (request: SettlementRuleCreateRequest) => createSettlementRule(request),
    onMutate: () => currentSession(queryClient),
    onSuccess: (_rule, _request, session) => refresh(session),
  })
}

export function useUpdateSettlementRule(id?: number) {
  const { queryClient, refresh } = useRuleMutationRefresh()
  return useMutation({
    mutationKey: settlementRuleKeys.mutation(id),
    mutationFn: (request: SettlementRuleUpdateRequest) => {
      if (id === undefined) throw new Error('No se indicó la regla que se desea actualizar.')
      return updateSettlementRule(id, request)
    },
    onMutate: () => currentSession(queryClient),
    onSuccess: (_rule, _request, session) => refresh(session),
  })
}

export function useUpdateSettlementRuleValidTo(id: number) {
  const { queryClient, refresh } = useRuleMutationRefresh()
  return useMutation({
    mutationKey: settlementRuleKeys.mutation(id),
    mutationFn: (request: SettlementRuleValidToUpdateRequest) => updateSettlementRuleValidTo(id, request),
    onMutate: () => currentSession(queryClient),
    onSuccess: (_rule, _request, session) => refresh(session),
  })
}
