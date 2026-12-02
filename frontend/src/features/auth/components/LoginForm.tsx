import { zodResolver } from '@hookform/resolvers/zod'
import { isAxiosError } from 'axios'
import { useForm } from 'react-hook-form'
import { Button } from '../../../components/ui/button'
import { useLogin } from '../hooks/useLogin'
import { loginSchema } from '../schemas/login.schema'
import type { LoginFormValues } from '../types/auth.types'

export function LoginForm() {
  const loginMutation = useLogin()
  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      username: '',
      password: '',
    },
  })

  async function onSubmit(values: LoginFormValues) {
    form.clearErrors('root')

    try {
      await loginMutation.mutateAsync(values)
      form.reset({ username: values.username, password: '' })
    } catch (error: unknown) {
      form.setValue('password', '')

      if (isAxiosError(error)) {
        const status = error.response?.status
        if (status === 401) {
          form.setError('root', {
            message: 'Usuario o contraseña incorrectos.',
          })
        } else if (status === 403) {
          form.setError('root', {
            message:
              'No fue posible validar la seguridad de la sesión. Intenta nuevamente.',
          })
        } else {
          form.setError('root', {
            message:
              'No fue posible comunicarse con el servidor. Intenta nuevamente.',
          })
        }
        return
      }

      form.setError('root', {
        message: 'No fue posible iniciar sesión. Intenta nuevamente.',
      })
    }
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={form.handleSubmit(onSubmit)}
      noValidate
    >
      <div className="grid gap-1.5">
        <label htmlFor="username" className="text-sm font-medium">
          Usuario
        </label>
        <input
          id="username"
          type="text"
          autoComplete="username"
          className="h-9 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          aria-invalid={Boolean(form.formState.errors.username)}
          {...form.register('username')}
        />
        {form.formState.errors.username && (
          <p className="text-sm text-destructive" role="alert">
            {form.formState.errors.username.message}
          </p>
        )}
      </div>

      <div className="grid gap-1.5">
        <label htmlFor="password" className="text-sm font-medium">
          Contraseña
        </label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          className="h-9 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          aria-invalid={Boolean(form.formState.errors.password)}
          {...form.register('password')}
        />
        {form.formState.errors.password && (
          <p className="text-sm text-destructive" role="alert">
            {form.formState.errors.password.message}
          </p>
        )}
      </div>

      {form.formState.errors.root && (
        <p
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          role="alert"
        >
          {form.formState.errors.root.message}
        </p>
      )}

      <Button type="submit" size="lg" disabled={loginMutation.isPending}>
        {loginMutation.isPending ? 'Iniciando sesión...' : 'Iniciar sesión'}
      </Button>
    </form>
  )
}
