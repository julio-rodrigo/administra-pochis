import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { logout } from '../api/auth.api'
import { clearCsrfToken } from '../api/csrf'

export function useLogout() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  return useMutation({
    mutationFn: logout,
    onSuccess: () => {
      clearCsrfToken()
      queryClient.clear()
      void navigate('/login', { replace: true })
    },
  })
}
