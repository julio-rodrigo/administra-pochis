import { useQuery } from '@tanstack/react-query'
import { getPochis } from '../api/pochis.api'
import { pochiKeys } from '../utils/queryKeys'

export function usePochis() {
  return useQuery({
    queryKey: pochiKeys.list(),
    queryFn: getPochis,
  })
}
