// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { routes } from '../src/app/router/router'
import { clearCsrfToken } from '../src/features/auth/api/csrf'
import type { AuthenticatedUser } from '../src/features/auth/types/auth.types'
import type { PochiResponse } from '../src/features/pochis/types/pochi.types'
import { pochiKeys } from '../src/features/pochis/utils/queryKeys'
import { api } from '../src/services/api'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const originalAdapter = api.defaults.adapter
const admin: AuthenticatedUser = { id: 1, name: 'Ana', username: 'ana', role: 'ADMIN' }
const owner: AuthenticatedUser = { id: 2, name: 'Olga', username: 'olga', role: 'OWNER' }
const initialPochi: PochiResponse = {
  id: 7, economicNumber: 'P-07', licensePlate: null, unionName: 'UNTRAC', ownerId: 2,
  active: false, createdAt: '2026-01-02T15:30:00Z', updatedAt: '2026-03-05T16:45:00Z',
}

afterEach(() => {
  cleanup()
  api.defaults.adapter = originalAdapter
  clearCsrfToken()
  vi.clearAllMocks()
})

function setup(user: AuthenticatedUser, options: {
  path?: string
  active?: boolean
  status?: number
  networkError?: boolean
  pending?: Promise<void>
} = {}) {
  let actor: AuthenticatedUser | null = user
  let pochi = { ...initialPochi, active: options.active ?? false }
  const requests: { url: string; method: string | undefined; csrf: unknown }[] = []
  api.defaults.adapter = (async (config) => {
    const url = config.url ?? ''
    const method = config.method
    requests.push({ url, method, csrf: config.headers.get('X-CSRF-TOKEN') })
    let status = 200
    let data: unknown
    if (url === '/api/auth/me') {
      status = actor ? 200 : 401
      data = actor
    } else if (url === '/api/auth/csrf') {
      data = { headerName: 'X-CSRF-TOKEN', parameterName: '_csrf', token: 'test-token' }
    } else if (url === '/api/users') {
      data = []
    } else if (url === '/api/pochis') {
      data = [pochi]
    } else if (url === '/api/pochis/7') {
      data = pochi
    } else if (url === '/api/pochis/7/activate' || url === '/api/pochis/7/deactivate') {
      if (options.pending) await options.pending
      if (options.networkError) throw new AxiosError('Network error', undefined, config)
      status = options.status ?? 200
      if (status === 401) actor = null
      if (status === 200) pochi = { ...pochi, active: url.endsWith('/activate') }
      data = pochi
    } else {
      throw new Error(`Unexpected request: ${url}`)
    }
    const response = { data, status, statusText: '', headers: new AxiosHeaders(), config }
    if (status >= 400) throw new AxiosError('Request failed', undefined, config, undefined, response)
    return response
  }) satisfies AxiosAdapter
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(routes, { initialEntries: [options.path ?? '/app/pochis/7'] })
  const view = render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>)
  return { ...view, queryClient, router, requests, expireSession: () => { actor = null } }
}

describe('Cambios de estado de Pochis', () => {
  it('activates directly, sends CSRF and updates detail and list caches', async () => {
    const test = setup(admin)
    test.queryClient.setQueryData(pochiKeys.list(), [initialPochi])
    fireEvent.click(await screen.findByRole('button', { name: 'Activar Pochi P-07' }))
    expect(await screen.findByRole('button', { name: 'Desactivar Pochi P-07' })).toBeTruthy()
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Pochi activado.'))
    expect(screen.getByText('Activo')).toBeTruthy()
    expect(test.queryClient.getQueryData<PochiResponse>(pochiKeys.detail(7))?.active).toBe(true)
    expect(test.queryClient.getQueryState(pochiKeys.list())?.isInvalidated).toBe(true)
    const request = test.requests.find((item) => item.url === '/api/pochis/7/activate')
    expect(request).toMatchObject({ method: 'patch', csrf: 'test-token' })
    expect(test.requests.some((item) => item.method === 'delete')).toBe(false)
  })

  it('requires confirmation before deactivating and updates the list', async () => {
    const test = setup(admin, { path: '/app/pochis', active: true })
    await screen.findAllByText('P-07')
    const card = test.container.querySelector('[data-slot="card"]') as HTMLElement
    fireEvent.click(within(card).getByRole('button', { name: 'Desactivar Pochi P-07' }))
    const dialog = await screen.findByRole('dialog', { name: 'Desactivar Pochi' })
    expect(within(dialog).getByText(/no elimina físicamente/)).toBeTruthy()
    expect(test.requests.some((item) => item.method === 'patch')).toBe(false)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar desactivación' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Pochi desactivado.'))
    await waitFor(() => expect(within(card).getByRole('button', { name: 'Activar Pochi P-07' })).toBeTruthy())
    expect(within(card).getByText('Inactivo')).toBeTruthy()
    expect(test.queryClient.getQueryData<PochiResponse[]>(pochiKeys.list())?.[0].active).toBe(false)
    expect(test.requests.find((item) => item.method === 'patch')).toMatchObject({ url: '/api/pochis/7/deactivate', csrf: 'test-token' })
  })

  it('cancels the deactivation dialog without a mutation', async () => {
    const test = setup(admin, { active: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Desactivar Pochi P-07' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(test.requests.some((item) => item.method === 'patch')).toBe(false)
    expect(screen.getByText('Activo')).toBeTruthy()
  })

  it('prevents duplicates across mobile and desktop action instances', async () => {
    let release!: () => void
    const pending = new Promise<void>((resolve) => { release = resolve })
    const test = setup(admin, { path: '/app/pochis', pending })
    await screen.findAllByText('P-07')
    const card = test.container.querySelector('[data-slot="card"]') as HTMLElement
    const table = test.container.querySelector('table') as HTMLTableElement
    const mobile = within(card).getByRole('button', { name: 'Activar Pochi P-07' })
    const desktop = within(table).getByRole('button', { name: 'Activar Pochi P-07', hidden: true })
    fireEvent.click(mobile)
    fireEvent.click(desktop)
    await waitFor(() => expect(test.requests.filter((item) => item.method === 'patch')).toHaveLength(1))
    await waitFor(() => expect(mobile.hasAttribute('disabled')).toBe(true))
    expect(desktop.hasAttribute('disabled')).toBe(true)
    release()
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Pochi activado.'))
    expect(test.requests.filter((item) => item.method === 'patch')).toHaveLength(1)
  })

  it('prevents repeated confirmation and closing while deactivation is pending', async () => {
    let release!: () => void
    const pending = new Promise<void>((resolve) => { release = resolve })
    const test = setup(admin, { active: true, pending })
    fireEvent.click(await screen.findByRole('button', { name: 'Desactivar Pochi P-07' }))
    const dialog = await screen.findByRole('dialog')
    const confirm = within(dialog).getByRole('button', { name: 'Confirmar desactivación' })
    fireEvent.click(confirm)
    fireEvent.click(confirm)
    await waitFor(() => expect(test.requests.filter((item) => item.method === 'patch')).toHaveLength(1))
    expect(within(dialog).getByRole('button', { name: 'Desactivando...' }).hasAttribute('disabled')).toBe(true)
    expect(within(dialog).getByRole('button', { name: 'Cancelar' }).hasAttribute('disabled')).toBe(true)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.getByRole('dialog')).toBeTruthy()
    release()
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Pochi desactivado.'))
    expect(test.requests.filter((item) => item.method === 'patch')).toHaveLength(1)
  })

  it.each([
    [403, 'No fue posible cambiar el estado por permisos o seguridad de la sesión.'],
    [404, 'Pochi no encontrado. Actualiza la información.'],
    [500, 'No fue posible cambiar el estado del Pochi. Intenta nuevamente.'],
  ])('reports HTTP %i without changing the displayed state', async (status, message) => {
    const test = setup(admin, { status })
    fireEvent.click(await screen.findByRole('button', { name: 'Activar Pochi P-07' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(message))
    expect(screen.getByText('Inactivo')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Activar Pochi P-07' })).toBeTruthy()
    expect(test.queryClient.getQueryData<PochiResponse>(pochiKeys.detail(7))?.active).toBe(false)
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('reports connection errors and keeps a failed deactivation open without changing state', async () => {
    const test = setup(admin, { active: true, networkError: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Desactivar Pochi P-07' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar desactivación' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('No fue posible cambiar el estado del Pochi. Intenta nuevamente.'))
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByText('Activo')).toBeTruthy()
    expect(test.queryClient.getQueryData<PochiResponse>(pochiKeys.detail(7))?.active).toBe(true)
    expect(within(dialog).getByRole('button', { name: 'Cancelar' }).hasAttribute('disabled')).toBe(false)
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('uses the existing 401 session-loss flow without a duplicate error toast', async () => {
    const test = setup(admin, { status: 401 })
    fireEvent.click(await screen.findByRole('button', { name: 'Activar Pochi P-07' }))
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeTruthy()
    expect(test.router.state.location.pathname).toBe('/login')
    expect(test.queryClient.getQueryData(pochiKeys.detail(7))).toBeUndefined()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('does not repopulate private cache or notify after the session is cleared during a mutation', async () => {
    let release!: () => void
    const pending = new Promise<void>((resolve) => { release = resolve })
    const test = setup(admin, { pending })
    fireEvent.click(await screen.findByRole('button', { name: 'Activar Pochi P-07' }))
    await waitFor(() => expect(test.requests.some((item) => item.method === 'patch')).toBe(true))
    test.expireSession()
    act(() => window.dispatchEvent(new CustomEvent('auth:unauthorized')))
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeTruthy()
    await act(async () => {
      release()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(test.queryClient.getQueryData(pochiKeys.detail(7))).toBeUndefined()
    expect(toast.success).not.toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it.each(['/app/pochis', '/app/pochis/7'])('hides administrative actions from OWNER on %s', async (path) => {
    const test = setup(owner, { path, active: true })
    await screen.findAllByText('P-07')
    expect(screen.queryByRole('button', { name: /Desactivar Pochi/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Activar Pochi/ })).toBeNull()
    expect(test.requests.some((item) => item.url === '/api/users' || item.method === 'patch')).toBe(false)
  })
})
