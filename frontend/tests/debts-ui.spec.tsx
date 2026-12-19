// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { routes } from '../src/app/router/router'
import { clearCsrfToken } from '../src/features/auth/api/csrf'
import type { Debt, DebtPayment } from '../src/features/debts/types'
import { api } from '../src/services/api'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))
const originalAdapter = api.defaults.adapter
const admin = { id: 1, name: 'Admin', username: 'admin', role: 'ADMIN' as const }
const owner = { id: 2, name: 'Owner', username: 'owner', role: 'OWNER' as const }
const baseDebt: Debt = {
  id: 10, driverId: 7, driverName: 'Ana', ownerId: 2, ownerName: 'Propietaria histórica', settlementId: null,
  amount: 100, paidAmount: 25, remainingAmount: 75, collectibleAmount: 75, status: 'PARTIALLY_PAID',
  description: 'Deuda manual', debtDate: '2026-11-16', createdById: 1, createdByName: 'Admin',
  cancellationReason: null, cancelledAt: null, cancelledById: null, cancelledByName: null,
  createdAt: '2026-11-16T12:00:00', updatedAt: '2026-11-16T12:00:00',
}
const settlement = {
  id: 30, driverId: 7, driverName: 'Ana', pochiId: 3, pochiIdentifier: 'P-3', workDate: '2026-11-16',
  expectedAmount: 150, acceptedAmount: 100, adjustmentReason: 'Faltante', notes: null, pochiAssignments: [],
  createdById: 1, createdByName: 'Admin', modifiedById: null, modifiedByName: null, createdAt: '', updatedAt: '',
}
const page = <T,>(content: T[], number = 0, totalPages = 1) => ({
  content, number, size: 20, totalElements: content.length, totalPages, numberOfElements: content.length,
  first: number === 0, last: number + 1 >= totalPages, empty: content.length === 0,
})

afterEach(() => {
  cleanup()
  api.defaults.adapter = originalAdapter
  clearCsrfToken()
  vi.clearAllMocks()
})

function setup(options: { path?: string; role?: 'ADMIN' | 'OWNER'; error?: number; detailError?: number; noShortfall?: boolean } = {}) {
  let debt = { ...baseDebt }
  let expired = false
  const payments: DebtPayment[] = [{ id: 4, driverDebtId: 10, amount: 25, paymentDate: '2026-11-17', notes: 'Pago previo', createdById: 1, createdByName: 'Admin', createdAt: '' }]
  const requests: { method?: string; url: string; data: unknown; params: unknown; csrf: unknown }[] = []
  api.defaults.adapter = (async (config) => {
    const url = config.url ?? ''
    const method = config.method
    requests.push({ method, url, data: config.data, params: config.params, csrf: config.headers.get('X-CSRF-TOKEN') })
    const result = (data: unknown, status = 200) => ({ data, status, statusText: '', headers: new AxiosHeaders(), config })
    const fail = (status: number) => {
      if (status === 401) expired = true
      throw new AxiosError('error', undefined, config, undefined, result({ detail: 'Conflicto financiero' }, status))
    }
    if (url === '/api/auth/me') return expired ? fail(401) : result(options.role === 'OWNER' ? owner : admin)
    if (url === '/api/auth/csrf') return result({ headerName: 'X-CSRF-TOKEN', token: 'token', parameterName: '_csrf' })
    if (url === '/api/drivers') return result([{ id: 7, fullName: 'Ana', employmentStatus: 'ACTIVE' }])
    if (url === '/api/users') return result([{ ...owner, active: true }])
    if (url === '/api/settlements/30') return result(options.noShortfall ? { ...settlement, acceptedAmount: 150 } : settlement)
    if (url === '/api/settlements') return result(page([settlement]))
    if (url === '/api/driver-debts' && method === 'get') return result(page([debt], Number(config.params?.page ?? 0)))
    if (url === '/api/driver-debts' && method === 'post') {
      if (options.error) return fail(options.error)
      const body = JSON.parse(String(config.data))
      debt = { ...debt, ...body, status: 'PENDING', amount: body.amount, paidAmount: 0, remainingAmount: body.amount, collectibleAmount: body.amount }
      return result(debt, 201)
    }
    if (url === '/api/driver-debts/10' && method === 'get') {
      if (options.detailError) return fail(options.detailError)
      return result(debt)
    }
    if (url === '/api/driver-debts/10/payments' && method === 'get') return result(payments)
    if (url === '/api/driver-debts/10/payments' && method === 'post') {
      if (options.error) return fail(options.error)
      const body = JSON.parse(String(config.data))
      payments.push({ id: 5, driverDebtId: 10, ...body, createdById: 1, createdByName: 'Admin', createdAt: '' })
      const paid = debt.paidAmount + body.amount
      debt = { ...debt, paidAmount: paid, remainingAmount: debt.amount - paid, collectibleAmount: debt.amount - paid, status: paid === debt.amount ? 'PAID' : 'PARTIALLY_PAID' }
      return result(payments.at(-1), 201)
    }
    if (url === '/api/driver-debts/10/cancel' && method === 'patch') {
      if (options.error) return fail(options.error)
      debt = { ...debt, status: 'CANCELLED', collectibleAmount: 0, cancellationReason: JSON.parse(String(config.data)).cancellationReason }
      return result(debt)
    }
    throw new Error(`Unexpected request: ${method} ${url}`)
  }) satisfies AxiosAdapter
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(routes, { initialEntries: [options.path ?? '/app/debts/10'] })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  return { requests, router }
}

it.each(['ADMIN', 'OWNER'] as const)('shows the historical owner and respects %s permissions', async (role) => {
  const { requests } = setup({ role, path: '/app/debts' })
  expect((await screen.findAllByText('Propietaria histórica')).length).toBe(2)
  expect(screen.queryByRole('link', { name: 'Nueva deuda' }) !== null).toBe(role === 'ADMIN')
  fireEvent.click(screen.getByRole('row', { name: /Deuda #10/ }))
  expect(await screen.findByText('Propietaria histórica (#2)')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Registrar pago' }) !== null).toBe(role === 'ADMIN')
  expect(requests.some((request) => request.url === '/api/users')).toBe(false)
})

it.each(['Enter', ' '])('opens the desktop row using %s', async (key) => {
  const { router } = setup({ path: '/app/debts' })
  const row = await screen.findByRole('row', { name: /Deuda #10/ })
  fireEvent.keyDown(row, { key })
  await waitFor(() => expect(router.state.location.pathname).toBe('/app/debts/10'))
})

it('keeps the debt link independent of row navigation', async () => {
  const { router } = setup({ path: '/app/debts' })
  const row = await screen.findByRole('row', { name: /Deuda #10/ })
  fireEvent.click(within(row).getByRole('link', { name: '#10' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/app/debts/10'))
  await router.navigate(-1)
  expect(router.state.location.pathname).toBe('/app/debts')
})

it('does not navigate when an inner control is clicked or receives a key', async () => {
  const { router } = setup({ path: '/app/debts' })
  const row = await screen.findByRole('row', { name: /Deuda #10/ })
  const button = document.createElement('button')
  row.appendChild(button)
  fireEvent.click(button)
  fireEvent.keyDown(button, { key: 'Enter' })
  expect(router.state.location.pathname).toBe('/app/debts')
})

it.each(['click', 'Enter', ' '] as const)('opens the mobile card using %s', async (action) => {
  const { router } = setup({ path: '/app/debts', role: 'OWNER' })
  const card = await screen.findByRole('group', { name: /Deuda #10/ })
  if (action === 'click') fireEvent.click(within(card).getByText('Ana'))
  else fireEvent.keyDown(card, { key: action })
  await waitFor(() => expect(router.state.location.pathname).toBe('/app/debts/10'))
})

it('allows OWNER to read historical payments but not mutate or open the creation route', async () => {
  setup({ role: 'OWNER' })
  expect(await screen.findByText('Pago previo')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Registrar pago' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Cancelar deuda' })).toBeNull()
  cleanup()
  setup({ role: 'OWNER', path: '/app/debts/new' })
  expect(await screen.findByText('Acceso denegado')).toBeTruthy()
})

it('registers a partial payment, refreshes balances and preserves history', async () => {
  const { requests } = setup()
  fireEvent.click(await screen.findByRole('button', { name: 'Registrar pago' }))
  const dialog = screen.getByRole('dialog')
  fireEvent.change(within(dialog).getByLabelText('Importe'), { target: { value: '10.50' } })
  fireEvent.change(within(dialog).getByLabelText('Fecha de pago'), { target: { value: '2026-11-23' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar pago' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect((await screen.findAllByText('$64.50')).length).toBeGreaterThan(0)
  expect(screen.getByText('Pago previo')).toBeTruthy()
  const post = requests.find((request) => request.url.endsWith('/payments') && request.method === 'post')
  expect(JSON.parse(String(post?.data))).toMatchObject({ amount: 10.5, paymentDate: '2026-11-23' })
  expect(post?.csrf).toBe('token')
})

it('rejects overpayment locally and allows the full remaining payment', async () => {
  setup()
  fireEvent.click(await screen.findByRole('button', { name: 'Registrar pago' }))
  const dialog = screen.getByRole('dialog')
  fireEvent.change(within(dialog).getByLabelText('Importe'), { target: { value: '75.01' } })
  fireEvent.change(within(dialog).getByLabelText('Fecha de pago'), { target: { value: '2026-11-23' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar pago' }))
  expect(await within(dialog).findByText('El pago no puede superar el saldo cobrable.')).toBeTruthy()
  fireEvent.change(within(dialog).getByLabelText(/^Importe/), { target: { value: '75.00' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar pago' }))
  expect(await screen.findByText(/Deuda #10 · Pagada/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Registrar pago' })).toBeNull()
})

it('cancels a partially paid debt while keeping mathematical balance and history', async () => {
  setup()
  fireEvent.click(await screen.findByRole('button', { name: 'Cancelar deuda' }))
  const dialog = screen.getByRole('dialog')
  fireEvent.change(within(dialog).getByLabelText('Motivo de cancelación'), { target: { value: 'Corrección' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar cancelación' }))
  expect(await screen.findByText(/Deuda #10 · Cancelada/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Registrar pago' })).toBeNull()
  expect(screen.getByText('Pago previo')).toBeTruthy()
  expect(screen.getAllByText('$75.00').length).toBeGreaterThan(0)
  expect(screen.getByText('$0.00')).toBeTruthy()
})

it.each([400, 403, 409, 503])('shows server error %i without recording a payment', async (status) => {
  setup({ error: status })
  fireEvent.click(await screen.findByRole('button', { name: 'Registrar pago' }))
  const dialog = screen.getByRole('dialog')
  fireEvent.change(within(dialog).getByLabelText('Importe'), { target: { value: '10' } })
  fireEvent.change(within(dialog).getByLabelText('Fecha de pago'), { target: { value: '2026-11-23' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar pago' }))
  expect(await within(dialog).findByRole('alert')).toBeTruthy()
  expect(screen.getByText('Pago previo')).toBeTruthy()
})

it('displays not found without exposing actions', async () => {
  setup({ detailError: 404 })
  expect(await screen.findByText('Deuda no encontrada.')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Registrar pago' })).toBeNull()
})

it('clears the session and navigates to login on a 401 response', async () => {
  const { router } = setup({ error: 401 })
  fireEvent.click(await screen.findByRole('button', { name: 'Registrar pago' }))
  const dialog = screen.getByRole('dialog')
  fireEvent.change(within(dialog).getByLabelText('Importe'), { target: { value: '10' } })
  fireEvent.change(within(dialog).getByLabelText('Fecha de pago'), { target: { value: '2026-11-23' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar pago' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
  expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeTruthy()
})

it('applies filters in the URL and sends only supported debt parameters', async () => {
  const { requests, router } = setup({ path: '/app/debts' })
  await screen.findByRole('option', { name: 'Ana' })
  fireEvent.change(screen.getByLabelText('Conductor'), { target: { value: '7' } })
  fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'PARTIALLY_PAID' } })
  fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-01' } })
  fireEvent.click(screen.getByRole('button', { name: 'Aplicar filtros' }))
  await waitFor(() => expect(router.state.location.search).toContain('driverId=7'))
  await waitFor(() => expect(requests.some((request) => request.url === '/api/driver-debts'
    && (request.params as { status?: string })?.status === 'PARTIALLY_PAID')).toBe(true))
})

it('requires valid amount, owner and description before creating a debt', async () => {
  const { requests } = setup({ path: '/app/debts/new' })
  await screen.findByRole('option', { name: 'Ana' })
  await screen.findByRole('option', { name: 'Owner' })
  fireEvent.change(screen.getByLabelText('Importe'), { target: { value: '0' } })
  fireEvent.click(screen.getByRole('button', { name: 'Crear deuda' }))
  expect(await screen.findByText('El importe debe ser mayor que cero.')).toBeTruthy()
  expect(requests.some((request) => request.url === '/api/driver-debts' && request.method === 'post')).toBe(false)
})

it('offers an editable suggestion only for a shortfall and does not create automatically', async () => {
  const { requests } = setup({ path: '/app/settlements/30' })
  fireEvent.click(await screen.findByRole('link', { name: 'Sugerir deuda por diferencia' }))
  expect(await screen.findByDisplayValue('50.00')).toBeTruthy()
  expect(requests.some((request) => request.url === '/api/driver-debts' && request.method === 'post')).toBe(false)
  fireEvent.change(screen.getByLabelText('Importe'), { target: { value: '45.00' } })
  await screen.findByRole('option', { name: 'Owner' })
  fireEvent.change(screen.getByLabelText('OWNER'), { target: { value: '2' } })
  fireEvent.change(screen.getByLabelText('Fecha de deuda'), { target: { value: '2026-11-23' } })
  fireEvent.change(screen.getByLabelText('Descripción'), { target: { value: 'Deuda sugerida' } })
  fireEvent.click(screen.getByRole('button', { name: 'Crear deuda' }))
  await waitFor(() => expect(requests.some((request) => request.url === '/api/driver-debts' && request.method === 'post')).toBe(true))
  const post = requests.find((request) => request.url === '/api/driver-debts' && request.method === 'post')
  expect(JSON.parse(String(post?.data))).toMatchObject({ driverId: 7, ownerId: 2, settlementId: 30, amount: 45 })
  expect(post?.csrf).toBe('token')
})

it('does not offer a suggestion for an equal settlement or to OWNER', async () => {
  setup({ path: '/app/settlements/30', noShortfall: true })
  await screen.findByText('Detalle de liquidación')
  expect(screen.queryByRole('link', { name: 'Sugerir deuda por diferencia' })).toBeNull()
  cleanup()
  setup({ path: '/app/settlements/30', role: 'OWNER' })
  await screen.findByText('Detalle de liquidación')
  expect(screen.queryByRole('link', { name: 'Sugerir deuda por diferencia' })).toBeNull()
})
