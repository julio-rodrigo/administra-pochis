import { Navigate, Outlet } from 'react-router-dom'
import { useCurrentUser } from '../../features/auth/hooks/useCurrentUser'
import type { UserRole } from '../../features/auth/types/auth.types'

interface RequireRoleProps {
  roles: readonly UserRole[]
}

export function RequireRole({ roles }: Readonly<RequireRoleProps>) {
  const currentUser = useCurrentUser()

  if (currentUser.isPending) {
    return (
      <main
        className="grid min-h-svh place-items-center"
        role="status"
        aria-live="polite"
      >
        Verificando permisos...
      </main>
    )
  }

  if (!currentUser.data) {
    return <Navigate to="/login" replace />
  }

  if (!roles.includes(currentUser.data.role)) {
    return (
      <main className="grid min-h-svh place-items-center px-4">
        <section className="w-full max-w-sm rounded-xl border bg-card p-6 text-center text-card-foreground">
          <h1 className="text-xl font-semibold">Acceso denegado</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Tu rol no permite acceder a esta sección.
          </p>
        </section>
      </main>
    )
  }

  return <Outlet />
}
