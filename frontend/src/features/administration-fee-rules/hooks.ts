import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authKeys } from '../auth/utils/queryKeys'
import { createRule, deactivateRule, getApplicableRule, getRule, getRules, updateRule } from './api'
import type { AdministrationFeeRuleFilters, AdministrationFeeRuleUpdate } from './types'

export const ruleKeys = { all: ['administration-fee-rules'] as const, list: (filters: AdministrationFeeRuleFilters) => ['administration-fee-rules', 'list', filters] as const, detail: (id: number) => ['administration-fee-rules', 'detail', id] as const }
export function useRules(filters: AdministrationFeeRuleFilters, enabled = true) {
  return useQuery({ queryKey: ruleKeys.list(filters), queryFn: () => getRules(filters), enabled })
}
export function useRule(id: number) {
  return useQuery({ queryKey: ruleKeys.detail(id), queryFn: () => getRule(id), enabled: Number.isSafeInteger(id) && id > 0 })
}
export function useApplicableRule(pochiId: number, date: string) {
  return useQuery({ queryKey: [...ruleKeys.all, 'applicable', pochiId, date], queryFn: () => getApplicableRule(pochiId, date), enabled: Number.isSafeInteger(pochiId) && pochiId > 0 && !!date, retry: false })
}
function useRuleMutation<T, R>(mutationFn: (request: T) => Promise<R>) {
  const client = useQueryClient()
  const session = () => client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
  return useMutation({ mutationFn, onMutate: session, onSuccess: async (_result, _request, initial) => {
    if (initial === session()) await client.invalidateQueries({ queryKey: ruleKeys.all })
  } })
}
export function useCreateRule() { return useRuleMutation(createRule) }
export function useUpdateRule(id: number) { return useRuleMutation((request: AdministrationFeeRuleUpdate) => updateRule(id, request)) }
export function useDeactivateRule(id: number) { return useRuleMutation(() => deactivateRule(id)) }
