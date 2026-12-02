import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Outlet, useNavigate } from 'react-router-dom'
import { clearCsrfToken } from '../../features/auth/api/csrf'
import { authKeys } from '../../features/auth/utils/queryKeys'

export function SessionLostListener() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  useEffect(() => {
    const handleUnauthorized = () => {
      clearCsrfToken()
      queryClient.removeQueries({ queryKey: authKeys.all, exact: false })
      navigate('/login', { replace: true })
    }

    window.addEventListener('auth:unauthorized', handleUnauthorized)
    return () => {
      window.removeEventListener('auth:unauthorized', handleUnauthorized)
    }
  }, [navigate, queryClient])

  return <Outlet />
}
