// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { routes } from '../src/app/router/router'
import { clearCsrfToken } from '../src/features/auth/api/csrf'
import { authKeys } from '../src/features/auth/utils/queryKeys'
import { settlementRuleKeys } from '../src/features/settlement-rules/utils/queryKeys'
import { settlementKeys } from '../src/features/settlements/utils/queryKeys'
import { api } from '../src/services/api'

const originalAdapter = api.defaults.adapter
const rule = { id: 4, pochiId: 5, pochiEconomicNumber: 'P-5', shiftCount: 2 as const, amount: 250,
  validFrom: '2026-01-01', validTo: null, createdAt: '2026-01-01T10:00:00', updatedAt: '2026-01-01T10:00:00' }
const pochi = { id: 5, economicNumber: 'P-5', active: false, ownerId: 1, unionName: 'UNTRAC', licensePlate: null, createdAt: '', updatedAt: '' }

afterEach(() => {
  cleanup()
  api.defaults.adapter = originalAdapter
  clearCsrfToken()
})

type Mutation = { method: string; url: string; body: Record<string, unknown> }
function setup(path: string, options: { missingPochi?: boolean; failPochis?: boolean; failure?: (mutation: Mutation) => { status: number; data: unknown } | undefined; hold?: Promise<void> } = {}) {
  const mutations: Mutation[] = []
  api.defaults.adapter = (async (config) => {
    const url = config.url ?? ''
    const method = config.method ?? 'get'
    let data: unknown
    let status = 200
    if (url === '/api/auth/me') data = { id: 1, name: 'Ana', username: 'ana', role: 'ADMIN' }
    else if (url === '/api/auth/csrf') data = { headerName: 'X-CSRF-TOKEN', token: 'test-token' }
    else if (url === '/api/pochis') {
      status = options.failPochis ? 500 : 200
      data = options.missingPochi || options.failPochis ? [] : [pochi]
    }
    else if (method !== 'get' && url.startsWith('/api/settlement-rules')) {
      const mutation = { method, url, body: JSON.parse(String(config.data)) as Record<string, unknown> }
      mutations.push(mutation)
      if (options.hold) await options.hold
      const failure = options.failure?.(mutation)
      status = failure?.status ?? 200
      data = failure?.data ?? { ...rule, ...mutation.body }
    } else if (url === '/api/settlement-rules/4') data = rule
    else if (url === '/api/settlement-rules') data = { content: [rule], number: 0, size: 20, totalPages: 1, totalElements: 1 }
    else throw new Error(`Unexpected request: ${method} ${url}`)
    const response = { data, status, statusText: '', headers: new AxiosHeaders(), config }
    if (status >= 400) throw new AxiosError('Request failed', undefined, config, undefined, response)
    return response
  }) satisfies AxiosAdapter
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  return { mutations, client, router }
}

async function select(label: string, option: string) {
  fireEvent.click(await screen.findByRole('combobox', { name: label }))
  const item = await screen.findByRole('option', { name: option })
  fireEvent.pointerDown(item, { pointerType: 'mouse' })
  fireEvent.click(item)
  await waitFor(() => expect(screen.getByRole('combobox', { name: label }).getAttribute('aria-expanded')).toBe('false'))
}

async function fillNew() {
  await screen.findByRole('heading', { name: 'Nueva regla de liquidación' })
  await select('Turnos *', '1 turno')
  fireEvent.change(screen.getByLabelText('Importe *'), { target: { value: '250.50' } })
  fireEvent.change(screen.getByLabelText('Inicio de vigencia *'), { target: { value: '2026-03-01' } })
}

describe('Settlement Rules mutations', () => {
  it('creates a general rule using the complete contract and invalidates list, detail and preview caches', async () => {
    const test = setup('/app/rules/settlement-rules/new')
    const listKey = settlementRuleKeys.list({ page: 9 })
    const detailKey = settlementRuleKeys.detail(55)
    const previewKey = [...settlementKeys.rules(), 22]
    test.client.setQueryData(listKey, 'list')
    test.client.setQueryData(detailKey, 'detail')
    test.client.setQueryData(previewKey, 'preview')
    await fillNew()
    fireEvent.click(screen.getByRole('button', { name: 'Crear regla' }))
    await waitFor(() => expect(test.mutations).toHaveLength(1))
    expect(test.mutations[0]).toEqual({ method: 'post', url: '/api/settlement-rules', body: {
      pochiId: null, shiftCount: 1, amount: 250.5, validFrom: '2026-03-01', validTo: null,
    } })
    await waitFor(() => expect(test.client.getQueryState(listKey)?.isInvalidated).toBe(true))
    expect(test.client.getQueryState(detailKey)?.isInvalidated).toBe(true)
    expect(test.client.getQueryState(previewKey)?.isInvalidated).toBe(true)
    await waitFor(() => expect(test.router.state.location.pathname).toBe('/app/rules/settlement-rules/4'))
  })

  it('creates a specific rule for an inactive Pochi', async () => {
    const test = setup('/app/rules/settlement-rules/new')
    await fillNew()
    await select('Tipo de regla *', 'Específica')
    await select('Pochi *', 'P-5 (inactivo)')
    fireEvent.click(screen.getByRole('button', { name: 'Crear regla' }))
    await waitFor(() => expect(test.mutations[0]?.body.pochiId).toBe(5))
  })

  it('still allows a general rule when the Pochi list cannot be loaded', async () => {
    const test = setup('/app/rules/settlement-rules/new', { failPochis: true })
    expect(await screen.findByText(/No fue posible cargar los Pochis/)).toBeTruthy()
    await fillNew()
    fireEvent.click(screen.getByRole('button', { name: 'Crear regla' }))
    await waitFor(() => expect(test.mutations[0]?.body.pochiId).toBeNull())
  })

  it('preserves a missing historical Pochi and confirms the full PUT', async () => {
    const test = setup('/app/rules/settlement-rules/4/edit', { missingPochi: true })
    expect(await screen.findByText(/Pochi histórico no aparece/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Importe *'), { target: { value: '300' } })
    fireEvent.click(screen.getByRole('button', { name: 'Revisar cambios' }))
    const dialog = await screen.findByRole('dialog')
    expect(test.mutations).toHaveLength(0)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar cambios' }))
    await waitFor(() => expect(test.mutations).toHaveLength(1))
    expect(test.mutations[0]).toEqual({ method: 'put', url: '/api/settlement-rules/4', body: {
      pochiId: 5, shiftCount: 2, amount: 300, validFrom: '2026-01-01', validTo: null,
    } })
  })

  it('shows field validation and overlap errors without losing input', async () => {
    let calls = 0
    const test = setup('/app/rules/settlement-rules/new', { failure: () => ++calls === 1
      ? { status: 400, data: { detail: 'Request validation failed', errors: { amount: 'Importe rechazado' } } }
      : { status: 409, data: { detail: 'Conflict' } } })
    await fillNew()
    fireEvent.click(screen.getByRole('button', { name: 'Crear regla' }))
    expect(await screen.findByText('Importe rechazado')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Crear regla' }))
    expect(await screen.findByText(/La regla entra en conflicto/)).toBeTruthy()
    expect(screen.getByLabelText('Importe *')).toHaveProperty('value', '250.50')
    expect(test.mutations).toHaveLength(2)
  })

  it.each([
    [403, {}, /permisos o seguridad/],
    [404, { detail: 'Pochi not found' }, /Pochi not found/],
  ])('shows HTTP %i without discarding the form', async (status, data, message) => {
    setup('/app/rules/settlement-rules/new', { failure: () => ({ status, data }) })
    await fillNew()
    fireEvent.click(screen.getByRole('button', { name: 'Crear regla' }))
    expect(await screen.findByText(message)).toBeTruthy()
    expect(screen.getByLabelText('Importe *')).toHaveProperty('value', '250.50')
  })

  it('protects unsaved changes when leaving', async () => {
    setup('/app/rules/settlement-rules/new')
    await fillNew()
    fireEvent.click(screen.getByRole('link', { name: 'Cancelar' }))
    expect(await screen.findByRole('heading', { name: 'Descartar cambios' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Seguir editando' }))
    expect(screen.getByLabelText('Importe *')).toHaveProperty('value', '250.50')
  })

  it('closes separately, rejects an invalid date, and permits retrying a failed creation without another PATCH', async () => {
    const test = setup('/app/rules/settlement-rules/4', { failure: (mutation) => mutation.method === 'post'
      ? { status: 409, data: { detail: 'Conflict' } } : undefined })
    await screen.findByText('Regla #4')
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar vigencia' }))
    fireEvent.change(screen.getByLabelText('Nueva fecha final *'), { target: { value: '2025-12-31' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar fecha final' }))
    expect(await screen.findByText('La fecha final no puede ser anterior a la inicial.')).toBeTruthy()
    expect(test.mutations).toHaveLength(0)
    fireEvent.change(screen.getByLabelText('Nueva fecha final *'), { target: { value: '2026-02-28' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar fecha final' }))
    expect(await screen.findByRole('heading', { name: 'Fecha final actualizada' })).toBeTruthy()
    expect(test.mutations[0]).toEqual({ method: 'patch', url: '/api/settlement-rules/4', body: { validTo: '2026-02-28' } })
    fireEvent.click(screen.getByRole('link', { name: 'Crear nueva regla' }))
    await fillNew()
    fireEvent.click(screen.getByRole('button', { name: 'Crear regla' }))
    expect(await screen.findByText(/La regla entra en conflicto/)).toBeTruthy()
    expect(screen.getByText(/vuelve a intentar sin repetir el cierre/)).toBeTruthy()
    expect(test.mutations.filter((mutation) => mutation.method === 'patch')).toHaveLength(1)
  })

  it('keeps the proposed final date on a PATCH conflict', async () => {
    const test = setup('/app/rules/settlement-rules/4', {
      failure: () => ({ status: 409, data: { detail: 'Conflict' } }),
    })
    await screen.findByText('Regla #4')
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar vigencia' }))
    fireEvent.change(screen.getByLabelText('Nueva fecha final *'), { target: { value: '2026-02-28' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar fecha final' }))
    expect(await screen.findByText(/La regla entra en conflicto/)).toBeTruthy()
    expect(screen.getByLabelText('Nueva fecha final *')).toHaveProperty('value', '2026-02-28')
    expect(test.mutations).toHaveLength(1)
  })

  it('prevents a second submit while a mutation is pending', async () => {
    let release!: () => void
    const hold = new Promise<void>((resolve) => { release = resolve })
    const test = setup('/app/rules/settlement-rules/new', { hold })
    await fillNew()
    const button = screen.getByRole('button', { name: 'Crear regla' })
    fireEvent.click(button)
    fireEvent.click(button)
    await waitFor(() => expect(test.mutations).toHaveLength(1))
    release()
    await waitFor(() => expect(test.router.state.location.pathname).toBe('/app/rules/settlement-rules/4'))
  })

  it('does not invalidate the next session or navigate when the session changes during a mutation', async () => {
    let release!: () => void
    const hold = new Promise<void>((resolve) => { release = resolve })
    const test = setup('/app/rules/settlement-rules/new', { hold })
    await fillNew()
    fireEvent.click(screen.getByRole('button', { name: 'Crear regla' }))
    await waitFor(() => expect(test.mutations).toHaveLength(1))
    test.client.removeQueries({ queryKey: authKeys.currentUser(), exact: true })
    test.client.setQueryData(authKeys.currentUser(), { id: 2, name: 'Otra', username: 'otra', role: 'ADMIN' })
    const previewKey = [...settlementKeys.rules(), 22]
    test.client.setQueryData(previewKey, 'new session')
    release()
    await waitFor(() => expect(test.client.isMutating()).toBe(0))
    expect(test.client.getQueryState(previewKey)?.isInvalidated).toBe(false)
    expect(test.router.state.location.pathname).toBe('/app/rules/settlement-rules/new')
  })
})
