import { useQuery } from '@tanstack/react-query'
import { getCurrentUser } from '../api/auth.api'
import { authKeys } from '../utils/queryKeys'
import { AUTH_QUERY_STALE_TIME } from '../auth.constants'

export function useCurrentUser() {
  return useQuery({
    queryKey: authKeys.currentUser(),
    queryFn: getCurrentUser,
    staleTime: AUTH_QUERY_STALE_TIME,
    retry: false,
    refetchOnWindowFocus: false,
  })
}
