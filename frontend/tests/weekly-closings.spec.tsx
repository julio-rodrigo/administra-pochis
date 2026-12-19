// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { routes } from '../src/app/router/router'
import { clearCsrfToken } from '../src/features/auth/api/csrf'
import type { AuthenticatedUser } from '../src/features/auth/types/auth.types'
import { authKeys } from '../src/features/auth/utils/queryKeys'
import { closingKeys } from '../src/features/weekly-closings/hooks/useWeeklyClosings'
import type { WeeklyClosing } from '../src/features/weekly-closings/types/weeklyClosing.types'
import { unresolvedDaysFromError } from '../src/features/weekly-closings/utils/closingErrors'
import { isoWeek } from '../src/features/weekly-closings/utils/isoWeek'
import { api } from '../src/services/api'

const originalAdapter = api.defaults.adapter
const admin: AuthenticatedUser = { id: 1, name: 'Ana', username: 'ana', role: 'ADMIN' }
const owner: AuthenticatedUser = { id: 2, name: 'Omar', username: 'omar', role: 'OWNER' }
const base: WeeklyClosing = {
  id: 10, ownerId: 2, ownerName: 'Omar', weekYear: 2020, weekNumber: 53,
  weekStart: '2020-12-28', weekEnd: '2021-01-03', status: 'OPEN',
  closingComment: null, adminClosedById: null, adminClosedAt: null, ownerClosedById: null,
  ownerClosedAt: null, createdAt: '2021-01-04T00:00:00Z', pochiIds: [5, 9], reopens: [],
  unresolvedDays: [{ pochiId: 5, date: '2020-12-28', reason: 'MISSING_ACTIVITY' },
    { pochiId: 9, date: '2020-12-29', reason: 'MISSING_SETTLEMENT' }],
  resolvedDayCount: 12, totalDayCount: 14, complete: false,
}

afterEach(() => { cleanup(); api.defaults.adapter = originalAdapter; clearCsrfToken() })

interface Options {
  path?: string
  user?: AuthenticatedUser
  closing?: WeeklyClosing
  closings?: WeeklyClosing[]
  fail?: { status: number; data: unknown }
  detailStatus?: number
  empty?: boolean
  hold?: Promise<void>
  failListOnce?: boolean
  failPochis?: boolean
}

function setup(options: Options = {}) {
  let closing = { ...base, ...options.closing }
  let failList = options.failListOnce ?? false
  const requests: { url: string; method: string; params: Record<string, unknown> | undefined; body: unknown; csrf: unknown }[] = []
  api.defaults.adapter = (async (config) => {
    const url = config.url ?? ''
    const method = config.method ?? 'get'
    const body: unknown = config.data ? JSON.parse(String(config.data)) : undefined
    requests.push({ url, method, params: config.params, body, csrf: config.headers.get('X-CSRF-TOKEN') })
    let data: unknown
    let status = 200
    if (url === '/api/auth/me') data = options.user ?? admin
    else if (url === '/api/auth/csrf') data = { headerName: 'X-CSRF-TOKEN', token: 'token' }
    else if (url === '/api/users') data = [{ ...owner, active: true }]
    else if (url === '/api/pochis') {
      status = options.failPochis ? 500 : 200
      data = options.failPochis ? [] : [{ id: 5, economicNumber: 'P-5' }]
    }
    else if (method === 'post' && url.startsWith('/api/weekly-closings')) {
      if (options.hold) await options.hold
      if (options.fail) { status = options.fail.status; data = options.fail.data }
      else {
        if (url.endsWith('/admin-close')) closing = { ...closing, status: 'ADMIN_CLOSED' }
        if (url.endsWith('/reopen')) closing = { ...closing, status: 'OPEN' }
        if (url.endsWith('/owner-close')) closing = { ...closing, status: 'OWNER_CLOSED' }
        data = closing
      }
    } else if (url === '/api/weekly-closings/10' || url === '/api/weekly-closings/11') {
      status = options.detailStatus ?? 200
      data = status === 200 ? (options.closings?.find((item) => url.endsWith(`/${item.id}`)) ?? closing) : { detail: 'No encontrado' }
    } else if (url === '/api/weekly-closings') {
      status = failList ? 500 : 200
      failList = false
      data = options.empty ? [] : (options.closings ?? [closing])
    }
    else throw new Error(`Unexpected request: ${method} ${url}`)
    const response = { data, status, statusText: '', headers: new AxiosHeaders(), config }
    if (status >= 400) throw new AxiosError('Request failed', undefined, config, undefined, response)
    return response
  }) satisfies AxiosAdapter
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(routes, { initialEntries: [options.path ?? '/app/weekly-closings'] })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  return { requests, client, router }
}

async function select(label: string, option: string) {
  fireEvent.click(await screen.findByRole('combobox', { name: label }))
  const item = await screen.findByRole('option', { name: option })
  fireEvent.pointerDown(item, { pointerType: 'mouse' })
  fireEvent.click(item)
  await waitFor(() => expect(screen.getByRole('combobox', { name: label }).getAttribute('aria-expanded')).toBe('false'))
}

describe('Semanas ISO', () => {
  it('resuelve límites de año, semana 53 y fechas inválidas', () => {
    expect(isoWeek('2021-01-01')).toEqual({ weekYear: 2020, weekNumber: 53, weekStart: '2020-12-28', weekEnd: '2021-01-03' })
    expect(isoWeek('2024-12-30')).toEqual({ weekYear: 2025, weekNumber: 1, weekStart: '2024-12-30', weekEnd: '2025-01-05' })
    expect(isoWeek('2023-02-29')).toBeNull()
    expect(isoWeek('0000-01-01')).toBeNull()
  })
})

describe('Cierres semanales', () => {
  describe('navegación de renglones', () => {
    const sameWeek = [base, { ...base, id: 11, ownerId: 3, ownerName: 'Luisa' }]

    it.each([[10, 'Omar'], [11, 'Luisa']] as const)('abre el cierre %i del propietario %s por su ID', async (id, name) => {
      const { router, requests } = setup({ closings: sameWeek })
      const row = await screen.findByRole('row', { name: new RegExp(`Cierre #${id},.*${name}`) })
      fireEvent.click(within(row).getByText(name))
      await waitFor(() => expect(router.state.location.pathname).toBe(`/app/weekly-closings/${id}`))
      await waitFor(() => expect(requests.some((request) => request.url === `/api/weekly-closings/${id}` && request.method === 'get')).toBe(true))
      expect(requests.some((request) => request.method !== 'get')).toBe(false)
    })

    it.each(['Enter', ' '])('abre la fila con la tecla %s', async (key) => {
      const { router, requests } = setup({ closings: sameWeek })
      fireEvent.keyDown(await screen.findByRole('row', { name: /Cierre #11,/ }), { key })
      await waitFor(() => expect(router.state.location.pathname).toBe('/app/weekly-closings/11'))
      expect(requests.some((request) => request.method !== 'get')).toBe(false)
    })

    it.each(['row', 'group'] as const)('mantiene el enlace Ver detalles en %s sin navegar dos veces', async (role) => {
      const { router, requests } = setup({ closings: sameWeek })
      const container = await screen.findByRole(role, { name: /Cierre #11,/ })
      const link = within(container).getByRole('link', { name: 'Ver detalles' })
      expect(link.getAttribute('href')).toBe('/app/weekly-closings/11')
      fireEvent.keyDown(link, { key: 'Enter' })
      expect(router.state.location.pathname).toBe('/app/weekly-closings')
      fireEvent.click(link)
      await waitFor(() => expect(router.state.location.pathname).toBe('/app/weekly-closings/11'))
      await router.navigate(-1)
      expect(router.state.location.pathname).toBe('/app/weekly-closings')
      expect(requests.some((request) => request.method !== 'get')).toBe(false)
    })

    it.each(['clic', 'Enter', ' '] as const)('abre la tarjeta móvil mediante %s', async (action) => {
      const { router, requests } = setup({ closings: sameWeek })
      const card = await screen.findByRole('group', { name: /Cierre #11,/ })
      if (action === 'clic') fireEvent.click(within(card).getByText('Luisa'))
      else fireEvent.keyDown(card, { key: action })
      await waitFor(() => expect(router.state.location.pathname).toBe('/app/weekly-closings/11'))
      expect(requests.some((request) => request.method !== 'get')).toBe(false)
    })

    it.each(['row', 'group'] as const)('no navega ni ejecuta operaciones al usar controles internos de %s', async (role) => {
      const { router, requests } = setup()
      const container = await screen.findByRole(role, { name: /Cierre #10,/ })
      const button = document.createElement('button')
      container.appendChild(button)
      fireEvent.click(button)
      fireEvent.keyDown(button, { key: 'Enter' })
      fireEvent.keyDown(button, { key: ' ' })
      button.remove()
      expect(router.state.location.pathname).toBe('/app/weekly-closings')
      expect(requests.some((request) => request.method !== 'get')).toBe(false)
    })
  })

  it('offers resolution links on the corresponding day with exact Pochi, date and safe return context', async () => {
    const test = setup({ path: '/app/weekly-closings/10' })
    const daily = await screen.findByRole('link', { name: 'Registrar estado diario' })
    const assignment = screen.getByRole('link', { name: 'Crear asignación' })
    const settlement = screen.getByRole('link', { name: 'Registrar liquidación' })
    const expectations = [
      [daily, '/app/daily-statuses/new', 'statusDate', '2020-12-28', '5'],
      [assignment, '/app/assignments/new', 'assignmentDate', '2020-12-28', '5'],
      [settlement, '/app/settlements/new', 'workDate', '2020-12-29', '9'],
    ] as const
    for (const [link, pathname, dateField, date, pochiId] of expectations) {
      const url = new URL(link.getAttribute('href')!, 'https://test.local')
      expect(url.pathname).toBe(pathname)
      expect(url.searchParams.get('pochiId')).toBe(pochiId)
      expect(url.searchParams.get(dateField)).toBe(date)
      expect(url.searchParams.get('returnTo')).toBe('/app/weekly-closings/10')
      expect(url.searchParams.has('assignmentId')).toBe(false)
      expect(link.closest('li')?.textContent).toContain(date)
    }
    expect(test.requests.some((r) => r.method === 'post')).toBe(false)
  })

  it('does not expose pending-day resolution actions to OWNER', async () => {
    setup({ user: owner, path: '/app/weekly-closings/10' })
    await screen.findByText('12 / 14 días resueltos')
    for (const name of ['Registrar estado diario', 'Crear asignación', 'Registrar liquidación']) {
      expect(screen.queryByRole('link', { name })).toBeNull()
    }
  })

  it('aplica y limpia filtros, con tabla y tarjetas', async () => {
    const test = setup()
    await screen.findByRole('heading', { name: 'Cierres semanales' })
    await select('Propietario', 'Omar')
    await select('Estado', 'Abierto')
    fireEvent.change(screen.getByLabelText('Fecha de la semana'), { target: { value: '2021-01-01' } })
    expect(screen.getByText(/Semana ISO 53\/2020/)).toBeTruthy()
    expect(test.requests.filter((r) => r.url === '/api/weekly-closings')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar filtros' }))
    await waitFor(() => expect(test.requests.some((r) => r.params?.ownerId === 2 && r.params?.weekYear === 2020 && r.params?.weekNumber === 53 && r.params?.status === 'OPEN')).toBe(true))
    expect(screen.getByRole('main').querySelector('.xl\\:hidden')).toBeTruthy()
    expect(screen.getByRole('main').querySelector('table')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
    expect(screen.getByLabelText('Fecha de la semana')).toHaveProperty('value', '')
  })

  it('OWNER consulta sin solicitar usuarios ni mostrar acciones de ADMIN', async () => {
    const test = setup({ user: owner })
    await screen.findByText('Semana 53/2020')
    expect(screen.queryByRole('combobox', { name: 'Propietario' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Crear cierre' })).toBeNull()
    expect(test.requests.some((r) => r.url === '/api/users')).toBe(false)
  })

  it('crea con confirmación, CSRF, semana ISO e invalida caché', async () => {
    const test = setup()
    test.client.setQueryData(closingKeys.detail(99), base)
    const createButton = await screen.findByRole('button', { name: 'Crear cierre' })
    await waitFor(() => expect(createButton).toHaveProperty('disabled', false))
    fireEvent.click(createButton)
    await select('Propietario', 'Omar')
    fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('Fecha de la semana'), { target: { value: '2021-01-01' } })
    fireEvent.click(screen.getByRole('button', { name: 'Revisar creación' }))
    expect(test.requests.filter((r) => r.method === 'post')).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar creación' }))
    await waitFor(() => expect(test.router.state.location.pathname).toBe('/app/weekly-closings/10'))
    const request = test.requests.find((r) => r.method === 'post')
    expect(request?.body).toEqual({ ownerId: 2, weekYear: 2020, weekNumber: 53 })
    expect(request?.csrf).toBe('token')
    expect(test.client.getQueryState(closingKeys.detail(99))?.isInvalidated).toBe(true)
  })

  it('muestra progreso, pendientes agrupados, fallback e historial', async () => {
    setup({ path: '/app/weekly-closings/10', closing: { ...base, reopens: [{ id: 1, weeklyClosingId: 10, reopenedById: 1, reopenedByName: 'Ana', reopenedAt: '2021-01-05', reason: 'Corrección' }] } })
    expect(await screen.findByText('12 / 14 días resueltos')).toBeTruthy()
    expect(screen.getAllByText('P-5').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Pochi #9').length).toBeGreaterThan(0)
    expect(screen.getByText(/Sin asignación ni estado diario/)).toBeTruthy()
    expect(screen.getByText(/Asignación sin liquidación/)).toBeTruthy()
    expect(screen.getByText('Corrección')).toBeTruthy()
  })

  it('confirma cierre administrativo, impide doble envío y refresca', async () => {
    let release = () => {}
    const hold = new Promise<void>((resolve) => { release = resolve })
    const test = setup({ path: '/app/weekly-closings/10', hold })
    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar administrativamente' }))
    expect(screen.getByText(/bloquea los movimientos financieros/)).toBeTruthy()
    const button = screen.getByRole('button', { name: 'Confirmar' })
    fireEvent.click(button); fireEvent.click(button)
    await waitFor(() => expect(test.requests.filter((r) => r.method === 'post')).toHaveLength(1))
    release()
    await screen.findByRole('button', { name: 'Reabrir semana' })
    expect(test.requests.filter((r) => r.url === '/api/weekly-closings/10' && r.method === 'get').length).toBeGreaterThan(1)
  })

  it('exige motivo de reapertura y lo envía', async () => {
    const test = setup({ path: '/app/weekly-closings/10', closing: { ...base, status: 'ADMIN_CLOSED' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Reabrir semana' }))
    expect(screen.getByRole('button', { name: 'Confirmar' })).toHaveProperty('disabled', true)
    fireEvent.change(screen.getByLabelText('Motivo de reapertura'), { target: { value: '  Ajuste  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }))
    await screen.findByRole('button', { name: 'Cerrar administrativamente' })
    expect(test.requests.find((r) => r.url.endsWith('/reopen'))?.body).toEqual({ reason: 'Ajuste' })
  })

  it('OWNER confirma irreversibilidad y no puede reabrir', async () => {
    const test = setup({ user: owner, path: '/app/weekly-closings/10', closing: { ...base, status: 'ADMIN_CLOSED' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar definitivamente' }))
    expect(screen.getByText(/irreversible/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }))
    await waitFor(() => expect(test.requests.some((r) => r.url.endsWith('/owner-close'))).toBe(true))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Cerrar definitivamente' })).toBeNull())
    expect(screen.queryByRole('button', { name: 'Reabrir semana' })).toBeNull()
  })

  it('muestra pendientes del 409 y refresca detalle sin perder la respuesta', async () => {
    const days = [{ pochiId: 9, date: '2020-12-30', reason: 'MISSING_SETTLEMENT' }]
    const test = setup({ path: '/app/weekly-closings/10', fail: { status: 409, data: { detail: 'Semana incompleta', unresolvedDays: days } } })
    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar administrativamente' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }))
    expect(await screen.findByText('Semana incompleta')).toBeTruthy()
    expect(within(screen.getByRole('dialog')).getByText(/2020-12-30/)).toBeTruthy()
    expect(test.requests.filter((r) => r.url === '/api/weekly-closings/10' && r.method === 'get').length).toBeGreaterThan(1)
  })

  it.each([[400, 'Revisa los datos enviados.'], [403, 'No fue posible completar la operación por permisos o seguridad de la sesión.'], [404, 'No se encontró el recurso solicitado.']])('muestra error %i sin perder la confirmación', async (status, message) => {
    setup({ path: '/app/weekly-closings/10', fail: { status, data: {} } })
    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar administrativamente' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }))
    expect(await screen.findByText(message)).toBeTruthy()
  })

  it('muestra 404 y lista vacía', async () => {
    setup({ path: '/app/weekly-closings/10', detailStatus: 404 })
    expect(await screen.findByText('Cierre semanal no encontrado.')).toBeTruthy()
    cleanup()
    setup({ empty: true })
    expect(await screen.findByText('No hay cierres que mostrar.')).toBeTruthy()
  })

  it('permite reintentar un error de listado y conserva IDs si fallan los Pochis', async () => {
    setup({ failListOnce: true })
    expect(await screen.findByRole('alert')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Semana 53/2020')).toBeTruthy()
    cleanup()
    setup({ path: '/app/weekly-closings/10', failPochis: true })
    expect(await screen.findByText(/No se pudieron cargar las etiquetas actuales/)).toBeTruthy()
    expect(screen.getAllByText('Pochi #5').length).toBeGreaterThan(0)
  })

  it('no autoriza a otro OWNER ni promete cierre si la semana está completa', async () => {
    setup({ path: '/app/weekly-closings/10', user: { ...owner, id: 3 }, closing: { ...base, status: 'ADMIN_CLOSED', complete: true, unresolvedDays: [] } })
    expect(await screen.findByText('No hay días pendientes.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Cerrar definitivamente' })).toBeNull()
    expect(screen.getByText(/depende de las validaciones del servidor/)).toBeTruthy()
  })

  it('no invalida caché de una sesión reemplazada durante una mutación', async () => {
    let release = () => {}
    const hold = new Promise<void>((resolve) => { release = resolve })
    const test = setup({ path: '/app/weekly-closings/10', hold })
    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar administrativamente' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }))
    await waitFor(() => expect(test.requests.filter((r) => r.method === 'post')).toHaveLength(1))
    test.client.clear()
    test.client.setQueryData(authKeys.currentUser(), owner)
    test.client.setQueryData(closingKeys.detail(99), base)
    release()
    await waitFor(() => expect(test.client.isMutating()).toBe(0))
    expect(test.client.getQueryState(closingKeys.detail(99))?.isInvalidated).toBe(false)
  })

  it('rechaza cargas de pendientes 409 malformadas', () => {
    const error = new AxiosError('conflict', undefined, undefined, undefined, { data: { unresolvedDays: [{ pochiId: '5' }] }, status: 409, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } })
    expect(unresolvedDaysFromError(error)).toBeNull()
  })
})
