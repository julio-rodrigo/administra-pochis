// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { routes } from '../src/app/router/router'
import { clearCsrfToken } from '../src/features/auth/api/csrf'
import type { AuthenticatedUser } from '../src/features/auth/types/auth.types'
import { api } from '../src/services/api'

const originalAdapter = api.defaults.adapter
const admin: AuthenticatedUser = { id: 1, name: 'Ana', username: 'ana', role: 'ADMIN' }
const owner: AuthenticatedUser = { id: 2, name: 'Omar', username: 'omar', role: 'OWNER' }
const generalRule = {
  id: 3, pochiId: null, pochiEconomicNumber: null, shiftCount: 1, amount: 250,
  validFrom: '2000-01-01', validTo: null, createdAt: '2026-01-01T10:00:00', updatedAt: '2026-01-01T10:00:00',
}
const specificRule = { ...generalRule, id: 4, pochiId: 5, pochiEconomicNumber: 'P-5', shiftCount: 2, validTo: '2099-12-31' }

afterEach(() => {
  cleanup()
  api.defaults.adapter = originalAdapter
  clearCsrfToken()
})

function setup(user: AuthenticatedUser | null, options: { path?: string; failList?: boolean; empty?: boolean } = {}) {
  const requests: Array<{ url: string; params: Record<string, unknown> | undefined }> = []
  let failList = options.failList ?? false
  api.defaults.adapter = (async (config) => {
    const url = config.url ?? ''
    requests.push({ url, params: config.params })
    let data: unknown
    let status = 200
    if (url === '/api/auth/me') {
      data = user
      status = user ? 200 : 401
    } else if (url === '/api/pochis') {
      data = [{ id: 5, economicNumber: 'P-5', active: false, ownerId: 1, unionName: 'UNTRAC', licensePlate: null, createdAt: '', updatedAt: '' }]
    } else if (url === '/api/settlement-rules') {
      status = failList ? 500 : 200
      failList = false
      const number = Number(config.params?.page ?? 0)
      const content = options.empty ? [] : number === 0 ? [generalRule, specificRule] : [specificRule]
      data = { content, number, size: 20, totalPages: 2, totalElements: 21 }
    } else if (url === '/api/settlement-rules/4') {
      data = specificRule
    } else if (url === '/api/settlement-rules/999') {
      status = 404
      data = { detail: 'Rule not found' }
    } else {
      throw new Error(`Unexpected request: ${url}`)
    }
    const response = { data, status, statusText: '', headers: new AxiosHeaders(), config }
    if (status >= 400) throw new AxiosError('Request failed', undefined, config, undefined, response)
    return response
  }) satisfies AxiosAdapter
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(routes, { initialEntries: [options.path ?? '/app/rules'] })
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>)
  return { router, requests }
}

async function select(label: string, option: string) {
  fireEvent.click(screen.getByRole('combobox', { name: label }))
  const item = await screen.findByRole('option', { name: option })
  fireEvent.pointerDown(item, { pointerType: 'mouse' })
  fireEvent.click(item)
  await waitFor(() => expect(screen.getByRole('combobox', { name: label }).getAttribute('aria-expanded')).toBe('false'))
}

describe('Settlement Rules consultation', () => {
  it('navigates from the existing catalog and displays general and specific rules responsively', async () => {
    setup(admin)
    fireEvent.click(await screen.findByRole('link', { name: 'Reglas de liquidación' }))
    await screen.findByText('Regla #3')
    const main = screen.getByRole('main')
    expect(main.querySelector('.xl\\:hidden')).toBeTruthy()
    expect(main.querySelector('table')).toBeTruthy()
    expect(screen.getAllByText('General').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Específica').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Sin fecha final').length).toBeGreaterThan(0)
    expect(screen.getAllByText('$250.00').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Vigente').length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /Eliminar/ })).toBeNull()
    expect(screen.getAllByRole('link', { name: 'Editar' }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: 'Cerrar vigencia' }).length).toBeGreaterThan(0)
  })

  it('filters on the server, resets the page and includes inactive Pochis', async () => {
    const test = setup(admin, { path: '/app/rules/settlement-rules' })
    await screen.findByText('Regla #3')
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    await screen.findByText(/Página 2 de 2/)
    await select('Pochi', 'P-5 (inactivo)')
    await select('Turnos', '2 turnos')
    fireEvent.change(screen.getByLabelText('Vigente en fecha'), { target: { value: '2026-12-10' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar filtros' }))
    await waitFor(() => expect(test.requests.some((request) => request.url === '/api/settlement-rules'
      && request.params?.page === 0 && request.params?.size === 20 && request.params?.pochiId === 5
      && request.params?.shiftCount === 2 && request.params?.validOn === '2026-12-10'
      && request.params?.sort === 'validFrom,desc')).toBe(true))
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
    await waitFor(() => expect(screen.getByLabelText('Vigente en fecha')).toHaveProperty('value', ''))
  })

  it('loads details and handles missing and invalid identifiers', async () => {
    const test = setup(admin, { path: '/app/rules/settlement-rules/4' })
    expect(await screen.findByText('Regla #4')).toBeTruthy()
    expect(screen.getByText('P-5')).toBeTruthy()
    expect(screen.getByText('2099-12-31')).toBeTruthy()
    await test.router.navigate('/app/rules/settlement-rules/999')
    expect(await screen.findByText('Regla de liquidación no encontrada.')).toBeTruthy()
    await test.router.navigate('/app/rules/settlement-rules/abc')
    expect(await screen.findByText('Regla de liquidación no encontrada.')).toBeTruthy()
    expect(test.requests.some((request) => request.url === '/api/settlement-rules/NaN')).toBe(false)
  })

  it('distinguishes an empty list and a failed request with retry', async () => {
    setup(admin, { path: '/app/rules/settlement-rules', empty: true })
    expect(await screen.findByText('No hay reglas de liquidación registradas.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Vigente en fecha'), { target: { value: '2026-12-10' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar filtros' }))
    expect(await screen.findByText('No hay reglas que coincidan con los filtros.')).toBeTruthy()
    cleanup()
    setup(admin, { path: '/app/rules/settlement-rules', failList: true })
    expect(await screen.findByRole('alert')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Regla #3')).toBeTruthy()
  })

  it.each(['/app/rules', '/app/rules/settlement-rules', '/app/rules/settlement-rules/4', '/app/rules/settlement-rules/new', '/app/rules/settlement-rules/4/edit'])(
    'blocks OWNER direct access to %s without requesting rule data',
    async (path) => {
      const test = setup(owner, { path })
      expect(await screen.findByText('Acceso denegado')).toBeTruthy()
      expect(screen.queryByRole('link', { name: 'Reglas y catálogos' })).toBeNull()
      expect(test.requests.some((request) => request.url.startsWith('/api/settlement-rules'))).toBe(false)
    },
  )

  it.each(['/app/rules/settlement-rules', '/app/rules/settlement-rules/new', '/app/rules/settlement-rules/4/edit'])('redirects an anonymous visitor before requesting rules at %s', async (path) => {
    const test = setup(null, { path })
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeTruthy()
    expect(test.requests.some((request) => request.url.startsWith('/api/settlement-rules'))).toBe(false)
  })
})
