// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { routes } from '../src/app/router/router'
import type { AuthenticatedUser } from '../src/features/auth/types/auth.types'
import type { DriverResponse } from '../src/features/drivers/types/driver.types'
import { api } from '../src/services/api'

const originalAdapter = api.defaults.adapter
const admin: AuthenticatedUser = { id: 1, name: 'Ana Admin', username: 'ana', role: 'ADMIN' }
const owner: AuthenticatedUser = { id: 2, name: 'Omar', username: 'omar', role: 'OWNER' }
const drivers: DriverResponse[] = [
  {
    id: 1, firstName: 'Ana', firstLastName: 'López', secondLastName: null, fullName: 'Ana López',
    curp: 'ABCDEFGHIJKLMNOPQR', bloodType: 'O_POSITIVE', employmentStatus: 'ACTIVE', createdAt: '', updatedAt: '',
  },
  {
    id: 2, firstName: 'Luis', firstLastName: 'Pérez', secondLastName: 'Díaz', fullName: 'Luis Pérez Díaz',
    curp: '123456789012345678', bloodType: 'A_NEGATIVE', employmentStatus: 'INACTIVE', createdAt: '', updatedAt: '',
  },
]

afterEach(() => {
  cleanup()
  api.defaults.adapter = originalAdapter
})

function setup(user: AuthenticatedUser, options: {
  records?: DriverResponse[]
  pending?: Promise<void>
  failures?: number
} = {}) {
  const requests: string[] = []
  let failures = options.failures ?? 0
  const actor = user
  api.defaults.adapter = (async (config) => {
    const url = config.url ?? ''
    requests.push(url)
    if (url === '/api/drivers' && options.pending) await options.pending
    let data: unknown
    if (url === '/api/auth/me') data = actor
    else if (url === '/api/auth/csrf') data = { headerName: 'X-CSRF-TOKEN', parameterName: '_csrf', token: 'test-token' }
    else if (url === '/api/drivers') data = options.records ?? drivers
    else throw new Error(`Unexpected request: ${url}`)
    const response = { data, status: 200, statusText: '', headers: new AxiosHeaders(), config }
    if (url === '/api/drivers' && failures > 0) {
      failures--
      throw new AxiosError('Network error', undefined, config)
    }
    return response
  }) satisfies AxiosAdapter
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(routes, { initialEntries: ['/app/drivers'] })
  const view = render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>)
  return { ...view, queryClient, router, requests }
}

describe('Driver list', () => {
  it('searches by name or CURP and filters locally without extra requests', async () => {
    const test = setup(admin)
    await screen.findAllByText('Ana López')
    expect(screen.getByRole('link', { name: 'Nuevo conductor' }).getAttribute('href')).toBe('/app/drivers/new')
    const table = test.container.querySelector('table')!
    expect(within(table).getByText('O+')).toBeTruthy()
    expect(within(table).getByText('A-')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: '  123456789012345678 ' } })
    expect(screen.getAllByText('Luis Pérez Díaz')).toHaveLength(2)
    expect(screen.queryByText('Ana López')).toBeNull()
    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: ' luis pérez ' } })
    expect(screen.getAllByText('Luis Pérez Díaz')).toHaveLength(2)
    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'no existe' } })
    expect(screen.getByText('No hay conductores que coincidan con los filtros.')).toBeTruthy()
    expect(test.requests.filter((url) => url === '/api/drivers')).toHaveLength(1)
  })

  it('applies active and inactive filters and renders ADMIN action menus', async () => {
    const test = setup(admin)
    await screen.findAllByText('Ana López')
    fireEvent.click(screen.getByRole('combobox', { name: 'Estado' }))
    const inactive = await screen.findByRole('option', { name: 'Inactivos' })
    fireEvent.pointerDown(inactive, { pointerType: 'mouse' })
    fireEvent.click(inactive)
    await waitFor(() => expect(screen.queryByText('Ana López')).toBeNull())
    expect(screen.getAllByText('Luis Pérez Díaz')).toHaveLength(2)

    const actions = screen.getAllByRole('button', { name: 'Acciones para Luis Pérez Díaz' })
    expect(actions).toHaveLength(2)
    fireEvent.click(actions[0])
    expect(await screen.findByRole('menuitem', { name: 'Editar' })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Ver' })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Activar' })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Eliminar' })).toBeTruthy()
    expect(test.requests.filter((url) => url === '/api/drivers')).toHaveLength(1)
  })

  it('shows OWNER only the records returned by backend and no administrative controls', async () => {
    const visible = [drivers[0]]
    const test = setup(owner, { records: visible })
    await screen.findAllByText('Ana López')
    expect(screen.queryByRole('link', { name: 'Nuevo conductor' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Ver eliminados' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Acciones para/ })).toBeNull()
    expect(screen.getAllByRole('link', { name: 'Ver detalles' })).toHaveLength(2)
    expect(screen.queryByText('Luis Pérez Díaz')).toBeNull()
    expect(screen.getAllByRole('link', { name: 'Ana López' })).toHaveLength(2)
    expect(test.requests.filter((url) => url === '/api/drivers')).toHaveLength(1)
  })

  it('distinguishes loading, empty and filtered-empty states', async () => {
    let release!: () => void
    const pending = new Promise<void>((resolve) => { release = resolve })
    const test = setup(owner, { records: [], pending })
    expect(await screen.findByRole('status', { name: 'Cargando conductores' })).toBeTruthy()
    await act(async () => {
      release()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(await screen.findByText('No hay conductores registrados.')).toBeTruthy()
    expect(test.requests.filter((url) => url === '/api/drivers')).toHaveLength(1)
  })

  it('reports and retries list failures', async () => {
    const test = setup(owner, { failures: 1 })
    expect(await screen.findByText('No fue posible cargar los conductores. Intenta nuevamente.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findAllByText('Ana López')).toHaveLength(2)
    expect(test.requests.filter((url) => url === '/api/drivers')).toHaveLength(2)
  })
})
