import { Button } from '../../../components/ui/button'
import { useLogout } from '../hooks/useLogout'
import { useCurrentUser } from '../hooks/useCurrentUser'

export function DashboardPlaceholder() {
  const currentUser = useCurrentUser()
  const logoutMutation = useLogout()

  return (
    <main className="grid min-h-svh place-items-center bg-muted/30 px-4 py-8">
      <section className="w-full max-w-md rounded-xl border bg-card p-6 text-card-foreground">
        <p className="text-sm text-muted-foreground">AdministraPochi</p>
        <h1 className="mt-1 text-2xl font-semibold">
          Página temporal
        </h1>
        {currentUser.data && (
          <p className="mt-3 text-sm">
            Sesión iniciada como <strong>{currentUser.data.name}</strong>{' '}
            ({currentUser.data.role})
          </p>
        )}

        {logoutMutation.isError && (
          <p className="mt-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
            No fue posible cerrar la sesión. Intenta nuevamente.
          </p>
        )}

        <Button
          className="mt-5"
          type="button"
          variant="outline"
          disabled={logoutMutation.isPending}
          onClick={() => logoutMutation.mutate()}
        >
          {logoutMutation.isPending ? 'Cerrando sesión...' : 'Cerrar sesión'}
        </Button>
      </section>
    </main>
  )
}
