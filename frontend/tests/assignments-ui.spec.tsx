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
import { api } from '../src/services/api'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const originalAdapter = api.defaults.adapter
const admin: AuthenticatedUser = { id: 1, name: 'Ana', username: 'ana', role: 'ADMIN' }
const owner: AuthenticatedUser = { id: 2, name: 'Omar', username: 'omar', role: 'OWNER' }
const assignment = {
  id: 8, assignmentDate: '2026-12-10', shift: 'MORNING', pochiId: 5, pochiIdentifier: 'P-5',
  driverId: 7, driverName: 'Ana López', notes: 'Nota', createdAt: '2026-12-10T12:00:00',
  updatedAt: '2026-12-10T12:00:00', createdById: 1, createdByName: 'Ana', updatedById: null, updatedByName: null,
}

afterEach(() => {
  cleanup()
  api.defaults.adapter = originalAdapter
  clearCsrfToken()
  vi.clearAllMocks()
})

function setup(user: AuthenticatedUser, options: { path?: string; inactive?: boolean; conflict?: boolean; single?: boolean; detailStatus?: number; saveStatus?: number; listFailures?: number; empty?: boolean; records?: (typeof assignment)[] } = {}) {
  const requests: Array<{ url: string; method: string | undefined; params: Record<string, unknown> | undefined; data: unknown; csrf: unknown }> = []
  let listFailures = options.listFailures ?? 0
  api.defaults.adapter = (async (config) => {
    const url = config.url ?? ''
    const method = config.method
    requests.push({ url, method, params: config.params, data: config.data, csrf: config.headers.get('X-CSRF-TOKEN') })
    let data: unknown
    let status = 200
    if (url === '/api/auth/me') data = user
    else if (url === '/api/auth/csrf') data = { headerName: 'X-CSRF-TOKEN', parameterName: '_csrf', token: 'test-token' }
    else if (url === '/api/pochis') data = [{ id: 5, economicNumber: 'P-5', active: !options.inactive }, { id: 6, economicNumber: 'P-6', active: true }]
    else if (url === '/api/drivers') data = [{ id: 7, fullName: 'Ana López', employmentStatus: options.inactive ? 'INACTIVE' : 'ACTIVE' }, { id: 9, fullName: 'Luis Pérez', employmentStatus: 'ACTIVE' }]
    else if (url === '/api/weekly-closings/10') data = {
      id: 10, ownerId: 2, status: 'OPEN', weekNumber: 50, weekYear: 2026,
      weekStart: '2026-12-07', weekEnd: '2026-12-13', pochiIds: [5], reopens: [],
      unresolvedDays: [{ pochiId: 5, date: '2026-12-10', reason: 'MISSING_SETTLEMENT' }],
      resolvedDayCount: 6, totalDayCount: 7, complete: false,
    }
    else if (url === '/api/pochi-assignments' && method === 'get') {
      if (listFailures > 0) {
        listFailures--
        const response = { data: {}, status: 500, statusText: '', headers: new AxiosHeaders(), config }
        throw new AxiosError('Request failed', undefined, config, undefined, response)
      }
      const number = Number(config.params?.page ?? 0)
      data = options.empty
        ? { content: [], number, size: 20, totalElements: 0, totalPages: 0 }
        : { content: options.records ?? [{ ...assignment, id: number ? 9 : 8 }], number, size: 20, totalElements: 21, totalPages: 2 }
    } else if (url === '/api/pochi-assignments/8' && method === 'get') {
      if (options.detailStatus) {
        const response = { data: {}, status: options.detailStatus, statusText: '', headers: new AxiosHeaders(), config }
        throw new AxiosError('Request failed', undefined, config, undefined, response)
      }
      data = assignment
    }
    else if (url === '/api/pochi-assignments' && method === 'post') {
      if (options.saveStatus) {
        const data = options.saveStatus === 400 ? { detail: 'Request validation failed', errors: { notes: 'Notas inválidas.' } } : {}
        const response = { data, status: options.saveStatus, statusText: '', headers: new AxiosHeaders(), config }
        throw new AxiosError('Request failed', undefined, config, undefined, response)
      }
      if (options.conflict) {
        const response = { data: { detail: 'Periodo cerrado.' }, status: 409, statusText: '', headers: new AxiosHeaders(), config }
        throw new AxiosError('Conflict', undefined, config, undefined, response)
      }
      data = options.single ? [assignment] : [assignment, { ...assignment, id: 9, shift: 'AFTERNOON' }]
      status = 201
    } else if (url === '/api/pochi-assignments/8' && method === 'put') data = assignment
    else if (url === '/api/pochi-assignments/8' && method === 'delete') { data = ''; status = 204 }
    else throw new Error(`Unexpected request: ${method} ${url}`)
    return { data, status, statusText: '', headers: new AxiosHeaders(), config }
  }) satisfies AxiosAdapter
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(routes, { initialEntries: [options.path ?? '/app/assignments'] })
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

describe('Pochi assignments', () => {
  it('preloads closing context without auto-saving and returns to server-reported pending settlements after saving', async () => {
    const test = setup(admin, { path: '/app/assignments/new?pochiId=5&assignmentDate=2026-12-10&returnTo=%2Fapp%2Fweekly-closings%2F10' })
    expect(await screen.findByLabelText('Fecha de asignación *')).toHaveProperty('value', '2026-12-10')
    expect(screen.getByRole('combobox', { name: 'Pochi *' }).textContent).toContain('P-5')
    expect(screen.getByRole('combobox', { name: 'Conductor *' }).textContent).toContain('Selecciona un conductor')
    expect(screen.getByRole('combobox', { name: 'Turno *' }).textContent).toContain('Selecciona un turno')
    expect(screen.getByRole('link', { name: 'Volver al cierre' }).getAttribute('href')).toBe('/app/weekly-closings/10')
    expect(screen.getByRole('link', { name: 'Cancelar' }).getAttribute('href')).toBe('/app/weekly-closings/10')
    expect(test.requests.some((request) => request.method !== 'get')).toBe(false)
    await select('Conductor *', 'Ana López')
    await select('Turno *', 'Mañana')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('6 / 7 días resueltos')).toBeTruthy()
    expect(test.router.state.location.pathname).toBe('/app/weekly-closings/10')
    expect(screen.getByRole('link', { name: 'Registrar liquidación' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Registrar estado diario' })).toBeNull()
    expect(test.requests.some((request) => request.url === '/api/weekly-closings/10')).toBe(true)
  })

  it('renders independent morning and afternoon badges in the mobile cards and desktop table', async () => {
    setup(admin, { records: [assignment, { ...assignment, id: 9, shift: 'AFTERNOON' }] })
    await screen.findAllByText('Ana López')
    const main = screen.getByRole('main')
    const cards = main.querySelector('.xl\\:hidden')!
    const table = main.querySelector('table')!

    for (const section of [cards, table]) {
      const morning = within(section).getByText('Mañana')
      const afternoon = within(section).getByText('Tarde')
      expect(morning.getAttribute('data-slot')).toBe('badge')
      expect(morning.classList.contains('bg-amber-100')).toBe(true)
      expect(morning.classList.contains('text-amber-950')).toBe(true)
      expect(afternoon.getAttribute('data-slot')).toBe('badge')
      expect(afternoon.classList.contains('bg-blue-100')).toBe(true)
      expect(afternoon.classList.contains('text-blue-950')).toBe(true)
      expect(within(section).getAllByRole('button', { name: /Acciones para asignación/ })).toHaveLength(2)
    }
    expect(within(table).getAllByRole('row')).toHaveLength(3)
    expect(within(table).getAllByRole('link', { name: '2026-12-10' }).map((link) => link.getAttribute('href')))
      .toEqual(['/app/assignments/8', '/app/assignments/9'])
  })

  it('does not present an invalid FULL_DAY response as a historical shift', async () => {
    setup(admin, { records: [{ ...assignment, shift: 'FULL_DAY' }] })
    expect(await screen.findAllByText('Turno no válido')).toHaveLength(2)
    expect(screen.queryByText('Día completo')).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Acciones para asignación 8' })).toHaveLength(2)
  })

  it('uses server pagination, rejects an invalid range and resets the page when filters change', async () => {
    const test = setup(admin)
    await screen.findAllByText('Ana López')
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    await waitFor(() => expect(test.requests.some((r) => r.url === '/api/pochi-assignments' && r.params?.page === 1)).toBe(true))
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-11' } })
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-12-10' } })
    const count = test.requests.filter((r) => r.url === '/api/pochi-assignments').length
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar filtros' }))
    expect(await screen.findByText('La fecha final no puede ser anterior a la fecha inicial.')).toBeTruthy()
    expect(test.requests.filter((r) => r.url === '/api/pochi-assignments')).toHaveLength(count)
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-12-12' } })
    await select('Pochi', 'P-5')
    await select('Conductor', 'Ana López')
    await select('Turno', 'Tarde')
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar filtros' }))
    await waitFor(() => expect(test.requests.some((r) => r.params?.startDate === '2026-12-11' && r.params?.endDate === '2026-12-12' && r.params?.pochiId === 5 && r.params?.driverId === 7 && r.params?.page === 0 && r.params?.shift === 'AFTERNOON')).toBe(true))
    expect(test.requests.every((r) => r.url !== '/api/assignments')).toBe(true)
  })

  it('restricts OWNER to reading and denies write routes', async () => {
    setup(owner)
    await screen.findAllByText('Ana López')
    expect(screen.queryByRole('link', { name: 'Nueva asignación' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Acciones para asignación/ })).toBeNull()
    cleanup()
    setup(owner, { path: '/app/assignments/new' })
    expect(await screen.findByText('Acceso denegado')).toBeTruthy()
    cleanup()
    setup(owner, { path: '/app/assignments/8' })
    expect(await screen.findByText('Información del registro')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Eliminar' })).toBeNull()
    cleanup()
    setup(owner, { path: '/app/assignments/8/edit' })
    expect(await screen.findByText('Acceso denegado')).toBeTruthy()
  })

  it('distinguishes empty and filtered-empty results and retries list errors', async () => {
    setup(admin, { empty: true })
    expect(await screen.findByText('No hay asignaciones registradas.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-01' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar filtros' }))
    expect(await screen.findByText('No hay asignaciones que coincidan con los filtros.')).toBeTruthy()
    cleanup()
    setup(admin, { listFailures: 1 })
    expect(await screen.findByText('No fue posible cargar las asignaciones. Intenta nuevamente.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findAllByText('Ana López')).toHaveLength(2)
  })

  it('creates a full day with CSRF and handles the array response', async () => {
    const test = setup(admin, { path: '/app/assignments/new' })
    await screen.findByRole('button', { name: 'Guardar' })
    fireEvent.change(screen.getByLabelText(/Fecha de asignación/), { target: { value: '2026-12-10' } })
    await select(/Pochi/, 'P-5')
    await select(/Conductor/, 'Ana López')
    await select(/Turno/, 'Día completo')
    fireEvent.change(screen.getByLabelText('Notas'), { target: { value: 'Nota nueva' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(test.router.state.location.pathname).toBe('/app/assignments'))
    const request = test.requests.find((r) => r.method === 'post' && r.url === '/api/pochi-assignments')!
    expect(JSON.parse(String(request.data))).toMatchObject({ assignmentDate: '2026-12-10', pochiId: 5, driverId: 7, shift: 'FULL_DAY', notes: 'Nota nueva' })
    expect(request.csrf).toBe('test-token')
    expect(toast.success).toHaveBeenCalledWith('Se crearon 2 asignaciones.')
  })

  it('handles a single created shift returned in an array', async () => {
    const test = setup(admin, { path: '/app/assignments/new', single: true })
    await screen.findByRole('button', { name: 'Guardar' })
    fireEvent.change(screen.getByLabelText(/Fecha de asignación/), { target: { value: '2026-12-10' } })
    await select(/Pochi/, 'P-5')
    await select(/Conductor/, 'Ana López')
    await select(/Turno/, 'Tarde')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(test.router.state.location.pathname).toBe('/app/assignments'))
    expect(toast.success).toHaveBeenCalledWith('Se creó 1 asignación.')
    expect(JSON.parse(String(test.requests.find((r) => r.method === 'post')?.data)).shift).toBe('AFTERNOON')
  })

  it('distinguishes an inaccessible assignment from a permissions error', async () => {
    setup(owner, { path: '/app/assignments/8', detailStatus: 404 })
    expect(await screen.findByText('Asignación no encontrada.')).toBeTruthy()
    cleanup()
    setup(owner, { path: '/app/assignments/8', detailStatus: 403 })
    expect(await screen.findByText('No tienes permiso para consultar esta asignación.')).toBeTruthy()
  })

  it('preserves historical inactive selections during edit and excludes full day', async () => {
    const test = setup(admin, { path: '/app/assignments/8/edit', inactive: true })
    expect(await screen.findByText('P-5 (no disponible)')).toBeTruthy()
    expect(screen.getByText('Ana López (no disponible)')).toBeTruthy()
    fireEvent.click(screen.getByRole('combobox', { name: /Turno/ }))
    expect(screen.queryByRole('option', { name: 'Día completo' })).toBeNull()
    fireEvent.keyDown(screen.getByRole('combobox', { name: /Turno/ }), { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(test.router.state.location.pathname).toBe('/app/assignments/8'))
    const request = test.requests.find((r) => r.method === 'put')!
    expect(JSON.parse(String(request.data))).toMatchObject({ pochiId: 5, driverId: 7, shift: 'MORNING' })
  })

  it('requires confirmation and deletes physically with CSRF', async () => {
    const test = setup(admin, { path: '/app/assignments/8' })
    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar' }))
    const dialog = await screen.findByRole('dialog', { name: 'Eliminar asignación' })
    expect(within(dialog).getByText(/irreversible/)).toBeTruthy()
    expect(test.requests.some((r) => r.method === 'delete')).toBe(false)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar eliminación' }))
    await waitFor(() => expect(test.router.state.location.pathname).toBe('/app/assignments'))
    expect(test.requests.find((r) => r.method === 'delete')).toMatchObject({ url: '/api/pochi-assignments/8', csrf: 'test-token' })
  })

  it('keeps entered data and displays the server conflict detail', async () => {
    setup(admin, { path: '/app/assignments/new', conflict: true })
    await screen.findByRole('button', { name: 'Guardar' })
    fireEvent.change(screen.getByLabelText(/Fecha de asignación/), { target: { value: '2026-12-10' } })
    await select(/Pochi/, 'P-5')
    await select(/Conductor/, 'Ana López')
    await select(/Turno/, 'Mañana')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Periodo cerrado.')).toBeTruthy()
    expect((screen.getByLabelText(/Fecha de asignación/) as HTMLInputElement).value).toBe('2026-12-10')
  })

  it('maps server validation errors to fields without losing input', async () => {
    setup(admin, { path: '/app/assignments/new', saveStatus: 400 })
    await screen.findByRole('button', { name: 'Guardar' })
    fireEvent.change(screen.getByLabelText(/Fecha de asignación/), { target: { value: '2026-12-10' } })
    await select(/Pochi/, 'P-5')
    await select(/Conductor/, 'Ana López')
    await select(/Turno/, 'Mañana')
    fireEvent.change(screen.getByLabelText('Notas'), { target: { value: 'Nota conservada' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Notas inválidas.')).toBeTruthy()
    expect((screen.getByLabelText('Notas') as HTMLTextAreaElement).value).toBe('Nota conservada')
  })

  it('reports forbidden mutations without losing the form', async () => {
    setup(admin, { path: '/app/assignments/new', saveStatus: 403 })
    await screen.findByRole('button', { name: 'Guardar' })
    fireEvent.change(screen.getByLabelText(/Fecha de asignación/), { target: { value: '2026-12-10' } })
    await select(/Pochi/, 'P-5')
    await select(/Conductor/, 'Ana López')
    await select(/Turno/, 'Mañana')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('No fue posible completar la operación por permisos o seguridad de la sesión.')).toBeTruthy()
    expect((screen.getByLabelText(/Fecha de asignación/) as HTMLInputElement).value).toBe('2026-12-10')
  })

  it('uses the existing session-expiration flow without a duplicate error toast', async () => {
    const test = setup(admin, { path: '/app/assignments/new', saveStatus: 401 })
    await screen.findByRole('button', { name: 'Guardar' })
    fireEvent.change(screen.getByLabelText(/Fecha de asignación/), { target: { value: '2026-12-10' } })
    await select(/Pochi/, 'P-5')
    await select(/Conductor/, 'Ana López')
    await select(/Turno/, 'Mañana')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(test.router.state.location.pathname).toBe('/login'))
    expect(toast.error).not.toHaveBeenCalled()
  })
})
