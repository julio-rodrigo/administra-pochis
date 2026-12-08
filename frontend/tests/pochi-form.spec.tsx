// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { routes } from '../src/app/router/router'
import { clearCsrfToken } from '../src/features/auth/api/csrf'
import { PochiFormPage } from '../src/features/pochis/pages/PochiFormPage'
import type { AuthenticatedUser } from '../src/features/auth/types/auth.types'
import { pochiKeys } from '../src/features/pochis/utils/queryKeys'
import type { PochiOwnerOption, PochiResponse } from '../src/features/pochis/types/pochi.types'
import { api } from '../src/services/api'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const originalAdapter = api.defaults.adapter
const admin: AuthenticatedUser = { id: 1, name: 'Ana', username: 'ana', role: 'ADMIN' }
const owner: AuthenticatedUser = { id: 2, name: 'Olga', username: 'olga', role: 'OWNER' }
const users: PochiOwnerOption[] = [
  { id: 1, name: 'Ana Admin', username: 'ana', phone: null, role: 'ADMIN', active: true, createdAt: '' },
  { id: 2, name: 'Olga Owner', username: 'olga', phone: null, role: 'OWNER', active: true, createdAt: '' },
  { id: 3, name: 'Inactivo', username: 'inactivo', phone: null, role: 'OWNER', active: false, createdAt: '' },
]
const pochi: PochiResponse = {
  id: 7, economicNumber: 'P-07', licensePlate: null, unionName: 'OTRO', ownerId: 3,
  active: false, createdAt: '2026-01-02T15:30:00Z', updatedAt: '2026-03-05T16:45:00Z',
}
type Request = { url: string; method: string | undefined; data: unknown; csrf: unknown }

afterEach(() => {
  cleanup()
  api.defaults.adapter = originalAdapter
  clearCsrfToken()
  vi.clearAllMocks()
})

function setup(user: AuthenticatedUser, options: {
  path?: string
  pendingMutation?: Promise<void>
  mutationErrors?: Array<{ status: number; data?: unknown }>
  usersFailures?: number
  detailStatus?: number
  ownerData?: PochiOwnerOption[]
  cachedUsers?: boolean
  cachedDetail?: boolean
  usersErrors?: Array<number | 'network' | null>
  detailErrors?: Array<number | 'network' | null>
  isolatedPage?: boolean
  sessionLossOn401?: boolean
} = {}) {
  const requests: Request[] = []
  const mutationErrors = [...(options.mutationErrors ?? [])]
  const usersErrors = [...(options.usersErrors ?? [])]
  const detailErrors = [...(options.detailErrors ?? [])]
  let actor: AuthenticatedUser | null = user
  let usersFailures = options.usersFailures ?? 0
  api.defaults.adapter = (async (config) => {
    const url = config.url ?? ''
    const method = config.method
    requests.push({ url, method, data: config.data, csrf: config.headers.get('X-CSRF-TOKEN') })
    if (url === '/api/users' && usersFailures > 0) {
      usersFailures--
      throw new AxiosError('Network error', undefined, config)
    }
    const queryError = url === '/api/users' ? usersErrors.shift()
      : url === '/api/pochis/7' && method === 'get' ? detailErrors.shift() : undefined
    if (queryError === 'network') throw new AxiosError('Network error', undefined, config)
    if (typeof queryError === 'number') {
      if (queryError === 401 && options.sessionLossOn401) actor = null
      const response = { data: {}, status: queryError, statusText: '', headers: new AxiosHeaders(), config }
      throw new AxiosError('Request failed', undefined, config, undefined, response)
    }
    if (method === 'post' || method === 'put') {
      if (options.pendingMutation) await options.pendingMutation
      const error = mutationErrors.shift()
      if (error) {
        const response = { data: error.data ?? {}, status: error.status, statusText: '', headers: new AxiosHeaders(), config }
        throw new AxiosError('Request failed', undefined, config, undefined, response)
      }
    }
    const status = url === '/api/auth/me' && !actor ? 401
      : url === '/api/pochis/7' && method === 'get' ? options.detailStatus ?? 200 : 200
    let data: unknown
    if (url === '/api/auth/me') data = actor
    else if (url === '/api/auth/csrf') data = { headerName: 'X-CSRF-TOKEN', parameterName: '_csrf', token: 'test-token' }
    else if (url === '/api/users') data = options.ownerData ?? users
    else if (url === '/api/pochis' && method === 'get') data = [pochi]
    else if (url === '/api/pochis' && method === 'post') data = { ...pochi, id: 9, ownerId: 2, unionName: 'UNTRAC' }
    else if (url === '/api/pochis/7') data = pochi
    else if (url === '/api/pochis/9') data = { ...pochi, id: 9, ownerId: 2, unionName: 'UNTRAC' }
    else throw new Error(`Unexpected request: ${method} ${url}`)
    const response = { data, status, statusText: '', headers: new AxiosHeaders(), config }
    if (status >= 400) throw new AxiosError('Request failed', undefined, config, undefined, response)
    return response
  }) satisfies AxiosAdapter
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  queryClient.setQueryData(pochiKeys.list(), [pochi])
  if (options.cachedUsers) queryClient.setQueryData(pochiKeys.ownerOptions(), users, { updatedAt: 1 })
  if (options.cachedDetail) queryClient.setQueryData(pochiKeys.detail(7), pochi, { updatedAt: 1 })
  const testRoutes = options.isolatedPage
    ? [{ path: '/app/pochis/new', element: <PochiFormPage /> }, { path: '/app/pochis/:id/edit', element: <PochiFormPage /> }]
    : routes
  const router = createMemoryRouter(testRoutes, { initialEntries: [options.path ?? '/app/pochis/new'] })
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>)
  return { requests, queryClient, router }
}

async function selectOwner(name: string) {
  fireEvent.click(screen.getByRole('combobox', { name: /Propietario/ }))
  const option = await screen.findByRole('option', { name })
  fireEvent.pointerDown(option, { pointerType: 'mouse' })
  fireEvent.click(option)
  await waitFor(() => expect(screen.getByRole('combobox', { name: /Propietario/ }).getAttribute('aria-expanded')).toBe('false'))
}

describe('Formularios de Pochis', () => {
  it('creates with normalized payload, CSRF, invalidation, toast and detail navigation', async () => {
    const test = setup(admin)
    await screen.findByRole('button', { name: 'Guardar' })
    const union = screen.getByLabelText('Sindicato') as HTMLInputElement
    expect(union.value).toBe('UNTRAC')
    expect(union.readOnly).toBe(true)
    fireEvent.change(screen.getByLabelText(/Número económico/), { target: { value: ' p-09 ' } })
    fireEvent.change(screen.getByLabelText('Placa'), { target: { value: ' ab-123 ' } })
    fireEvent.click(screen.getByRole('combobox', { name: /Propietario/ }))
    expect(await screen.findByRole('option', { name: 'Ana Admin' })).toBeTruthy()
    expect(screen.getByRole('option', { name: 'Olga Owner' })).toBeTruthy()
    expect(screen.queryByRole('option', { name: /Inactivo/ })).toBeNull()
    const option = screen.getByRole('option', { name: 'Olga Owner' })
    fireEvent.pointerDown(option, { pointerType: 'mouse' })
    fireEvent.click(option)
    await waitFor(() => expect(screen.getByRole('combobox', { name: /Propietario/ }).getAttribute('aria-expanded')).toBe('false'))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(test.router.state.location.pathname).toBe('/app/pochis/9'))
    const request = test.requests.find((item) => item.url === '/api/pochis' && item.method === 'post')!
    expect(JSON.parse(String(request.data))).toEqual({ economicNumber: 'P-09', licensePlate: 'AB-123', ownerId: 2, unionName: 'UNTRAC' })
    expect(request.csrf).toBe('test-token')
    expect(test.queryClient.getQueryState(pochiKeys.list())?.isInvalidated).toBe(true)
    expect(toast.success).toHaveBeenCalledWith('Pochi creado.')
  })

  it('validates required fields and lengths without sending a mutation', async () => {
    const test = setup(admin)
    await screen.findByRole('button', { name: 'Guardar' })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('El número económico es obligatorio.')).toBeTruthy()
    expect(screen.getByText('Selecciona un propietario válido.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText(/Número económico/), { target: { value: '12345678901' } })
    fireEvent.change(screen.getByLabelText('Placa'), { target: { value: '12345678901' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('El número económico no puede superar 10 caracteres.')).toBeTruthy()
    expect(screen.getByText('La placa no puede superar 10 caracteres.')).toBeTruthy()
    expect(test.requests.some((request) => request.method === 'post')).toBe(false)
  })

  it('retains the current inactive owner and sends a complete PUT without union or status', async () => {
    const test = setup(admin, { path: '/app/pochis/7/edit' })
    expect(await screen.findByDisplayValue('P-07')).toBeTruthy()
    expect((screen.getByLabelText('Sindicato') as HTMLInputElement).value).toBe('OTRO')
    expect(screen.getByRole('combobox', { name: /Propietario/ }).textContent).toContain('Inactivo (inactivo)')
    fireEvent.click(screen.getByRole('combobox', { name: /Propietario/ }))
    const inactive = await screen.findByRole('option', { name: 'Inactivo (inactivo)' })
    expect(inactive.getAttribute('aria-disabled')).toBe('true')
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.getByRole('combobox', { name: /Propietario/ }).getAttribute('aria-expanded')).toBe('false'))
    expect(screen.getByRole('combobox', { name: /Propietario/ }).textContent).toContain('Inactivo (inactivo)')
    fireEvent.change(screen.getByLabelText(/Número económico/), { target: { value: ' p-08 ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(test.router.state.location.pathname).toBe('/app/pochis/7'))
    const request = test.requests.find((item) => item.method === 'put')!
    expect(JSON.parse(String(request.data))).toEqual({ economicNumber: 'P-08', licensePlate: null, ownerId: 3 })
    expect(request.csrf).toBe('test-token')
    expect(test.queryClient.getQueryState(pochiKeys.list())?.isInvalidated).toBe(true)
    expect(toast.success).toHaveBeenCalledWith('Pochi actualizado.')
  })

  it('does not allow reassigning an inactive owner after choosing an active user', async () => {
    const test = setup(admin, { path: '/app/pochis/7/edit' })
    await screen.findByDisplayValue('P-07')
    await selectOwner('Ana Admin')
    expect(screen.getByRole('combobox', { name: /Propietario/ }).textContent).toContain('Ana Admin')
    fireEvent.click(screen.getByRole('combobox', { name: /Propietario/ }))
    await screen.findByRole('option', { name: 'Olga Owner' })
    const inactive = screen.getByRole('option', { name: /Inactivo/ })
    expect(inactive.getAttribute('aria-disabled')).toBe('true')
    fireEvent.pointerDown(inactive, { pointerType: 'mouse' })
    fireEvent.click(inactive)
    expect(screen.getByRole('combobox', { name: /Propietario/ }).textContent).toContain('Ana Admin')
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.getByRole('combobox', { name: /Propietario/ }).getAttribute('aria-expanded')).toBe('false'))
    expect(screen.getByRole('combobox', { name: /Propietario/ }).textContent).toContain('Ana Admin')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(test.router.state.location.pathname).toBe('/app/pochis/7'))
    const request = test.requests.find((item) => item.method === 'put')!
    expect(JSON.parse(String(request.data)).ownerId).toBe(1)
  })

  it('preserves an owner missing from the users response without making it selectable', async () => {
    const test = setup(admin, { path: '/app/pochis/7/edit', ownerData: users.slice(0, 2) })
    await screen.findByDisplayValue('P-07')
    expect(screen.getByRole('combobox', { name: /Propietario/ }).textContent).toContain('Propietario #3 (no disponible)')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(test.router.state.location.pathname).toBe('/app/pochis/7'))
    const request = test.requests.find((item) => item.method === 'put')!
    expect(JSON.parse(String(request.data)).ownerId).toBe(3)
  })

  it('preserves form values and maps backend validation, conflict and missing owner errors', async () => {
    const test = setup(admin, { mutationErrors: [
      { status: 400, data: { errors: { economicNumber: 'invalid' } } },
      { status: 409 },
      { status: 404 },
    ] })
    await screen.findByRole('button', { name: 'Guardar' })
    fireEvent.change(screen.getByLabelText(/Número económico/), { target: { value: 'P-09' } })
    await selectOwner('Olga Owner')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Revisa el número económico.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('El número económico o la placa ya están registrados.')).toBeTruthy()
    expect((screen.getByLabelText(/Número económico/) as HTMLInputElement).value).toBe('P-09')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('No se encontró el propietario. Selecciona otro.')).toBeTruthy()
    expect(test.router.state.location.pathname).toBe('/app/pochis/new')
  })

  it('prevents duplicate submissions while a request is pending', async () => {
    let release!: () => void
    const pending = new Promise<void>((resolve) => { release = resolve })
    const test = setup(admin, { pendingMutation: pending })
    await screen.findByRole('button', { name: 'Guardar' })
    fireEvent.change(screen.getByLabelText(/Número económico/), { target: { value: 'P-09' } })
    await selectOwner('Ana Admin')
    const form = screen.getByRole('button', { name: 'Guardar' }).closest('form')!
    fireEvent.submit(form)
    fireEvent.submit(form)
    await waitFor(() => expect(test.requests.filter((item) => item.method === 'post')).toHaveLength(1))
    expect(screen.getByRole('button', { name: 'Guardando...' }).hasAttribute('disabled')).toBe(true)
    release()
    await waitFor(() => expect(test.router.state.location.pathname).toBe('/app/pochis/9'))
    expect(test.requests.filter((item) => item.method === 'post')).toHaveLength(1)
  })

  it('keeps the edit form available for a 404 returned during save', async () => {
    const test = setup(admin, { path: '/app/pochis/7/edit', mutationErrors: [{ status: 404 }] })
    await screen.findByDisplayValue('P-07')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('No se encontró el Pochi o el propietario. Verifica los datos.')).toBeTruthy()
    expect(test.router.state.location.pathname).toBe('/app/pochis/7/edit')
    expect(screen.getByDisplayValue('P-07')).toBeTruthy()
  })

  it.each(['/app/pochis/new', '/app/pochis/7/edit'])('denies OWNER access to %s without loading private admin data', async (path) => {
    const test = setup(owner, { path })
    expect(await screen.findByRole('heading', { name: 'Acceso denegado' })).toBeTruthy()
    expect(test.requests.map((request) => request.url)).toEqual(['/api/auth/me'])
  })

  it('shows and retries an owner loading error', async () => {
    const test = setup(admin, { usersFailures: 1 })
    expect(await screen.findByText('No fue posible cargar los propietarios.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar propietarios' }))
    expect(await screen.findByRole('button', { name: 'Guardar' })).toBeTruthy()
    expect(test.requests.filter((request) => request.url === '/api/users')).toHaveLength(2)
  })

  it('shows not found when editing a missing Pochi', async () => {
    setup(admin, { path: '/app/pochis/7/edit', detailStatus: 404 })
    expect(await screen.findByText('Pochi no encontrado.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull()
  })

  it.each([401, 403, 404, 500, 'network'] as const)(
    'blocks creation with cached owners after a %s error and recovers after retry',
    async (error) => {
      const test = setup(admin, { cachedUsers: true, usersErrors: [error], isolatedPage: true })
      expect(await screen.findByRole('button', { name: 'Reintentar propietarios' })).toBeTruthy()
      expect(test.queryClient.getQueryData(pochiKeys.ownerOptions())).toEqual(users)
      expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Reintentar propietarios' }))
      expect(await screen.findByRole('button', { name: 'Guardar' })).toBeTruthy()
      expect(screen.queryByRole('alert')).toBeNull()
    },
  )

  it.each([401, 403, 404, 500, 'network'] as const)(
    'blocks editing with cached detail after a %s error and recovers after retry',
    async (error) => {
      const test = setup(admin, {
        path: '/app/pochis/7/edit', cachedUsers: true, cachedDetail: true, detailErrors: [error], isolatedPage: true,
      })
      expect(await screen.findByRole('button', { name: 'Reintentar Pochi' })).toBeTruthy()
      expect(test.queryClient.getQueryData(pochiKeys.detail(7))).toEqual(pochi)
      expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Reintentar Pochi' }))
      expect(await screen.findByDisplayValue('P-07')).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Guardar' })).toBeTruthy()
    },
  )

  it('removes an already rendered edit form when an owner refresh fails and restores it on retry', async () => {
    const test = setup(admin, { path: '/app/pochis/7/edit', usersErrors: [null, 'network'] })
    await screen.findByRole('button', { name: 'Guardar' })
    await act(async () => { await test.queryClient.invalidateQueries({ queryKey: pochiKeys.ownerOptions() }) })
    expect(await screen.findByRole('button', { name: 'Reintentar propietarios' })).toBeTruthy()
    expect(test.queryClient.getQueryData(pochiKeys.ownerOptions())).toEqual(users)
    expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar propietarios' }))
    expect(await screen.findByRole('button', { name: 'Guardar' })).toBeTruthy()
  })

  it.each(['users', 'detail'] as const)('uses the existing session-loss flow for a 401 from %s', async (source) => {
    const test = setup(admin, {
      path: '/app/pochis/7/edit', cachedUsers: true, cachedDetail: true, sessionLossOn401: true,
      usersErrors: source === 'users' ? [401] : [], detailErrors: source === 'detail' ? [401] : [],
    })
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeTruthy()
    expect(test.queryClient.getQueryData(pochiKeys.ownerOptions())).toBeUndefined()
    expect(test.queryClient.getQueryData(pochiKeys.detail(7))).toBeUndefined()
    expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull()
  })
})
