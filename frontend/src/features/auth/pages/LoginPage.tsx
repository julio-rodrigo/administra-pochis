import { isAxiosError } from 'axios'
import { Navigate, useLocation } from 'react-router-dom'
import { Button } from '../../../components/ui/button'
import { useCurrentUser } from '../hooks/useCurrentUser'
import { LoginForm } from '../components/LoginForm'

export function LoginPage() {
  const location = useLocation()
  const currentUser = useCurrentUser()

  if (currentUser.isPending) {
    return <LoadingScreen />
  }

  if (currentUser.data) {
    const state = location.state as { from?: { pathname?: string } } | null
    return (
      <Navigate
        to={state?.from?.pathname ?? '/dashboard'}
        replace
      />
    )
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

  return (
    <main className="grid min-h-svh place-items-center bg-muted/30 px-4 py-8">
      <section
        className="w-full max-w-sm rounded-xl border bg-card p-6 text-card-foreground shadow-sm"
        aria-labelledby="login-title"
      >
        <h1 id="login-title" className="mb-6 text-2xl font-semibold">
          Iniciar sesión
        </h1>
        <LoginForm />
      </section>
    </main>
  )
}

function LoadingScreen() {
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
