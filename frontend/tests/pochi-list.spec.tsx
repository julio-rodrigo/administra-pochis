// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { routes } from '../src/app/router/router'
import { clearCsrfToken } from '../src/features/auth/api/csrf'
import type { AuthenticatedUser } from '../src/features/auth/types/auth.types'
import type { PochiOwnerOption, PochiResponse } from '../src/features/pochis/types/pochi.types'
import { pochiKeys } from '../src/features/pochis/utils/queryKeys'
import { api } from '../src/services/api'

const originalAdapter = api.defaults.adapter
const admin: AuthenticatedUser = { id: 1, name: 'Ana', username: 'ana', role: 'ADMIN' }
const owner: AuthenticatedUser = { id: 2, name: 'Olga', username: 'olga', role: 'OWNER' }
const records: PochiResponse[] = [
  { id: 3, economicNumber: 'P-03', licensePlate: null, unionName: 'UNTRAC', ownerId: 3, active: false, createdAt: '', updatedAt: '' },
  { id: 1, economicNumber: 'P-01', licensePlate: 'ABC-123', unionName: 'UNTRAC', ownerId: 2, active: true, createdAt: '', updatedAt: '' },
  { id: 2, economicNumber: 'P-02', licensePlate: 'XYZ-456', unionName: 'UNTRAC', ownerId: 2, active: false, createdAt: '', updatedAt: '' },
]
const users: PochiOwnerOption[] = [
  { id: 2, name: 'Olga propietaria', username: 'olga', phone: null, role: 'OWNER', active: true, createdAt: '' },
  { id: 3, name: 'María inactiva', username: 'maria', phone: null, role: 'OWNER', active: false, createdAt: '' },
]

afterEach(() => {
  cleanup()
  api.defaults.adapter = originalAdapter
  clearCsrfToken()
})

function setup(user: AuthenticatedUser, options: {
  data?: PochiResponse[]
  failures?: number
  pending?: Promise<void>
  ownerData?: PochiOwnerOption[]
  cachedUsers?: PochiOwnerOption[]
  pendingUsers?: Promise<void>
  usersFailures?: number
  loginUser?: AuthenticatedUser
  ownerRecords?: PochiResponse[]
} = {}) {
  const requests: string[] = []
  let failures = options.failures ?? 0
  let usersFailures = options.usersFailures ?? 0
  let usersResponses = 0
  let actor: AuthenticatedUser | null = user
  api.defaults.adapter = (async (config) => {
    const url = config.url ?? ''
    requests.push(url)
    if (url === '/api/pochis' && options.pending) await options.pending
    if (url === '/api/users' && options.pendingUsers) await options.pendingUsers
    let data: unknown
    let status = 200
    if (url === '/api/auth/me') {
      status = actor ? 200 : 401
      data = actor
    } else if (url === '/api/auth/csrf') {
      data = { headerName: 'X-CSRF-TOKEN', parameterName: '_csrf', token: 'test-token' }
    } else if (url === '/api/auth/logout') {
      actor = null
      data = {}
    } else if (url === '/api/auth/login') {
      actor = options.loginUser ?? owner
      data = actor
    } else if (url === '/api/users') {
      if (usersFailures > 0) {
        usersFailures--
        throw new AxiosError('Network error', undefined, config)
      }
      data = options.ownerData ?? users
      usersResponses++
    } else if (url === '/api/pochis') {
      data = actor?.role === 'OWNER' && options.ownerRecords ? options.ownerRecords : options.data ?? records
    } else throw new Error(`Unexpected request: ${url}`)
    const response = {
      data,
      status,
      statusText: '',
      headers: new AxiosHeaders(),
      config,
    }
    if (url === '/api/pochis' && failures > 0) {
      failures--
      throw new AxiosError('Network error', undefined, config)
    }
    if (status >= 400) throw new AxiosError('Request failed', undefined, config, undefined, response)
    return response
  }) satisfies AxiosAdapter
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  if (options.cachedUsers) queryClient.setQueryData(pochiKeys.ownerOptions(), options.cachedUsers)
  const router = createMemoryRouter(routes, { initialEntries: ['/app/pochis'] })
  const view = render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>)
  return { ...view, requests, queryClient, router, get usersResponses() { return usersResponses } }
}

describe('Listado de Pochis', () => {
  it('renders sorted matching table and mobile cards for ADMIN', async () => {
    const test = setup(admin)
    expect(await screen.findByRole('heading', { name: 'Pochis' })).toBeTruthy()
    await screen.findAllByText('P-01')
    expect(screen.getByRole('link', { name: 'Nuevo Pochi' }).getAttribute('href')).toBe('/app/pochis/new')
    const table = test.container.querySelector('table')!
    const rows = within(table).getAllByRole('row', { hidden: true }).slice(1)
    expect(rows.map((row) => row.querySelector('td')?.textContent)).toEqual(['P-01', 'P-02', 'P-03'])
    const cards = test.container.querySelectorAll('[data-slot="card"]')
    expect(Array.from(cards, (card) => card.querySelector('[data-slot="card-title"]')?.textContent)).toEqual(['P-01', 'P-02', 'P-03'])
    expect(within(table).getByText('Sin placa')).toBeTruthy()
    await waitFor(() => expect(within(table).getAllByText('Olga propietaria')).toHaveLength(2))
    expect(within(table).getByText('María inactiva')).toBeTruthy()
    expect(within(cards[0] as HTMLElement).getByText('Olga propietaria')).toBeTruthy()
    expect(within(cards[2] as HTMLElement).getByText('María inactiva')).toBeTruthy()
    expect(test.requests.filter((url) => url === '/api/pochis')).toHaveLength(1)
    expect(test.requests.filter((url) => url === '/api/users')).toHaveLength(1)
  })

  it('shows only backend results for OWNER and no administrative controls or user query', async () => {
    const test = setup(owner, { data: [records[1]], cachedUsers: users })
    expect(await screen.findAllByText('P-01')).toHaveLength(2)
    expect(screen.queryByRole('link', { name: 'Nuevo Pochi' })).toBeNull()
    expect(screen.queryByText('P-02')).toBeNull()
    expect(within(test.container.querySelector('table')!).getByText('Olga')).toBeTruthy()
    expect(within(test.container.querySelector('[data-slot="card"]') as HTMLElement).getByText('Olga')).toBeTruthy()
    expect(test.requests).not.toContain('/api/users')
  })

  it('uses the owner ID fallback when a user is missing', async () => {
    setup(admin, { ownerData: [users[0]] })
    expect(await screen.findAllByText('Propietario #3')).toHaveLength(2)
    expect(await screen.findAllByText('Olga propietaria')).toHaveLength(4)
  })

  it('waits for owner names before displaying a fallback', async () => {
    let release!: () => void
    const pendingUsers = new Promise<void>((resolve) => { release = resolve })
    setup(admin, { pendingUsers })
    expect(await screen.findAllByText('Cargando propietario...')).toHaveLength(6)
    expect(screen.queryByText('Propietario #2')).toBeNull()
    release()
    expect(await screen.findAllByText('María inactiva')).toHaveLength(2)
  })

  it('reports an owner lookup failure, uses fallback and retries', async () => {
    const test = setup(admin, { usersFailures: 1, cachedUsers: users })
    expect(await screen.findByText('No fue posible cargar los nombres de propietarios.')).toBeTruthy()
    expect(await screen.findAllByText('Propietario #3')).toHaveLength(2)
    expect(screen.queryByText('María inactiva')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar propietarios' }))
    expect(await screen.findAllByText('María inactiva')).toHaveLength(2)
    expect(test.requests.filter((url) => url === '/api/users')).toHaveLength(2)
  })

  it('clears owner data on logout and does not expose it to the next OWNER session', async () => {
    const nextOwner = { ...owner, name: 'Olga nueva sesión' }
    const test = setup(admin, { loginUser: nextOwner, ownerRecords: [records[1]] })
    expect(await screen.findAllByText('María inactiva')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: /Menú de usuario/ }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Cerrar sesión' }))
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeTruthy()
    expect(test.queryClient.getQueryData(pochiKeys.ownerOptions())).toBeUndefined()
    expect(test.queryClient.getQueryData(pochiKeys.list())).toBeUndefined()
    fireEvent.change(screen.getByLabelText('Usuario'), { target: { value: 'olga' } })
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    expect(await screen.findByRole('heading', { name: 'Inicio' })).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: 'Pochis' }))
    await screen.findAllByText('P-01')
    expect(within(test.container.querySelector('table')!).getByText('Olga nueva sesión')).toBeTruthy()
    expect(within(test.container.querySelector('[data-slot="card"]') as HTMLElement).getByText('Olga nueva sesión')).toBeTruthy()
    expect(screen.queryByText('María inactiva')).toBeNull()
    expect(screen.queryByText('Olga propietaria')).toBeNull()
    expect(test.requests.filter((url) => url === '/api/users')).toHaveLength(1)
  })

  it('does not restore owner names when an ADMIN user request completes after logout', async () => {
    let release!: () => void
    const pendingUsers = new Promise<void>((resolve) => { release = resolve })
    const test = setup(admin, { pendingUsers, ownerRecords: [records[1]] })
    await screen.findAllByText('Cargando propietario...')
    fireEvent.click(screen.getByRole('button', { name: /Menú de usuario/ }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Cerrar sesión' }))
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Usuario'), { target: { value: 'olga' } })
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    await screen.findByRole('heading', { name: 'Inicio' })
    await act(async () => {
      release()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(test.usersResponses).toBe(1)
    expect(test.queryClient.getQueryData(pochiKeys.ownerOptions())).toBeUndefined()
    fireEvent.click(screen.getByRole('link', { name: 'Pochis' }))
    await screen.findAllByText('P-01')
    expect(screen.queryByText('María inactiva')).toBeNull()
    expect(screen.queryByText('Olga propietaria')).toBeNull()
    expect(test.requests.filter((url) => url === '/api/users')).toHaveLength(1)
  })

  it('searches locally by economic number and plate without new requests', async () => {
    const test = setup(admin)
    await screen.findAllByText('P-01')
    const search = screen.getByLabelText('Buscar')
    fireEvent.change(search, { target: { value: '  p-02  ' } })
    expect(screen.getAllByText('P-02')).toHaveLength(2)
    expect(screen.queryByText('P-01')).toBeNull()
    fireEvent.change(search, { target: { value: ' abc-123 ' } })
    expect(screen.getAllByText('P-01')).toHaveLength(2)
    expect(screen.queryByText('P-02')).toBeNull()
    fireEvent.change(search, { target: { value: 'no existe' } })
    expect(screen.getByText('No hay Pochis que coincidan con los filtros.')).toBeTruthy()
    expect(test.requests.filter((url) => url === '/api/pochis')).toHaveLength(1)
  })

  it('filters active and inactive records immediately', async () => {
    setup(admin)
    await screen.findAllByText('P-01')
    fireEvent.click(screen.getByRole('combobox', { name: 'Estado' }))
    const active = await screen.findByRole('option', { name: 'Activos' })
    fireEvent.pointerDown(active, { pointerType: 'mouse' })
    fireEvent.click(active)
    await waitFor(() => expect(screen.queryAllByText('P-02')).toHaveLength(0))
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Estado' }).getAttribute('aria-expanded')).toBe('false'))
    expect(screen.getAllByText('P-01')).toHaveLength(2)
    fireEvent.click(screen.getByRole('combobox', { name: 'Estado' }))
    const inactive = await screen.findByRole('option', { name: 'Inactivos' })
    fireEvent.pointerDown(inactive, { pointerType: 'mouse' })
    fireEvent.click(inactive)
    await waitFor(() => expect(screen.queryAllByText('P-01')).toHaveLength(0))
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Estado' }).getAttribute('aria-expanded')).toBe('false'))
    expect(screen.getAllByText('P-02')).toHaveLength(2)
    expect(screen.getAllByText('P-03')).toHaveLength(2)
    fireEvent.click(screen.getByRole('combobox', { name: 'Estado' }))
    const all = await screen.findByRole('option', { name: 'Todos' })
    fireEvent.pointerDown(all, { pointerType: 'mouse' })
    fireEvent.click(all)
    await waitFor(() => expect(screen.getAllByText('P-01')).toHaveLength(2))
  })

  it('distinguishes loading and a genuinely empty list', async () => {
    let release!: () => void
    const pending = new Promise<void>((resolve) => { release = resolve })
    setup(owner, { data: [], pending })
    expect(await screen.findByRole('status', { name: 'Cargando Pochis' })).toBeTruthy()
    release()
    expect(await screen.findByText('No hay Pochis registrados.')).toBeTruthy()
  })

  it('reports network errors and retries on request', async () => {
    const test = setup(owner, { failures: 1, data: [records[1]] })
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByText('No fue posible cargar los Pochis. Intenta nuevamente.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(screen.getAllByText('P-01')).toHaveLength(2))
    expect(test.requests.filter((url) => url === '/api/pochis')).toHaveLength(2)
  })
})
