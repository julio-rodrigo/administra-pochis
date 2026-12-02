import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Outlet, useNavigate } from 'react-router-dom'
import { clearCsrfToken } from '../../features/auth/api/csrf'

export function SessionLostListener() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  useEffect(() => {
    const handleUnauthorized = () => {
      clearCsrfToken()
      queryClient.clear()
      void navigate('/login', { replace: true })
    }

    window.addEventListener('auth:unauthorized', handleUnauthorized)
    return () => {
      window.removeEventListener('auth:unauthorized', handleUnauthorized)
    }
  }, [navigate, queryClient])

  return <Outlet />
}
