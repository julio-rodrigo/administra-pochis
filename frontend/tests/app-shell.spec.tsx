// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { routes } from '../src/app/router/router'
import { clearCsrfToken, getCsrfToken } from '../src/features/auth/api/csrf'
import type { AuthenticatedUser } from '../src/features/auth/types/auth.types'
import { api } from '../src/services/api'

const originalAdapter = api.defaults.adapter
const admin: AuthenticatedUser = { id: 1, name: 'Ana Pérez', username: 'ana', role: 'ADMIN' }
const owner: AuthenticatedUser = { id: 2, name: 'Olga', username: 'olga', role: 'OWNER' }

afterEach(() => {
  cleanup()
  api.defaults.adapter = originalAdapter
  clearCsrfToken()
})

function setup(user: AuthenticatedUser | null, path = '/app', logoutStatus = 200) {
  const requests: string[] = []
  api.defaults.adapter = (async (config) => {
    const url = config.url ?? ''
    requests.push(url)
    let data: unknown = {}
    let status = 200
    if (url === '/api/auth/me') {
      status = user ? 200 : 401
      data = user
    } else if (url === '/api/auth/csrf') {
      data = { headerName: 'X-CSRF-TOKEN', parameterName: '_csrf', token: 'test-token' }
    } else if (url === '/api/auth/login') {
      user = admin
      data = admin
    } else if (url === '/api/auth/logout') {
      status = logoutStatus
      if (status === 200) user = null
    } else if (url === '/api/drivers') {
      data = []
    } else {
      throw new Error(`Unexpected request: ${url}`)
    }
    const response = { data, status, statusText: '', headers: new AxiosHeaders(), config }
    if (status >= 400) throw new AxiosError('Request failed', undefined, config, undefined, response)
    return response
  }) satisfies AxiosAdapter
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>)
  return { router, queryClient, requests }
}

describe('Authenticated app shell', () => {
  it('shows ADMIN navigation and marks nested destinations active', async () => {
    setup(admin, '/app/drivers')
    expect(await screen.findByRole('heading', { name: 'Conductores' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Conductores' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Usuarios' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Reglas y catálogos' })).toBeTruthy()
    expect(screen.getByLabelText('Buscar')).toBeTruthy()
    const links = screen.getAllByRole('link').map((link) => link.textContent)
    expect(links.indexOf('Reportes')).toBeLessThan(links.indexOf('Pochis'))
  })

  it('hides ADMIN navigation from OWNER and blocks direct access', async () => {
    setup(owner, '/app/users')
    expect(await screen.findByRole('heading', { name: 'Acceso denegado' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Usuarios' })).toBeNull()
    expect(screen.queryByText('Configuración')).toBeNull()
    expect(screen.getByRole('link', { name: 'Reportes' })).toBeTruthy()
  })

  it('preserves the protected route for anonymous users', async () => {
    const test = setup(null, '/app/weekly-closings')
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeTruthy()
    expect(test.router.state.location.state.from.pathname).toBe('/app/weekly-closings')
    fireEvent.change(screen.getByLabelText('Usuario'), { target: { value: 'ana' } })
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    expect(await screen.findByRole('heading', { name: 'Cierres semanales' })).toBeTruthy()
    expect(test.router.state.location.pathname).toBe('/app/weekly-closings')
  })

  it('redirects the former dashboard route to the new home', async () => {
    const test = setup(admin, '/dashboard')
    expect(await screen.findByRole('heading', { name: 'Inicio' })).toBeTruthy()
    expect(test.router.state.location.pathname).toBe('/app')
  })

  it('closes mobile navigation after selecting a destination and on Escape', async () => {
    setup(owner)
    await screen.findByRole('heading', { name: 'Inicio' })
    const trigger = screen.getByRole('button', { name: 'Abrir navegación' })
    fireEvent.click(trigger)
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('link', { name: 'Reportes' }))
    expect(await screen.findByRole('heading', { name: 'Reportes' })).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(trigger)
    await screen.findByRole('dialog')
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })

  it('uses the existing logout flow and clears private state', async () => {
    const test = setup(admin)
    await screen.findByRole('heading', { name: 'Inicio' })
    test.queryClient.setQueryData(['private'], 'sensitive')
    fireEvent.click(screen.getByRole('button', { name: /Menú de usuario/ }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Cerrar sesión' }))
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeTruthy()
    expect(test.requests).toContain('/api/auth/logout')
    expect(test.queryClient.getQueryData(['private'])).toBeUndefined()
    expect(getCsrfToken()).toBeNull()
  })

  it('shows an error and keeps the session when logout fails', async () => {
    setup(owner, '/app', 500)
    await screen.findByRole('heading', { name: 'Inicio' })
    fireEvent.click(screen.getByRole('button', { name: /Menú de usuario/ }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Cerrar sesión' }))
    expect((await screen.findByRole('alert')).textContent).toContain('No fue posible cerrar la sesión')
    expect(screen.getByRole('heading', { name: 'Inicio' })).toBeTruthy()
  })
})
