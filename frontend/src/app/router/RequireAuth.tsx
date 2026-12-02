import { isAxiosError } from 'axios'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Button } from '../../components/ui/button'
import { useCurrentUser } from '../../features/auth/hooks/useCurrentUser'

export function RequireAuth() {
  const currentUser = useCurrentUser()
  const location = useLocation()

  if (currentUser.isPending) {
    return (
      <main
        className="grid min-h-svh place-items-center"
        role="status"
        aria-live="polite"
      >
        Verificando sesión...
      </main>
    )
  }

  if (currentUser.data) {
    return <Outlet />
  }

  if (
    currentUser.isError
    && (!isAxiosError(currentUser.error)
      || currentUser.error.response?.status === undefined)
  ) {
    return (
      <main className="grid min-h-svh place-items-center px-4">
        <div className="w-full max-w-sm rounded-xl border bg-card p-6 text-center text-card-foreground">
          <p className="mb-4 text-sm">
            No fue posible comunicarse con el servidor.
          </p>
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() => void currentUser.refetch()}
          >
            Intentar nuevamente
          </Button>
        </div>
      </main>
    )
  }

  return <Navigate to="/login" replace state={{ from: location }} />
}
