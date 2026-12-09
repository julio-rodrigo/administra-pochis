// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { routes } from '../src/app/router/router'
import { clearCsrfToken } from '../src/features/auth/api/csrf'
import type { AuthenticatedUser } from '../src/features/auth/types/auth.types'
import type { DriverResponse } from '../src/features/drivers/types/driver.types'
import { driverKeys } from '../src/features/drivers/utils/queryKeys'
import { api } from '../src/services/api'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const originalAdapter = api.defaults.adapter
const admin: AuthenticatedUser = { id: 1, name: 'Ana', username: 'ana', role: 'ADMIN' }
const owner: AuthenticatedUser = { id: 2, name: 'Omar', username: 'omar', role: 'OWNER' }
const initialDriver: DriverResponse = {
  id: 8, firstName: 'Ana', firstLastName: 'López', secondLastName: null, fullName: 'Ana López',
  curp: 'ABCDEFGHIJKLMNOPQR', bloodType: 'O_POSITIVE', employmentStatus: 'ACTIVE',
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
}

afterEach(() => {
  cleanup()
  api.defaults.adapter = originalAdapter
  clearCsrfToken()
  vi.clearAllMocks()
})

function setup(user: AuthenticatedUser, options: {
  path?: string
  pending?: Promise<void>
  initialStatus?: DriverResponse['employmentStatus']
  mutationStatus?: number
} = {}) {
  let driver = { ...initialDriver, employmentStatus: options.initialStatus ?? initialDriver.employmentStatus }
  let deleted = options.path === '/app/drivers/deleted'
  const actor: AuthenticatedUser | null = user
  const requests: Array<{ url: string; method: string | undefined; csrf: unknown }> = []
  api.defaults.adapter = (async (config) => {
    const url = config.url ?? ''
    const method = config.method
    requests.push({ url, method, csrf: config.headers.get('X-CSRF-TOKEN') })
    if (url === '/api/auth/me') {
      if (!actor) {
        const response = { data: {}, status: 401, statusText: '', headers: new AxiosHeaders(), config }
        throw new AxiosError('Unauthorized', undefined, config, undefined, response)
      }
      return { data: actor, status: 200, statusText: '', headers: new AxiosHeaders(), config }
    }
    if (url === '/api/auth/csrf') {
      return { data: { headerName: 'X-CSRF-TOKEN', parameterName: '_csrf', token: 'test-token' }, status: 200, statusText: '', headers: new AxiosHeaders(), config }
    }
    if (url === '/api/drivers' && method === 'get') {
      return { data: deleted ? [] : [driver], status: 200, statusText: '', headers: new AxiosHeaders(), config }
    }
    if (url === '/api/drivers/deleted' && method === 'get') {
      return { data: deleted ? [{ ...driver, employmentStatus: 'INACTIVE' }] : [], status: 200, statusText: '', headers: new AxiosHeaders(), config }
    }
    if (url === '/api/drivers/8' && method === 'get') {
      return { data: driver, status: 200, statusText: '', headers: new AxiosHeaders(), config }
    }
    if (url === '/api/drivers/8/activate' || url === '/api/drivers/8/deactivate') {
      if (options.pending) await options.pending
      if (options.mutationStatus && options.mutationStatus !== 200) {
        const response = { data: {}, status: options.mutationStatus, statusText: '', headers: new AxiosHeaders(), config }
        throw new AxiosError('Request failed', undefined, config, undefined, response)
      }
      driver = { ...driver, employmentStatus: url.endsWith('/activate') ? 'ACTIVE' : 'INACTIVE' }
      return { data: driver, status: 200, statusText: '', headers: new AxiosHeaders(), config }
    }
    if (url === '/api/drivers/8' && method === 'delete') {
      deleted = true
      driver = { ...driver, employmentStatus: 'INACTIVE' }
      return { data: '', status: 204, statusText: '', headers: new AxiosHeaders(), config }
    }
    if (url === '/api/drivers/8/restore' && method === 'patch') {
      deleted = false
      driver = { ...driver, employmentStatus: 'INACTIVE' }
      return { data: driver, status: 200, statusText: '', headers: new AxiosHeaders(), config }
    }
    throw new Error(`Unexpected request: ${method} ${url}`)
  }) satisfies AxiosAdapter
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(routes, { initialEntries: [options.path ?? '/app/drivers/8'] })
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>)
  return { queryClient, router, requests }
}

describe('Driver admin actions', () => {
  it('requires confirmation before deactivation and sends the CSRF-protected endpoint', async () => {
    const test = setup(admin, { path: '/app/drivers/8' })
    expect(await screen.findByRole('button', { name: 'Desactivar' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Desactivar' }))
    const dialog = await screen.findByRole('dialog', { name: 'Desactivar conductor' })
    expect(within(dialog).getByText(/Las asignaciones existentes no se eliminan automáticamente/)).toBeTruthy()
    expect(test.requests.some((request) => request.url.endsWith('/deactivate'))).toBe(false)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Desactivar' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Confirmar desactivación' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Conductor desactivado.'))
    expect(test.requests.find((request) => request.url.endsWith('/deactivate'))).toMatchObject({
      method: 'patch', csrf: 'test-token',
    })

    expect(screen.getByText('Inactivo')).toBeTruthy()
    expect(test.queryClient.getQueryData<DriverResponse>(driverKeys.detail(8))?.employmentStatus).toBe('INACTIVE')
  })

  it('lets ADMIN activate directly without a confirmation dialog', async () => {
    const test = setup(admin, { path: '/app/drivers/8', initialStatus: 'INACTIVE' })
    fireEvent.click(await screen.findByRole('button', { name: 'Activar' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Conductor activado.'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(test.requests.find((request) => request.url.endsWith('/activate'))).toMatchObject({
      method: 'patch', csrf: 'test-token',
    })
    expect(screen.getByText('Activo')).toBeTruthy()
  })

  it('prevents duplicate state requests and preserves state/dialog after a server error', async () => {
    let release!: () => void
    const pending = new Promise<void>((resolve) => { release = resolve })
    const test = setup(admin, { path: '/app/drivers/8', pending, initialStatus: 'INACTIVE' })
    const activate = await screen.findByRole('button', { name: 'Activar' })
    fireEvent.click(activate)
    fireEvent.click(activate)
    await waitFor(() => expect(test.requests.filter((request) => request.url.endsWith('/activate'))).toHaveLength(1))
    release()
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Conductor activado.'))
    expect(test.requests.filter((request) => request.url.endsWith('/activate'))).toHaveLength(1)

    cleanup()
    vi.clearAllMocks()
    const failed = setup(admin, { path: '/app/drivers/8', mutationStatus: 500 })
    fireEvent.click(await screen.findByRole('button', { name: 'Desactivar' }))
    const dialog = await screen.findByRole('dialog', { name: 'Desactivar conductor' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar desactivación' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('No fue posible cambiar el estado del conductor. Intenta nuevamente.'))
    expect(screen.getByRole('dialog', { name: 'Desactivar conductor' })).toBeTruthy()
    expect(screen.getByText('Activo')).toBeTruthy()
    expect(failed.requests.some((request) => request.url.endsWith('/deactivate'))).toBe(true)
  })

  it('keeps delete confirmation on list, removes the detail cache and invalidates lists', async () => {
    const test = setup(admin, { path: '/app/drivers' })
    await screen.findAllByText('Ana López')
    fireEvent.click(screen.getAllByRole('button', { name: 'Acciones para Ana López' })[0])
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Eliminar' }))
    const dialog = await screen.findByRole('dialog', { name: 'Eliminar conductor' })
    expect(within(dialog).getByText(/se conservará su historial/)).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar eliminación' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Conductor eliminado. Puedes restaurarlo desde Eliminados.'))
    await waitFor(() => expect(screen.getByText('No hay conductores registrados.')).toBeTruthy())
    expect(test.requests.find((request) => request.method === 'delete')).toMatchObject({
      url: '/api/drivers/8', csrf: 'test-token',
    })
    expect(test.queryClient.getQueryData(driverKeys.detail(8))).toBeUndefined()
    expect(test.router.state.location.pathname).toBe('/app/drivers')
  })

  it('restores from the deleted list without reactivating and stays on that page', async () => {
    const test = setup(admin, { path: '/app/drivers/deleted' })
    expect(await screen.findAllByText('Ana López')).toHaveLength(2)
    fireEvent.click(screen.getAllByRole('button', { name: 'Restaurar' })[0])
    const dialog = await screen.findByRole('dialog', { name: 'Restaurar conductor' })
    expect(within(dialog).getByText(/permanecerá inactivo/)).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar restauración' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Conductor restaurado. Permanece inactivo.'))
    await waitFor(() => expect(screen.getByText('No hay conductores eliminados.')).toBeTruthy())
    expect(test.requests.find((request) => request.url.endsWith('/restore'))).toMatchObject({
      method: 'patch', csrf: 'test-token',
    })
    expect(test.queryClient.getQueryData<DriverResponse>(driverKeys.detail(8))?.employmentStatus).toBe('INACTIVE')
    expect(test.router.state.location.pathname).toBe('/app/drivers/deleted')
  })

  it('keeps OWNER detail read-only and blocks administrative deleted route', async () => {
    const test = setup(owner, { path: '/app/drivers/8' })
    expect(await screen.findByText('Ana López')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Eliminar' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Activar' })).toBeNull()
    expect(test.requests.some((request) => ['patch', 'delete'].includes(request.method ?? ''))).toBe(false)
  })
})
