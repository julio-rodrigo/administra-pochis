import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useLocation } from 'react-router-dom'
import { login } from '../api/auth.api'
import { clearCsrfToken, refreshCsrfToken } from '../api/csrf'
import { authKeys } from '../utils/queryKeys'
import type { LoginFormValues, AuthenticatedUser } from '../types/auth.types'

interface LoginLocationState {
  from?: {
    pathname?: string
  }
}

export function useLogin() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()

  return useMutation({
    mutationFn: async (credentials: LoginFormValues) => {
      const user = await login(credentials)
      clearCsrfToken()
      await refreshCsrfToken()
      return user
    },
    onSuccess: (user: AuthenticatedUser) => {
      queryClient.setQueryData(authKeys.currentUser(), user)
      const state = location.state as LoginLocationState | null
      const destination = state?.from?.pathname ?? '/dashboard'
      void navigate(destination, { replace: true })
    },
  })
}
