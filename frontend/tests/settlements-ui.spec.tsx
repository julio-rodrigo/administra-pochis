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
import type { AssignmentResponse } from '../src/features/assignments/types/assignment.types'
import type { SettlementResponse } from '../src/features/settlements/types/settlement.types'
import { api } from '../src/services/api'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

const originalAdapter = api.defaults.adapter
const admin: AuthenticatedUser = { id: 1, name: 'Ana', username: 'ana', role: 'ADMIN' }
const owner: AuthenticatedUser = { id: 2, name: 'Omar', username: 'omar', role: 'OWNER' }
const assignments: AssignmentResponse[] = [
  {
    id: 8, assignmentDate: '2026-12-10', shift: 'MORNING', pochiId: 5, pochiIdentifier: 'P-5',
    driverId: 7, driverName: 'Ana López', notes: null, createdAt: '', updatedAt: '',
    createdById: 1, createdByName: 'Ana', updatedById: null, updatedByName: null,
  },
  {
    id: 9, assignmentDate: '2026-12-10', shift: 'AFTERNOON', pochiId: 5, pochiIdentifier: 'P-5',
    driverId: 7, driverName: 'Ana López', notes: null, createdAt: '', updatedAt: '',
    createdById: 1, createdByName: 'Ana', updatedById: null, updatedByName: null,
  },
]

function makeSettlement(assignmentIds = [8]): SettlementResponse {
  return {
    id: 30, driverId: 7, driverName: 'Ana López', pochiId: 5, pochiIdentifier: 'P-5',
    workDate: '2026-12-10', expectedAmount: 400, acceptedAmount: 400,
    adjustmentReason: null, notes: 'Registro de prueba',
    pochiAssignments: assignmentIds.map((id) => assignments.find((item) => item.id === id) ?? { ...assignments[0], id }),
    createdById: 1, createdByName: 'Ana', modifiedById: null, modifiedByName: null,
    createdAt: '2026-12-10T12:00:00', updatedAt: '2026-12-10T12:00:00',
  }
}

function page<T>(content: T[], number = 0, totalPages = 1) {
  return {
    content, number, size: 20, totalElements: content.length, totalPages,
    numberOfElements: content.length, first: number === 0, last: number + 1 >= totalPages, empty: content.length === 0,
  }
}

afterEach(() => {
  cleanup()
  api.defaults.adapter = originalAdapter
  clearCsrfToken()
  vi.clearAllMocks()
})

function setup(user: AuthenticatedUser, options: {
  path?: string
  emptyAssignments?: boolean
  settledAssignments?: number[]
  conflict?: boolean
  noRule?: boolean
} = {}) {
  const requests: Array<{ url: string; method: string | undefined; params: Record<string, unknown> | undefined; data: unknown; csrf: unknown }> = []
  api.defaults.adapter = (async (config) => {
    const url = config.url ?? ''
    const method = config.method
    requests.push({ url, method, params: config.params, data: config.data, csrf: config.headers.get('X-CSRF-TOKEN') })
    if (url === '/api/auth/me') return { data: user, status: 200, statusText: '', headers: new AxiosHeaders(), config }
    if (url === '/api/auth/csrf') return { data: { headerName: 'X-CSRF-TOKEN', parameterName: '_csrf', token: 'test-token' }, status: 200, statusText: '', headers: new AxiosHeaders(), config }
    if (url === '/api/pochis') return {
      data: [{ id: 5, economicNumber: 'P-5', active: true, ownerId: 1, unionName: 'UNTRAC', licensePlate: null, createdAt: '', updatedAt: '' }],
      status: 200, statusText: '', headers: new AxiosHeaders(), config,
    }
    if (url === '/api/drivers') return {
      data: [{ id: 7, fullName: 'Ana López', employmentStatus: 'ACTIVE', firstName: 'Ana', firstLastName: 'López', secondLastName: null, curp: 'ABCDEFGHIJKLMNOPQR', bloodType: 'O_POSITIVE', createdAt: '', updatedAt: '' }],
      status: 200, statusText: '', headers: new AxiosHeaders(), config,
    }
    if (url === '/api/pochi-assignments' && method === 'get') {
      const content = options.emptyAssignments ? [] : assignments
      return { data: page(content), status: 200, statusText: '', headers: new AxiosHeaders(), config }
    }
    if (url === '/api/settlements' && method === 'get') {
      const matchingDate = config.params?.workDate === '2026-12-10'
      const content = matchingDate
        ? options.settledAssignments?.length
          ? [makeSettlement(options.settledAssignments)]
          : []
        : [makeSettlement()]
      return { data: page(content), status: 200, statusText: '', headers: new AxiosHeaders(), config }
    }
    if (url === '/api/settlement-rules/resolve' && method === 'get') {
      if (options.noRule) {
        const response = { data: { detail: 'No applicable Settlement Rule found.' }, status: 404, statusText: '', headers: new AxiosHeaders(), config }
        throw new AxiosError('Not found', undefined, config, undefined, response)
      }
      return {
        data: { id: 2, pochiId: 5, pochiEconomicNumber: 'P-5', shiftCount: Number(config.params?.shiftCount), amount: config.params?.shiftCount === 1 ? 250 : 400, validFrom: '2026-01-01', validTo: null, createdAt: '', updatedAt: '' },
        status: 200, statusText: '', headers: new AxiosHeaders(), config,
      }
    }
    if (url === '/api/settlements' && method === 'post') {
      if (options.conflict) {
        const response = { data: { detail: 'Una asignación ya fue liquidada.' }, status: 409, statusText: '', headers: new AxiosHeaders(), config }
        throw new AxiosError('Conflict', undefined, config, undefined, response)
      }
      const input = JSON.parse(String(config.data)) as { pochiAssignmentIds: number[]; acceptedAmount: number; adjustmentReason: string | null; notes: string | null }
      const created = {
        ...makeSettlement(input.pochiAssignmentIds),
        id: 31,
        expectedAmount: 400,
        acceptedAmount: input.acceptedAmount,
        adjustmentReason: input.adjustmentReason,
        notes: input.notes,
      }
      return { data: created, status: 201, statusText: '', headers: new AxiosHeaders(), config }
    }
    if (url === '/api/settlements/30' && method === 'get') return { data: makeSettlement(), status: 200, statusText: '', headers: new AxiosHeaders(), config }
    if (url === '/api/settlements/30' && method === 'put') return { data: makeSettlement(), status: 200, statusText: '', headers: new AxiosHeaders(), config }
    if (url === '/api/settlements/30' && method === 'delete') return { data: '', status: 204, statusText: '', headers: new AxiosHeaders(), config }
    throw new Error(`Unexpected request: ${method} ${url}`)
  }) satisfies AxiosAdapter
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(routes, { initialEntries: [options.path ?? '/app/settlements'] })
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>)
  return { router, requests, queryClient }
}

async function select(label: RegExp | string, option: string) {
  fireEvent.click(screen.getByRole('combobox', { name: label }))
  const item = await screen.findByRole('option', { name: option })
  fireEvent.pointerDown(item, { pointerType: 'mouse' })
  fireEvent.click(item)
  await waitFor(() => expect(screen.getByRole('combobox', { name: label }).getAttribute('aria-expanded')).toBe('false'))
}

describe('Settlements Management', () => {
  it('lists settlements responsively with expected, accepted and informational difference', async () => {
    setup(admin)
    await screen.findByText('Liquidación #30')
    const main = screen.getByRole('main')
    expect(main.querySelector('.xl\\:hidden')).toBeTruthy()
    expect(main.querySelector('table')).toBeTruthy()
    expect(screen.getAllByText('$400.00').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByRole('link', { name: 'Nueva liquidación' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Acciones para liquidación 30' })).toHaveLength(2)
  })

  it('applies exact date and entity filters using the paginated Settlement endpoint', async () => {
    const test = setup(admin)
    await screen.findByText('Liquidación #30')
    fireEvent.change(screen.getByLabelText('Fecha exacta'), { target: { value: '2026-12-10' } })
    await select('Pochi', 'P-5')
    await select('Conductor', 'Ana López')
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar filtros' }))
    await waitFor(() => expect(test.requests.some((request) => request.url === '/api/settlements'
      && request.params?.workDate === '2026-12-10' && request.params?.pochiId === 5 && request.params?.driverId === 7
      && request.params?.page === 0 && request.params?.size === 20)).toBe(true))
  })

  it('lets ADMIN preview the backend amount, requires explicit adjustment and posts only the supported create fields', async () => {
    const test = setup(admin, { path: '/app/settlements/new' })
    fireEvent.change(await screen.findByLabelText('Fecha de trabajo *'), { target: { value: '2026-12-10' } })
    await select('Pochi *', 'P-5')
    await select('Conductor *', 'Ana López')
    const morning = await screen.findByRole('checkbox', { name: 'Seleccionar turno Mañana' })
    const afternoon = screen.getByRole('checkbox', { name: 'Seleccionar turno Tarde' })
    fireEvent.click(morning)
    fireEvent.click(afternoon)

    await screen.findByText('$400.00', { selector: 'p' })
    await waitFor(() => expect(test.requests.some((request) => request.url === '/api/settlement-rules/resolve'
      && request.params?.pochiId === 5 && request.params?.shiftCount === 2 && request.params?.date === '2026-12-10')).toBe(true))
    const acceptedAmount = screen.getByLabelText('Importe aceptado *') as HTMLInputElement
    expect(acceptedAmount.value).toBe('400.00')
    expect(acceptedAmount.readOnly).toBe(true)

    fireEvent.click(screen.getByLabelText('Modificar importe aceptado'))
    fireEvent.change(acceptedAmount, { target: { value: '350.00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Revisar liquidación' }))
    expect(await screen.findByText('Indica el motivo cuando el importe aceptado difiere del esperado.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Justificación del ajuste'), { target: { value: 'Ajuste autorizado' } })
    fireEvent.click(screen.getByRole('button', { name: 'Revisar liquidación' }))
    const dialog = await screen.findByRole('dialog', { name: 'Confirmar liquidación' })
    expect(within(dialog).getByText(/Esperado:/)).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar y crear' }))

    await waitFor(() => expect(test.router.state.location.pathname).toBe('/app/settlements/31'))
    expect(await screen.findByText('Detalle de liquidación')).toBeTruthy()
    const post = test.requests.find((request) => request.method === 'post' && request.url === '/api/settlements')
    expect(post?.csrf).toBe('test-token')
    expect(JSON.parse(String(post?.data))).toEqual({
      pochiAssignmentIds: [8, 9], acceptedAmount: 350, adjustmentReason: 'Ajuste autorizado', notes: null,
    })
    expect(JSON.parse(String(post?.data))).not.toHaveProperty('expectedAmount')
    expect(toast.success).toHaveBeenCalledWith('Liquidación creada.')
  })

  it('distinguishes no assignments and all-settled states with relevant actions', async () => {
    setup(admin, { path: '/app/settlements/new', emptyAssignments: true })
    fireEvent.change(await screen.findByLabelText('Fecha de trabajo *'), { target: { value: '2026-12-10' } })
    await select('Pochi *', 'P-5')
    await select('Conductor *', 'Ana López')
    expect(await screen.findByText('No existen asignaciones para estos criterios.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Crear asignación' })).toBeTruthy()

    cleanup()
    clearCsrfToken()
    setup(admin, { path: '/app/settlements/new', settledAssignments: [8, 9] })
    fireEvent.change(await screen.findByLabelText('Fecha de trabajo *'), { target: { value: '2026-12-10' } })
    await select('Pochi *', 'P-5')
    await select('Conductor *', 'Ana López')
    expect(await screen.findByText('Todas las asignaciones compatibles de esta combinación ya están liquidadas.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ver liquidaciones' })).toBeTruthy()
  })

  it('keeps OWNER read-only and protects write routes without requesting preview rules', async () => {
    const test = setup(owner)
    await screen.findByText('Liquidación #30')
    expect(screen.queryByRole('link', { name: 'Nueva liquidación' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Acciones para liquidación/ })).toBeNull()
    fireEvent.click(screen.getAllByRole('link', { name: 'Liquidación #30' })[0])
    expect(await screen.findByText('Información del registro')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Eliminar' })).toBeNull()
    expect(test.requests.some((request) => request.url === '/api/settlement-rules/resolve')).toBe(false)

    cleanup()
    const denied = setup(owner, { path: '/app/settlements/new' })
    expect(await screen.findByText('Acceso denegado')).toBeTruthy()
    expect(denied.requests.some((request) => request.url === '/api/settlement-rules/resolve')).toBe(false)
  })
})
