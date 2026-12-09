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
import { api } from '../src/services/api'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const originalAdapter = api.defaults.adapter
const admin: AuthenticatedUser = { id: 1, name: 'Ana', username: 'ana', role: 'ADMIN' }
const owner: AuthenticatedUser = { id: 2, name: 'Omar', username: 'omar', role: 'OWNER' }
const driver: DriverResponse = {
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
  editStatus?: DriverResponse['employmentStatus']
  latestStatus?: DriverResponse['employmentStatus']
  saveStatus?: number
} = {}) {
  const actor: AuthenticatedUser | null = user
  let detailReads = 0
  const requests: Array<{ url: string; method: string | undefined; data: unknown; csrf: unknown }> = []
  api.defaults.adapter = (async (config) => {
    const url = config.url ?? ''
    const method = config.method
    requests.push({ url, method, data: config.data, csrf: config.headers.get('X-CSRF-TOKEN') })
    if (url === '/api/auth/me') {
      const response = { data: actor, status: actor ? 200 : 401, statusText: '', headers: new AxiosHeaders(), config }
      if (!actor) throw new AxiosError('Unauthorized', undefined, config, undefined, response)
      return response
    }
    if (url === '/api/auth/csrf') {
      return { data: { headerName: 'X-CSRF-TOKEN', parameterName: '_csrf', token: 'test-token' }, status: 200, statusText: '', headers: new AxiosHeaders(), config }
    }
    if (url === '/api/drivers/8' && method === 'get') {
      detailReads++
      const status = detailReads > 1 ? options.latestStatus ?? options.editStatus ?? 'ACTIVE' : options.editStatus ?? 'ACTIVE'
      const data = { ...driver, employmentStatus: status }
      return { data, status: 200, statusText: '', headers: new AxiosHeaders(), config }
    }
    if ((url === '/api/drivers' && method === 'post') || (url === '/api/drivers/8' && method === 'put')) {
      const status = options.saveStatus ?? (method === 'post' ? 201 : 200)
      if (status >= 400) {
        const response = { data: {}, status, statusText: '', headers: new AxiosHeaders(), config }
        throw new AxiosError('Request failed', undefined, config, undefined, response)
      }
      const submitted = typeof config.data === 'string' ? JSON.parse(config.data) as Record<string, unknown> : {}
      const data = {
        ...driver,
        ...submitted,
        id: method === 'post' ? 9 : 8,
        fullName: [submitted.firstName, submitted.firstLastName, submitted.secondLastName].filter(Boolean).join(' '),
      }
      return { data, status, statusText: '', headers: new AxiosHeaders(), config }
    }
    if (url === '/api/drivers/8' || url === '/api/drivers/9') {
      return { data: driver, status: 200, statusText: '', headers: new AxiosHeaders(), config }
    }
    throw new Error(`Unexpected request: ${method} ${url}`)
  }) satisfies AxiosAdapter
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(routes, { initialEntries: [options.path ?? '/app/drivers/new'] })
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>)
  return { queryClient, router, requests }
}

async function selectBloodType(label: string) {
  fireEvent.click(screen.getByRole('combobox', { name: /Tipo de sangre/ }))
  const option = await screen.findByRole('option', { name: label })
  fireEvent.pointerDown(option, { pointerType: 'mouse' })
  fireEvent.click(option)
  await waitFor(() => expect(screen.getByRole('combobox', { name: /Tipo de sangre/ }).getAttribute('aria-expanded')).toBe('false'))
}

describe('Driver forms', () => {
  it('creates a normalized driver, ensures CSRF, then navigates to detail', async () => {
    const test = setup(admin)
    await screen.findByRole('button', { name: 'Guardar' })
    fireEvent.change(screen.getByLabelText(/^Nombre/), { target: { value: ' Ana ' } })
    fireEvent.change(screen.getByLabelText(/^Primer apellido/), { target: { value: ' López ' } })
    fireEvent.change(screen.getByLabelText(/^Segundo apellido/), { target: { value: '  ' } })
    fireEvent.change(screen.getByLabelText(/^CURP/), { target: { value: ' abcdefghijklmnopqr ' } })
    await selectBloodType('O+')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))

    await waitFor(() => expect(test.router.state.location.pathname).toBe('/app/drivers/9'))
    const request = test.requests.find((item) => item.url === '/api/drivers' && item.method === 'post')!
    expect(JSON.parse(String(request.data))).toEqual({
      firstName: 'Ana',
      firstLastName: 'López',
      secondLastName: null,
      curp: 'ABCDEFGHIJKLMNOPQR',
      bloodType: 'O_POSITIVE',
    })
    expect(request.csrf).toBe('test-token')
    expect(toast.success).toHaveBeenCalledWith('Conductor creado.')
  })

  it('validates required fields and preserves optional second surname without a request', async () => {
    const test = setup(admin)
    await screen.findByRole('button', { name: 'Guardar' })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('El nombre es obligatorio.')).toBeTruthy()
    expect(screen.getByText('El primer apellido es obligatorio.')).toBeTruthy()
    expect(screen.getByText('La CURP debe contener exactamente 18 caracteres alfanuméricos.')).toBeTruthy()
    expect(screen.getByText('Selecciona un tipo de sangre.')).toBeTruthy()
    expect(test.requests.some((request) => request.method === 'post')).toBe(false)
  })

  it('sends a complete PUT with current employment status and no CURP', async () => {
    const test = setup(admin, { path: '/app/drivers/8/edit' })
    expect(await screen.findByDisplayValue('Ana')).toBeTruthy()
    const curp = screen.getByLabelText(/^CURP/) as HTMLInputElement
    expect(curp.value).toBe(driver.curp)
    expect(curp.readOnly).toBe(true)
    expect((screen.getByLabelText('Estado laboral') as HTMLInputElement).readOnly).toBe(true)
    fireEvent.change(screen.getByLabelText(/^Nombre/), { target: { value: 'Ana María' } })
    await selectBloodType('A-')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))

    await waitFor(() => expect(test.router.state.location.pathname).toBe('/app/drivers/8'))
    const request = test.requests.find((item) => item.url === '/api/drivers/8' && item.method === 'put')!
    expect(JSON.parse(String(request.data))).toEqual({
      firstName: 'Ana María',
      firstLastName: 'López',
      secondLastName: null,
      bloodType: 'A_NEGATIVE',
      employmentStatus: 'ACTIVE',
    })
    expect(JSON.parse(String(request.data))).not.toHaveProperty('curp')
  })

  it('stops update when refreshed employment status differs from the original', async () => {
    const test = setup(admin, { path: '/app/drivers/8/edit', latestStatus: 'INACTIVE' })
    await screen.findByDisplayValue('Ana')
    fireEvent.change(screen.getByLabelText(/^Nombre/), { target: { value: 'Ana María' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByText(/El estado laboral cambió desde que abriste el formulario/)).toBeTruthy()
    expect(test.requests.filter((item) => item.url === '/api/drivers/8' && item.method === 'get')).toHaveLength(2)
    expect(test.requests.some((item) => item.method === 'put')).toBe(false)
    expect(screen.getByDisplayValue('Ana María')).toBeTruthy()
  })

  it('keeps form values on CURP conflict and confirms discard navigation', async () => {
    const test = setup(admin, { saveStatus: 409 })
    await screen.findByRole('button', { name: 'Guardar' })
    fireEvent.change(screen.getByLabelText(/^Nombre/), { target: { value: 'Ana María' } })
    fireEvent.change(screen.getByLabelText(/^Primer apellido/), { target: { value: 'López' } })
    fireEvent.change(screen.getByLabelText(/^CURP/), { target: { value: 'ABCDEFGHIJKLMNOPQR' } })
    await selectBloodType('O+')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText(/La CURP ya está registrada/)).toBeTruthy()
    expect(screen.getByDisplayValue('Ana María')).toBeTruthy()

    fireEvent.click(screen.getByRole('link', { name: 'Cancelar' }))
    const dialog = await screen.findByRole('dialog', { name: 'Descartar cambios' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Seguir editando' }))
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: 'Cancelar' }))
    const confirmDialog = await screen.findByRole('dialog', { name: 'Descartar cambios' })
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Descartar cambios' }))
    await waitFor(() => expect(test.router.state.location.pathname).toBe('/app/drivers'))
  })

  it.each(['/app/drivers/new', '/app/drivers/deleted', '/app/drivers/8/edit'])(
    'blocks OWNER from ADMIN route %s even when navigating directly by URL',
    async (path) => {
      const test = setup(owner, { path })
      expect(await screen.findByRole('heading', { name: 'Acceso denegado' })).toBeTruthy()
      expect(test.requests.map((request) => request.url)).toEqual(['/api/auth/me'])
    },
  )
})
