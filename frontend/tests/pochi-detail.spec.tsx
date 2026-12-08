// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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
const pochi: PochiResponse = {
  id: 7, economicNumber: 'P-07', licensePlate: null, unionName: 'UNTRAC', ownerId: 2, active: false,
  createdAt: '2026-01-02T15:30:00Z', updatedAt: '2026-03-05T16:45:00Z',
}
const users: PochiOwnerOption[] = [
  { id: 2, name: 'Olga propietaria', username: 'olga', phone: null, role: 'OWNER', active: true, createdAt: '2026-01-01T00:00:00Z' },
]

afterEach(() => {
  cleanup()
  api.defaults.adapter = originalAdapter
  clearCsrfToken()
})

function setup(user: AuthenticatedUser, options: {
  path?: string
  status?: number
  failures?: number
  pending?: Promise<void>
  cachedUsers?: PochiOwnerOption[]
  cachedDetail?: PochiResponse
  detail?: PochiResponse
  ownerData?: PochiOwnerOption[]
  pendingUsers?: Promise<void>
  usersFailures?: number
} = {}) {
  const requests: string[] = []
  let failures = options.failures ?? 0
  let usersFailures = options.usersFailures ?? 0
  api.defaults.adapter = (async (config) => {
    const url = config.url ?? ''
    requests.push(url)
    if (url === '/api/pochis/7' && options.pending) await options.pending
    if (url === '/api/users' && options.pendingUsers) await options.pendingUsers
    if (url !== '/api/auth/me' && url !== '/api/pochis/7' && url !== '/api/pochis' && url !== '/api/users') {
      throw new Error(`Unexpected request: ${url}`)
    }
    if (url === '/api/pochis/7' && failures > 0) {
      failures--
      throw new AxiosError('Network error', undefined, config)
    }
    if (url === '/api/users' && usersFailures > 0) {
      usersFailures--
      const response = { data: {}, status: 403, statusText: '', headers: new AxiosHeaders(), config }
      throw new AxiosError('Request failed', undefined, config, undefined, response)
    }
    const status = url === '/api/pochis/7' ? options.status ?? 200 : 200
    const response = {
      data: url === '/api/auth/me' ? user : url === '/api/users' ? options.ownerData ?? users : url === '/api/pochis' ? [pochi] : options.detail ?? pochi,
      status,
      statusText: '',
      headers: new AxiosHeaders(),
      config,
    }
    if (status >= 400) throw new AxiosError('Request failed', undefined, config, undefined, response)
    return response
  }) satisfies AxiosAdapter
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  if (options.cachedUsers) queryClient.setQueryData(pochiKeys.ownerOptions(), options.cachedUsers)
  if (options.cachedDetail) queryClient.setQueryData(pochiKeys.detail(7), options.cachedDetail, { updatedAt: 1 })
  const router = createMemoryRouter(routes, { initialEntries: [options.path ?? '/app/pochis/7'] })
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>)
  return { requests, router }
}

describe('Detalle del Pochi', () => {
  it('shows all fields, local dates, resolved owner and ADMIN actions', async () => {
    const test = setup(admin)
    expect(await screen.findByText('P-07')).toBeTruthy()
    expect(screen.getByText('Sin placa')).toBeTruthy()
    expect(screen.getByText('UNTRAC')).toBeTruthy()
    expect(await screen.findByText('Olga propietaria')).toBeTruthy()
    expect(screen.getByText('Inactivo')).toBeTruthy()
    const format = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' })
    expect(screen.getByText(format.format(new Date(pochi.createdAt))).getAttribute('datetime')).toBe(pochi.createdAt)
    expect(screen.getByText(format.format(new Date(pochi.updatedAt))).getAttribute('datetime')).toBe(pochi.updatedAt)
    expect(screen.getByRole('link', { name: 'Editar' }).getAttribute('href')).toBe('/app/pochis/7/edit')
    expect(screen.getByRole('button', { name: 'Activar Pochi P-07' }).hasAttribute('disabled')).toBe(false)
    expect(screen.queryByRole('button', { name: /Desactivar Pochi/ })).toBeNull()
    expect(test.requests.filter((url) => url === '/api/users')).toHaveLength(1)
  })

  it('shows OWNER name only when owner id matches and hides ADMIN actions', async () => {
    const test = setup(owner, { cachedUsers: users })
    await screen.findByText('P-07')
    const card = screen.getByText('Información general').closest('[data-slot="card"]')!
    expect(within(card as HTMLElement).getByText('Olga')).toBeTruthy()
    expect(screen.queryByText('Olga propietaria')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Editar' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Activar Pochi/ })).toBeNull()
    expect(test.requests).not.toContain('/api/users')
  })

  it('falls back to the owner ID when ADMIN has no user data', async () => {
    setup(admin, { ownerData: [] })
    expect(await screen.findByText('Propietario #2')).toBeTruthy()
  })

  it('shows inactive owners and updates cached names when the user query refreshes', async () => {
    let release!: () => void
    const pendingUsers = new Promise<void>((resolve) => { release = resolve })
    setup(admin, {
      cachedUsers: [{ ...users[0], name: 'Nombre anterior' }],
      ownerData: [{ ...users[0], active: false, name: 'Olga inactiva' }],
      pendingUsers,
    })
    expect(await screen.findByText('Nombre anterior')).toBeTruthy()
    release()
    expect(await screen.findByText('Olga inactiva')).toBeTruthy()
    expect(screen.queryByText('Nombre anterior')).toBeNull()
  })

  it('hides cached names after an owner query is denied and restores them on retry', async () => {
    setup(admin, { cachedUsers: users, usersFailures: 1 })
    expect(await screen.findByText('No fue posible cargar los nombres de propietarios.')).toBeTruthy()
    expect(await screen.findByText('Propietario #2')).toBeTruthy()
    expect(screen.queryByText('Olga propietaria')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar propietarios' }))
    expect(await screen.findByText('Olga propietaria')).toBeTruthy()
  })

  it('does not use cached user names for an OWNER with a different owner ID', async () => {
    const test = setup(owner, { cachedUsers: users, detail: { ...pochi, ownerId: 3 } })
    expect(await screen.findByText('Propietario #3')).toBeTruthy()
    expect(screen.queryByText('Olga propietaria')).toBeNull()
    expect(test.requests).not.toContain('/api/users')
  })

  it('shows the deactivation action for an active Pochi and handles malformed dates', async () => {
    setup(admin, { detail: { ...pochi, active: true, createdAt: 'invalid' } })
    expect(await screen.findByRole('button', { name: 'Desactivar Pochi P-07' })).toBeTruthy()
    expect(screen.getByText('Fecha no disponible')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Activar Pochi/ })).toBeNull()
  })

  it.each(['0', '-1', '1e2', '1.5', '2147483648'])('does not request invalid ID %s', async (id) => {
    const test = setup(owner, { path: `/app/pochis/${id}` })
    expect(await screen.findByText('Pochi no encontrado.')).toBeTruthy()
    expect(test.requests).toEqual(['/api/auth/me'])
  })

  it('shows the same 404 for OWNER without revealing cached details', async () => {
    const test = setup(owner, { status: 404, cachedDetail: pochi })
    expect(await screen.findByText('Pochi no encontrado.')).toBeTruthy()
    expect(screen.queryByText('P-07')).toBeNull()
    expect(test.requests).not.toContain('/api/users')
  })

  it('hides cached details when the server denies access', async () => {
    setup(owner, { status: 403, cachedDetail: pochi })
    expect(await screen.findByText('No tienes permiso para consultar este Pochi.')).toBeTruthy()
    expect(screen.queryByText('P-07')).toBeNull()
  })

  it('shows a loading state then the detail', async () => {
    let release!: () => void
    const pending = new Promise<void>((resolve) => { release = resolve })
    setup(admin, { pending })
    expect(await screen.findByRole('status', { name: 'Cargando Pochi' })).toBeTruthy()
    release()
    expect(await screen.findByText('P-07')).toBeTruthy()
  })

  it('shows a recoverable network error and retries', async () => {
    const test = setup(owner, { failures: 1 })
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByText('No fue posible cargar el Pochi. Intenta nuevamente.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('P-07')).toBeTruthy()
    expect(test.requests.filter((url) => url === '/api/pochis/7')).toHaveLength(2)
  })

  it('navigates back to the listing and can open the detail again', async () => {
    const test = setup(owner)
    await screen.findByText('P-07')
    fireEvent.click(screen.getByRole('link', { name: 'Volver al listado' }))
    await waitFor(() => expect(test.router.state.location.pathname).toBe('/app/pochis'))
    const links = await screen.findAllByRole('link', { name: 'P-07', hidden: true })
    fireEvent.click(links[0])
    await waitFor(() => expect(test.router.state.location.pathname).toBe('/app/pochis/7'))
    expect(await screen.findByRole('heading', { name: 'Detalle del Pochi' })).toBeTruthy()
  })
})
