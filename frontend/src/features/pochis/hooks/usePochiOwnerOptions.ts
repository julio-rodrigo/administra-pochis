import { useQuery } from '@tanstack/react-query'
import type { UserRole } from '../../auth/types/auth.types'
import { getPochiOwnerOptions } from '../api/pochis.api'
import { pochiKeys } from '../utils/queryKeys'

export function usePochiOwnerOptions(role: UserRole) {
  return useQuery({
    queryKey: pochiKeys.ownerOptions(),
    queryFn: getPochiOwnerOptions,
    enabled: role === 'ADMIN',
  })
}
