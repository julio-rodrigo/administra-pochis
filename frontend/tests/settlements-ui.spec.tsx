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
  assignmentsFor?: (params: Record<string, unknown>) => AssignmentResponse[] | Promise<AssignmentResponse[]>
  failAvailability?: 'assignments' | 'settlements'
  extraPochis?: boolean
  inactiveDriver?: boolean
  assignmentPages?: number
} = {}) {
  const requests: Array<{ url: string; method: string | undefined; params: Record<string, unknown> | undefined; data: unknown; csrf: unknown }> = []
  let failAvailability = options.failAvailability
  api.defaults.adapter = (async (config) => {
    const url = config.url ?? ''
    const method = config.method
    requests.push({ url, method, params: config.params, data: config.data, csrf: config.headers.get('X-CSRF-TOKEN') })
    if (url === '/api/auth/me') return { data: user, status: 200, statusText: '', headers: new AxiosHeaders(), config }
    if (url === '/api/auth/csrf') return { data: { headerName: 'X-CSRF-TOKEN', parameterName: '_csrf', token: 'test-token' }, status: 200, statusText: '', headers: new AxiosHeaders(), config }
    if (url === '/api/weekly-closings/10') return {
      data: {
        id: 10, ownerId: 2, status: 'OPEN', weekNumber: 50, weekYear: 2026,
        weekStart: '2026-12-07', weekEnd: '2026-12-13', pochiIds: [5], reopens: [],
        unresolvedDays: [{ pochiId: 5, date: '2026-12-10', reason: 'MISSING_SETTLEMENT' }],
        resolvedDayCount: 6, totalDayCount: 7, complete: false,
      },
      status: 200, statusText: '', headers: new AxiosHeaders(), config,
    }
    if (url === '/api/pochis') return {
      data: [
        { id: 5, economicNumber: 'P-5', active: true, ownerId: 1, unionName: 'UNTRAC', licensePlate: null, createdAt: '', updatedAt: '' },
        ...(options.extraPochis ? [6, 7].map((id) => ({ id, economicNumber: `P-${id}`, active: true, ownerId: 1, unionName: 'UNTRAC', licensePlate: null, createdAt: '', updatedAt: '' })) : []),
      ],
      status: 200, statusText: '', headers: new AxiosHeaders(), config,
    }
    if (url === '/api/drivers') return {
      data: [{ id: options.inactiveDriver ? 99 : 7, fullName: options.inactiveDriver ? 'Conductor histórico' : 'Ana López', employmentStatus: options.inactiveDriver ? 'INACTIVE' : 'ACTIVE', firstName: 'Ana', firstLastName: 'López', secondLastName: null, curp: 'ABCDEFGHIJKLMNOPQR', bloodType: 'O_POSITIVE', createdAt: '', updatedAt: '' }],
      status: 200, statusText: '', headers: new AxiosHeaders(), config,
    }
    if (url === '/api/pochi-assignments' && method === 'get') {
      if (failAvailability === 'assignments') {
        const response = { data: {}, status: 500, statusText: '', headers: new AxiosHeaders(), config }
        throw new AxiosError('Assignment error', undefined, config, undefined, response)
      }
      const content = options.emptyAssignments ? [] : await (options.assignmentsFor?.(config.params ?? {}) ?? assignments)
      return { data: page(content, Number(config.params?.page ?? 0), options.assignmentPages ?? 1), status: 200, statusText: '', headers: new AxiosHeaders(), config }
    }
    if (url === '/api/settlements' && method === 'get') {
      if (config.params?.workDate && failAvailability === 'settlements') {
        const response = { data: {}, status: 500, statusText: '', headers: new AxiosHeaders(), config }
        throw new AxiosError('Settlement error', undefined, config, undefined, response)
      }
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
    if (url === '/api/settlements/31' && method === 'get') return { data: { ...makeSettlement([8, 9]), id: 31 }, status: 200, statusText: '', headers: new AxiosHeaders(), config }
    if (url === '/api/settlements/30' && method === 'put') return { data: makeSettlement(), status: 200, statusText: '', headers: new AxiosHeaders(), config }
    if (url === '/api/settlements/30' && method === 'delete') return { data: '', status: 204, statusText: '', headers: new AxiosHeaders(), config }
    throw new Error(`Unexpected request: ${method} ${url}`)
  }) satisfies AxiosAdapter
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(routes, { initialEntries: [options.path ?? '/app/settlements'] })
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>)
  return { router, requests, queryClient, recover: () => { failAvailability = undefined } }
}

async function select(label: RegExp | string, option: string) {
  fireEvent.click(screen.getByRole('combobox', { name: label }))
  const item = await screen.findByRole('option', { name: option })
  fireEvent.pointerDown(item, { pointerType: 'mouse' })
  fireEvent.click(item)
  await waitFor(() => expect(screen.getByRole('combobox', { name: label }).getAttribute('aria-expanded')).toBe('false'))
}

describe('Settlements Management', () => {
  it('requires explicit contextual selection and returns to server closing progress without assuming every shift was settled', async () => {
    const test = setup(admin, { path: '/app/settlements/new?pochiId=5&workDate=2026-12-10&returnTo=%2Fapp%2Fweekly-closings%2F10' })
    expect(await screen.findByLabelText('Fecha de trabajo *')).toHaveProperty('value', '2026-12-10')
    expect(screen.getByRole('combobox', { name: 'Pochi *' }).textContent).toContain('P-5')
    const morning = await screen.findByRole('checkbox', { name: 'Seleccionar turno Mañana' })
    const afternoon = screen.getByRole('checkbox', { name: 'Seleccionar turno Tarde' })
    expect(morning).toHaveProperty('checked', false)
    expect(afternoon).toHaveProperty('checked', false)
    expect(screen.getByRole('button', { name: 'Revisar liquidación' })).toHaveProperty('disabled', true)
    expect(screen.getByRole('link', { name: 'Volver al cierre' }).getAttribute('href')).toBe('/app/weekly-closings/10')
    expect(test.requests.some((request) => request.url === '/api/settlement-rules/resolve' || request.method !== 'get')).toBe(false)
    expect(test.requests.some((request) => request.url === '/api/pochi-assignments' && request.params?.assignmentDate === '2026-12-10' && request.params?.pochiId === 5)).toBe(true)
    fireEvent.click(morning)
    await waitFor(() => expect(screen.getByLabelText('Importe aceptado *')).toHaveProperty('value', '250.00'))
    fireEvent.click(screen.getByRole('button', { name: 'Revisar liquidación' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar y crear' }))
    expect(await screen.findByText('6 / 7 días resueltos')).toBeTruthy()
    expect(test.router.state.location.pathname).toBe('/app/weekly-closings/10')
    expect(JSON.parse(String(test.requests.find((request) => request.method === 'post')?.data)).pochiAssignmentIds).toEqual([8])
    expect(screen.getByRole('link', { name: 'Registrar liquidación' })).toBeTruthy()
    expect(test.requests.some((request) => request.url === '/api/weekly-closings/10')).toBe(true)
  })

  it('rejects external return URLs and malformed context without creating data', async () => {
    const test = setup(admin, { path: '/app/settlements/new?pochiId=bad&workDate=2026-02-30&returnTo=https://evil.test' })
    expect(await screen.findByText(/El contexto de navegación contiene valores inválidos/)).toBeTruthy()
    expect(await screen.findByLabelText('Fecha de trabajo *')).toHaveProperty('value', '')
    expect(screen.queryByRole('link', { name: 'Volver al cierre' })).toBeNull()
    expect(test.requests.some((request) => request.url === '/api/pochi-assignments' || request.method !== 'get')).toBe(false)
  })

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
    expect(test.requests.some((request) => request.url === '/api/pochi-assignments')).toBe(false)
    await select('Pochi *', 'P-5')
    const morning = await screen.findByRole('checkbox', { name: 'Seleccionar turno Mañana' })
    expect(screen.getByRole('combobox', { name: 'Conductor *' }).textContent).toContain('Ana López')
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
    expect((await screen.findByRole('link', { name: 'Crear cobro administrativo' })).getAttribute('href'))
      .toBe('/app/charges/new?pochiId=5&chargeDate=2026-12-10')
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
    expect(await screen.findByText('No existen asignaciones para estos criterios.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Crear asignación' })).toBeTruthy()

    cleanup()
    clearCsrfToken()
    setup(admin, { path: '/app/settlements/new', settledAssignments: [8, 9] })
    fireEvent.change(await screen.findByLabelText('Fecha de trabajo *'), { target: { value: '2026-12-10' } })
    await select('Pochi *', 'P-5')
    expect(await screen.findByText('Todas las asignaciones compatibles de esta combinación ya están liquidadas.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ver liquidaciones' })).toBeTruthy()
  })

  it('preserves contextual form values and valid selections after a 409 without reporting success', async () => {
    const test = setup(admin, { conflict: true, path: '/app/settlements/new?pochiId=5&workDate=2026-12-10&returnTo=%2Fapp%2Fweekly-closings%2F10' })
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Seleccionar turno Mañana' }))
    await waitFor(() => expect(screen.getByLabelText('Importe aceptado *')).toHaveProperty('value', '250.00'))
    fireEvent.click(screen.getByLabelText('Modificar importe aceptado'))
    fireEvent.change(screen.getByLabelText('Importe aceptado *'), { target: { value: '240.00' } })
    fireEvent.change(screen.getByLabelText('Justificación del ajuste'), { target: { value: 'Conservar ajuste' } })
    fireEvent.change(screen.getByLabelText('Notas'), { target: { value: 'Conservar notas' } })
    fireEvent.click(screen.getByRole('button', { name: 'Revisar liquidación' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar y crear' }))
    expect(await screen.findByText('Una asignación ya fue liquidada.')).toBeTruthy()
    expect(screen.getByLabelText('Fecha de trabajo *')).toHaveProperty('value', '2026-12-10')
    expect(screen.getByLabelText('Importe aceptado *')).toHaveProperty('value', '240.00')
    expect(screen.getByLabelText('Justificación del ajuste')).toHaveProperty('value', 'Conservar ajuste')
    expect(screen.getByLabelText('Notas')).toHaveProperty('value', 'Conservar notas')
    expect(screen.getByRole('checkbox', { name: 'Seleccionar turno Mañana' })).toHaveProperty('checked', true)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(test.router.state.location.pathname).toBe('/app/settlements/new')
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('offers distinct drivers with available shifts only and selects the chosen driver’s shifts', async () => {
    const data = [
      ...assignments,
      { ...assignments[0], id: 10, driverId: 8, driverName: 'Bruno' },
      { ...assignments[0], id: 11, driverId: 9, driverName: 'Carmen' },
      { ...assignments[0], id: 12, driverId: 10, driverName: 'Sin turno compatible', shift: 'OTHER' },
    ]
    setup(admin, { path: '/app/settlements/new', assignmentsFor: () => data, settledAssignments: [11] })
    fireEvent.change(await screen.findByLabelText('Fecha de trabajo *'), { target: { value: '2026-12-10' } })
    await select('Pochi *', 'P-5')
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Conductor *' }).hasAttribute('disabled')).toBe(false))
    expect(screen.queryByRole('checkbox', { name: /Seleccionar turno/ })).toBeNull()
    fireEvent.click(screen.getByRole('combobox', { name: 'Conductor *' }))
    expect(await screen.findByRole('option', { name: 'Ana López' })).toBeTruthy()
    expect(screen.getAllByRole('option', { name: 'Ana López' })).toHaveLength(1)
    expect(screen.getByRole('option', { name: 'Bruno' })).toBeTruthy()
    expect(screen.queryByRole('option', { name: 'Carmen' })).toBeNull()
    expect(screen.queryByRole('option', { name: 'Sin turno compatible' })).toBeNull()
    const bruno = screen.getByRole('option', { name: 'Bruno' })
    fireEvent.pointerDown(bruno, { pointerType: 'mouse' })
    fireEvent.click(bruno)
    expect(await screen.findByText(/Asignación #10/)).toBeTruthy()
    expect(screen.queryByText(/Asignación #8/)).toBeNull()
    expect(screen.queryByRole('checkbox', { name: 'Seleccionar turno Tarde' })).toBeNull()
  })

  it('uses the historical driver on the assignment without requesting the driver catalog', async () => {
    const test = setup(admin, { path: '/app/settlements/new', inactiveDriver: true, assignmentsFor: () => [
      { ...assignments[0], driverId: 99, driverName: 'Conductor histórico' },
    ] })
    fireEvent.change(await screen.findByLabelText('Fecha de trabajo *'), { target: { value: '2026-12-10' } })
    await select('Pochi *', 'P-5')
    await screen.findByRole('checkbox', { name: 'Seleccionar turno Mañana' })
    expect(screen.getByRole('combobox', { name: 'Conductor *' }).textContent).toContain('Conductor histórico')
    expect(test.requests.some((request) => request.url === '/api/drivers')).toBe(false)
  })

  it('waits for all assignment pages before choosing a single driver', async () => {
    let release!: (value: AssignmentResponse[]) => void
    const secondPage = new Promise<AssignmentResponse[]>((resolve) => { release = resolve })
    const test = setup(admin, { path: '/app/settlements/new', assignmentPages: 2,
      assignmentsFor: (params) => params.page === 0 ? [assignments[0]] : secondPage })
    fireEvent.change(await screen.findByLabelText('Fecha de trabajo *'), { target: { value: '2026-12-10' } })
    await select('Pochi *', 'P-5')
    await waitFor(() => expect(test.requests.some((request) => request.url === '/api/pochi-assignments' && request.params?.page === 1)).toBe(true))
    expect(screen.getByRole('combobox', { name: 'Conductor *' }).hasAttribute('disabled')).toBe(true)
    await act(async () => { release([{ ...assignments[1], driverId: 8, driverName: 'Bruno' }]); await secondPage })
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Conductor *' }).hasAttribute('disabled')).toBe(false))
    expect(screen.queryByRole('checkbox', { name: /Seleccionar turno/ })).toBeNull()
    fireEvent.click(screen.getByRole('combobox', { name: 'Conductor *' }))
    expect(await screen.findByRole('option', { name: 'Ana López' })).toBeTruthy()
    expect(screen.getByRole('option', { name: 'Bruno' })).toBeTruthy()
  })

  it('clears selected shifts when refreshed availability changes drivers', async () => {
    let current = assignments
    const test = setup(admin, { path: '/app/settlements/new', assignmentsFor: () => current })
    fireEvent.change(await screen.findByLabelText('Fecha de trabajo *'), { target: { value: '2026-12-10' } })
    await select('Pochi *', 'P-5')
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Seleccionar turno Mañana' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Seleccionar turno Tarde' }))
    expect(await screen.findByLabelText('Importe aceptado *')).toBeTruthy()
    current = [{ ...assignments[0], id: 18, driverId: 18, driverName: 'Conductor final' }]
    await act(async () => { await test.queryClient.invalidateQueries({ queryKey: ['settlements', 'availability'] }) })
    await screen.findByText(/Asignación #18/)
    expect(screen.getByRole('combobox', { name: 'Conductor *' }).textContent).toContain('Conductor final')
    const morning = screen.getByRole('checkbox', { name: 'Seleccionar turno Mañana' }) as HTMLInputElement
    expect(morning.checked).toBe(false)
    expect(morning.disabled).toBe(false)
    expect(screen.queryByLabelText('Importe aceptado *')).toBeNull()
  })

  it.each(['assignments', 'settlements'] as const)('shows a %s query error and retries without showing an empty state', async (failure) => {
    const test = setup(admin, { path: '/app/settlements/new', failAvailability: failure })
    fireEvent.change(await screen.findByLabelText('Fecha de trabajo *'), { target: { value: '2026-12-10' } })
    await select('Pochi *', 'P-5')
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.queryByText('No existen asignaciones para estos criterios.')).toBeNull()
    expect(screen.getByRole('combobox', { name: 'Conductor *' }).hasAttribute('disabled')).toBe(true)
    test.recover()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('checkbox', { name: 'Seleccionar turno Mañana' })).toBeTruthy()
  })

  it.each(['fecha', 'Pochi'] as const)('clears the selection and ignores late responses when changing %s quickly', async (criterion) => {
    let release!: (value: AssignmentResponse[]) => void
    const delayed = new Promise<AssignmentResponse[]>((resolve) => { release = resolve })
    const later = { ...assignments[0], id: 18, driverId: 18, driverName: 'Conductor final' }
    const stale = { ...assignments[0], id: 19, driverId: 19, driverName: 'Conductor anterior' }
    const test = setup(admin, { path: '/app/settlements/new', extraPochis: true, assignmentsFor: (params) => {
      const middle = criterion === 'fecha' ? params.assignmentDate === '2026-12-11' : params.pochiId === 6
      const final = criterion === 'fecha' ? params.assignmentDate === '2026-12-12' : params.pochiId === 7
      return middle ? delayed : final ? [later] : assignments
    } })
    const date = await screen.findByLabelText('Fecha de trabajo *')
    fireEvent.change(date, { target: { value: '2026-12-10' } })
    await select('Pochi *', 'P-5')
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Seleccionar turno Mañana' }))
    expect(await screen.findByLabelText('Importe aceptado *')).toBeTruthy()

    if (criterion === 'fecha') fireEvent.change(date, { target: { value: '2026-12-11' } })
    else await select('Pochi *', 'P-6')
    await waitFor(() => expect(test.requests.some((request) => request.url === '/api/pochi-assignments'
      && (criterion === 'fecha' ? request.params?.assignmentDate === '2026-12-11' : request.params?.pochiId === 6))).toBe(true))
    expect(screen.queryByLabelText('Importe aceptado *')).toBeNull()
    if (criterion === 'fecha') fireEvent.change(date, { target: { value: '2026-12-12' } })
    else await select('Pochi *', 'P-7')
    expect(await screen.findByText(/Asignación #18/)).toBeTruthy()
    expect(screen.getByRole('combobox', { name: 'Conductor *' }).textContent).toContain('Conductor final')
    expect((screen.getByRole('checkbox', { name: 'Seleccionar turno Mañana' }) as HTMLInputElement).checked).toBe(false)
    await act(async () => { release([stale]); await delayed })
    expect(screen.getByRole('combobox', { name: 'Conductor *' }).textContent).toContain('Conductor final')
    expect(screen.queryByText(/Asignación #19/)).toBeNull()
    expect(screen.queryByLabelText('Importe aceptado *')).toBeNull()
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
