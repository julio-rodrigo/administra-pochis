import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { authKeys } from '../auth/utils/queryKeys'
import { closingKeys } from '../weekly-closings/hooks/useWeeklyClosings'
import { cancelDebt, createDebt, createDebtPayment, getDebt, getDebtPayments, getDebts } from './api'
import type { CreateDebt, CreatePayment, DebtFilters } from './types'

export const debtKeys = {
  all: ['debts'] as const,
  list: (filters: DebtFilters) => ['debts', 'list', filters] as const,
  detail: (id: number) => ['debts', 'detail', id] as const,
  payments: (id: number) => ['debts', 'payments', id] as const,
}
const validId = (id: number) => Number.isSafeInteger(id) && id > 0
export function useDebts(filters: DebtFilters, enabled = true) {
  return useQuery({ queryKey: debtKeys.list(filters), queryFn: () => getDebts(filters), enabled })
}
export function useDebt(id: number) {
  return useQuery({ queryKey: debtKeys.detail(id), queryFn: () => getDebt(id), enabled: validId(id) })
}
export function useDebtPayments(id: number) {
  return useQuery({ queryKey: debtKeys.payments(id), queryFn: () => getDebtPayments(id), enabled: validId(id) })
}
function useDebtMutation<T, R>(mutationFn: (request: T) => Promise<R>, id?: number) {
  const client = useQueryClient()
  const session = () => client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
  async function refresh() {
    await Promise.all([
      client.invalidateQueries({ queryKey: debtKeys.all }),
      client.invalidateQueries({ queryKey: closingKeys.all }),
    ])
  }
  return useMutation({
    mutationKey: ['debts', 'mutation', id],
    mutationFn,
    onMutate: session,
    onSuccess: async (_result, _variables, initial) => { if (initial === session()) await refresh() },
    onError: async (error, _variables, initial) => {
      if (initial === session() && isAxiosError(error) && error.response?.status === 409) await refresh()
    },
  })
}
export function useCreateDebt() {
  return useDebtMutation((request: CreateDebt) => createDebt(request))
}
export function useCreateDebtPayment(id: number) {
  return useDebtMutation((request: CreatePayment) => createDebtPayment(id, request), id)
}
export function useCancelDebt(id: number) {
  return useDebtMutation((reason: string) => cancelDebt(id, reason), id)
}
