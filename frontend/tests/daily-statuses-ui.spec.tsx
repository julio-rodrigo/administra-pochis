// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { routes } from '../src/app/router/router'
import { clearCsrfToken } from '../src/features/auth/api/csrf'
import type { DailyStatusResponse } from '../src/features/daily-statuses/types/dailyStatus.types'
import { closingKeys } from '../src/features/weekly-closings/hooks/useWeeklyClosings'
import { api } from '../src/services/api'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))
const originalAdapter = api.defaults.adapter
const item: DailyStatusResponse = {
  id: 8, pochiId: 5, pochiIdentifier: 'P-5', statusDate: '2026-12-10', status: 'DAY_OFF',
  comment: null, createdBy: 1, createdAt: '2026-12-10T12:00:00', updatedBy: null, updatedAt: null,
}

afterEach(() => { cleanup(); api.defaults.adapter = originalAdapter; clearCsrfToken(); vi.clearAllMocks() })

function setup(options: { path?: string; role?: 'ADMIN' | 'OWNER'; saveStatus?: number; detailStatus?: number; empty?: boolean } = {}) {
  let stored: DailyStatusResponse | null = { ...item }
  const requests: { url: string; method: string; params: Record<string, unknown>; body: Record<string, unknown>; csrf: unknown }[] = []
  api.defaults.adapter = (async (config) => {
    const url = config.url ?? ''
    const method = config.method ?? 'get'
    const body: Record<string, unknown> = config.data ? JSON.parse(String(config.data)) : {}
    requests.push({ url, method, params: config.params ?? {}, body, csrf: config.headers.get('X-CSRF-TOKEN') })
    let data: unknown
    let status = 200
    if (url === '/api/auth/me') data = { id: 1, name: 'Ana', username: 'ana', role: options.role ?? 'ADMIN' }
    else if (url === '/api/auth/csrf') data = { headerName: 'X-CSRF-TOKEN', token: 'daily-token' }
    else if (url === '/api/pochis') data = [{ id: 5, economicNumber: 'P-5', active: false }]
    else if (url === '/api/pochi-daily-statuses' && method === 'get') {
      data = { content: options.empty || !stored ? [] : [stored], number: config.params?.page ?? 0, size: 20, totalPages: 2, totalElements: 21 }
    } else if (url === '/api/pochi-daily-statuses/8' && method === 'get') {
      status = options.detailStatus ?? (stored ? 200 : 404)
      data = status === 200 ? stored : { detail: 'Estado no visible.' }
    } else if (url.startsWith('/api/pochi-daily-statuses') && ['post', 'put'].includes(method)) {
      status = options.saveStatus ?? (method === 'post' ? 201 : 200)
      if (status >= 400) data = status === 400
        ? { detail: 'Request validation failed', errors: { comment: 'Comentario inválido.' } }
        : { detail: 'La fecha está protegida por un cierre.' }
      else {
        stored = { ...item, ...body }
        data = stored
      }
    } else if (url === '/api/pochi-daily-statuses/8' && method === 'delete') { stored = null; status = 204; data = '' }
    else throw new Error(`Unexpected request: ${method} ${url}`)
    const response = { data, status, statusText: '', headers: new AxiosHeaders(), config }
    if (status >= 400) throw new AxiosError('Request failed', undefined, config, undefined, response)
    return response
  }) satisfies AxiosAdapter
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(routes, { initialEntries: [options.path ?? '/app/daily-statuses'] })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  return { requests, client, router }
}

async function select(label: string, option: string) {
  fireEvent.click(screen.getByRole('combobox', { name: label }))
  const entry = await screen.findByRole('option', { name: option })
  fireEvent.pointerDown(entry, { pointerType: 'mouse' })
  fireEvent.click(entry)
  await waitFor(() => expect(screen.getByRole('combobox', { name: label }).getAttribute('aria-expanded')).toBe('false'))
}

describe('Daily Status Management', () => {
  it('creates for an inactive Pochi with CSRF, edits without changing Pochi and confirms deletion', async () => {
    const test = setup({ path: '/app/daily-statuses/new?pochiId=5&statusDate=2026-12-10&returnTo=%2Fapp%2Fdaily-statuses%3Fpage%3D1' })
    test.client.setQueryData(closingKeys.detail(99), { complete: false })
    await screen.findByRole('combobox', { name: 'Estado *' })
    expect(screen.getByLabelText('Fecha *')).toHaveProperty('value', '2026-12-10')
    expect(screen.getByRole('combobox', { name: 'Pochi *' }).textContent).toContain('P-5 (inactivo)')
    expect(test.requests.some((r) => r.method !== 'get')).toBe(false)
    await select('Estado *', 'Día libre')
    expect(screen.getByText(/El día libre afecta todo el Pochi/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await screen.findByText('Información del registro')
    const created = test.requests.find((r) => r.method === 'post')
    expect(created?.body).toEqual({ pochiId: 5, statusDate: '2026-12-10', status: 'DAY_OFF', comment: null })
    expect(created?.csrf).toBe('daily-token')
    expect(test.client.getQueryState(closingKeys.detail(99))?.isInvalidated).toBe(true)
    fireEvent.click(screen.getByRole('link', { name: 'Editar' }))
    await screen.findByText('El Pochi no se puede cambiar al editar.')
    expect(screen.queryByRole('combobox', { name: 'Pochi *' })).toBeNull()
    await select('Estado *', 'No trabajado')
    fireEvent.change(screen.getByLabelText('Comentario *'), { target: { value: ' Taller ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await screen.findByText('Información del registro')
    expect(test.requests.find((r) => r.method === 'put')?.body)
      .toEqual({ statusDate: '2026-12-10', status: 'NOT_WORKED', comment: 'Taller' })
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }))
    expect(within(screen.getByRole('dialog')).getByText(/No trabajado del Pochi P-5, fecha 2026-12-10/)).toBeTruthy()
    expect(test.requests.some((r) => r.method === 'delete')).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar eliminación' }))
    await waitFor(() => expect(test.router.state.location.pathname + test.router.state.location.search).toBe('/app/daily-statuses?page=1'))
    expect(test.requests.filter((r) => r.method === 'delete')).toHaveLength(1)
  })

  it('persists filters and pagination in URL and preserves them through detail/edit/return', async () => {
    const test = setup()
    await screen.findAllByText('Día libre')
    expect(screen.getByRole('main').querySelector('.xl\\:hidden')).toBeTruthy()
    expect(screen.getByRole('main').querySelector('table')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-01' } })
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-12-31' } })
    await select('Estado', 'Día libre')
    await select('Pochi', 'P-5 (inactivo)')
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar filtros' }))
    await waitFor(() => expect(test.requests.some((r) => r.params.status === 'DAY_OFF' && r.params.pochiId === 5 && r.params.dateFrom === '2026-12-01' && r.params.dateTo === '2026-12-31' && r.params.size === 20)).toBe(true))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Siguiente' })).toHaveProperty('disabled', false))
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    await waitFor(() => expect(test.router.state.location.search).toContain('page=1'))
    const listUrl = test.router.state.location.pathname + test.router.state.location.search
    fireEvent.click(await screen.findByRole('link', { name: 'Pochi P-5' }))
    await screen.findByText('Información del registro')
    fireEvent.click(screen.getByRole('link', { name: 'Editar' }))
    await screen.findByText('El Pochi no se puede cambiar al editar.')
    fireEvent.click(screen.getByRole('link', { name: 'Cancelar' }))
    await screen.findByText('Información del registro')
    fireEvent.click(screen.getByRole('link', { name: 'Volver al listado' }))
    await waitFor(() => expect(test.router.state.location.pathname + test.router.state.location.search).toBe(listUrl))
  })

  it('rejects invalid filters before calling the API and distinguishes empty results', async () => {
    const test = setup({ empty: true })
    await screen.findByText('No hay estados diarios registrados.')
    fireEvent.change(screen.getByLabelText('Fecha exacta'), { target: { value: '2026-12-10' } })
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-01' } })
    const calls = test.requests.length
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar filtros' }))
    expect(await screen.findByText('La fecha exacta no se puede combinar con un rango.')).toBeTruthy()
    expect(test.requests).toHaveLength(calls)
    fireEvent.change(screen.getByLabelText('Fecha exacta'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar filtros' }))
    expect(await screen.findByText('No hay estados diarios que coincidan con los filtros.')).toBeTruthy()
  })

  it('requires a nonblank NOT_WORKED comment without posting and protects unsaved changes', async () => {
    const test = setup({ path: '/app/daily-statuses/new?pochiId=5&statusDate=2026-12-10' })
    await screen.findByLabelText('Fecha *')
    await select('Estado *', 'No trabajado')
    fireEvent.change(screen.getByLabelText('Comentario *'), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Indica el motivo por el que el Pochi no trabajó.')).toBeTruthy()
    expect(test.requests.some((r) => r.method === 'post')).toBe(false)
    fireEvent.click(screen.getByRole('link', { name: 'Cancelar' }))
    expect(await screen.findByRole('dialog')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Seguir editando' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(test.router.state.location.pathname).toBe('/app/daily-statuses/new')
  })

  it.each([400, 403, 409])('keeps form data and reports HTTP %s without success', async (saveStatus) => {
    setup({ path: '/app/daily-statuses/8/edit', saveStatus })
    await screen.findByText('El Pochi no se puede cambiar al editar.')
    fireEvent.change(screen.getByLabelText('Comentario'), { target: { value: 'Conservar este comentario' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    expect(screen.getByLabelText('Comentario')).toHaveProperty('value', 'Conservar este comentario')
    expect(toast.success).not.toHaveBeenCalled()
    if (saveStatus === 400) expect(screen.getByText('Comentario inválido.')).toBeTruthy()
    if (saveStatus === 403) expect(screen.getByText(/por permisos o seguridad/)).toBeTruthy()
    if (saveStatus === 409) expect(screen.getByText('La fecha está protegida por un cierre.')).toBeTruthy()
  })

  it('shows 404 and rejects malformed filter URLs without fetching a substitute list', async () => {
    setup({ path: '/app/daily-statuses/8', detailStatus: 404 })
    expect(await screen.findByText('Estado diario no encontrado.')).toBeTruthy()
    cleanup()
    const test = setup({ path: '/app/daily-statuses?status=WORKED' })
    expect(await screen.findByText(/Los filtros de la URL no son válidos/)).toBeTruthy()
    expect(test.requests.some((r) => r.url === '/api/pochi-daily-statuses')).toBe(false)
  })

  it('lets OWNER read audit ids but denies both write routes and hides administrative actions', async () => {
    const test = setup({ role: 'OWNER' })
    await screen.findAllByText('Día libre')
    expect(screen.queryByRole('link', { name: 'Nuevo estado diario' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Acciones para estado diario/ })).toBeNull()
    await act(() => test.router.navigate('/app/daily-statuses/8'))
    await screen.findByText('Usuario #1')
    expect(screen.queryByRole('link', { name: 'Editar' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Eliminar' })).toBeNull()
    for (const path of ['/app/daily-statuses/new', '/app/daily-statuses/8/edit']) {
      await act(() => test.router.navigate(path))
      expect(await screen.findByText('Acceso denegado')).toBeTruthy()
    }
    expect(test.requests.some((r) => r.method !== 'get' || r.url === '/api/users')).toBe(false)
  })
})
