import { useQuery } from '@tanstack/react-query'
import { getPochi } from '../api/pochis.api'
import { pochiKeys } from '../utils/queryKeys'

export function usePochi(id: number) {
  return useQuery({
    queryKey: pochiKeys.detail(id),
    queryFn: () => getPochi(id),
    enabled: Number.isInteger(id) && id > 0,
  })
}
