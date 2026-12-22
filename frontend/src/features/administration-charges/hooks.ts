import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authKeys } from '../auth/utils/queryKeys'
import { closingKeys } from '../weekly-closings/hooks/useWeeklyClosings'
import { createCharge, getCharge, getChargePreview, getCharges } from './api'
import type { AdministrationChargeFilters } from './types'

export const chargeKeys = { all: ['administration-charges'] as const, list: (filters: AdministrationChargeFilters) => ['administration-charges', filters] as const, detail: (id: number) => ['administration-charges', 'detail', id] as const, preview: (pochiId: number | null, date: string | null) => ['administration-charges', 'preview', pochiId, date] as const }
export function useCharges(filters: AdministrationChargeFilters, enabled = true) {
  return useQuery({ queryKey: chargeKeys.list(filters), queryFn: () => getCharges(filters), enabled })
}
export function useCharge(id: number) {
  return useQuery({ queryKey: chargeKeys.detail(id), queryFn: () => getCharge(id), enabled: Number.isSafeInteger(id) && id > 0 })
}
export function useChargePreview(selection: { pochiId: number; chargeDate: string } | null) {
  return useQuery({
    queryKey: chargeKeys.preview(selection?.pochiId ?? null, selection?.chargeDate ?? null),
    queryFn: ({ signal }) => {
      if (!selection) throw new Error('Se requieren Pochi y fecha para la previsualización.')
      return getChargePreview(selection.pochiId, selection.chargeDate, signal)
    },
    enabled: selection !== null,
    staleTime: 0,
    refetchOnMount: 'always',
  })
}
export function useCreateCharge() {
  const client = useQueryClient()
  const session = () => client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
  return useMutation({ mutationFn: createCharge, onMutate: session, onSuccess: async (_result, _request, initial) => {
    if (initial === session()) await Promise.all([
      client.invalidateQueries({ queryKey: chargeKeys.all }),
      client.invalidateQueries({ queryKey: closingKeys.all }),
    ])
  } })
}
