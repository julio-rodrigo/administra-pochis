// @vitest-environment jsdom
import { useState } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { RequireAuth } from '../src/app/router/RequireAuth'
import { RequireRole } from '../src/app/router/RequireRole'
import { SessionLostListener } from '../src/app/router/SessionLostListener'
import { clearCsrfToken, fetchCsrfToken, getCsrfToken } from '../src/features/auth/api/csrf'
import { LoginPage } from '../src/features/auth/pages/LoginPage'
import { authKeys } from '../src/features/auth/utils/queryKeys'
import type { AuthenticatedUser } from '../src/features/auth/types/auth.types'
import { api } from '../src/services/api'

const originalAdapter = api.defaults.adapter
const admin: AuthenticatedUser = { id: 1, name: 'Admin', username: 'admin', role: 'ADMIN' }
const owner: AuthenticatedUser = { id: 2, name: 'Owner', username: 'owner', role: 'OWNER' }

afterEach(() => {
  cleanup()
  api.defaults.adapter = originalAdapter
  clearCsrfToken()
})

function setup(initialUser: AuthenticatedUser | null) {
  let user = initialUser
  let privateStatus = 200
  const requests: string[] = []
  const adapter: AxiosAdapter = async (config) => {
    const url = config.url ?? ''
    requests.push(url)
    let status = 200
    let data: unknown = {}
    if (url === '/api/auth/me') {
      status = user ? 200 : 401
      data = user
    } else if (url === '/api/users') {
      status = privateStatus
    } else if (url === '/api/auth/csrf') {
      data = { headerName: 'X-CSRF-TOKEN', parameterName: '_csrf', token: 'test-token' }
    } else {
      throw new Error(`Unexpected request: ${url}`)
    }

    const response = { data, status, statusText: '', headers: new AxiosHeaders(), config }
    if (status >= 400) {
      throw new AxiosError('Request failed', undefined, config, undefined, response)
    }
    return response
  }
  api.defaults.adapter = adapter

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const router = createMemoryRouter([
    {
      element: <SessionLostListener />,
      children: [
        { path: '/login', element: <LoginPage /> },
        {
          element: <RequireAuth />,
          children: [
            { path: '/private', element: <PrivateProbe /> },
            {
              element: <RequireRole roles={['ADMIN']} />,
              children: [{ path: '/admin-test', element: <h1>Zona de prueba ADMIN</h1> }],
            },
          ],
        },
      ],
    },
  ], { initialEntries: ['/admin-test'] })

  return {
    queryClient,
    router,
    requests,
    setUser: (next: AuthenticatedUser | null) => { user = next },
    setPrivateStatus: (status: number) => { privateStatus = status },
    render: () => render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>),
  }
}

function PrivateProbe() {
  const [forbidden, setForbidden] = useState(false)
  async function requestPrivate() {
    try {
      await api.get('/api/users')
    } catch (error) {
      if (error instanceof AxiosError && error.response?.status === 403) {
        setForbidden(true)
      }
    }
  }
  return (
    <>
      <button onClick={() => void requestPrivate()}>Consultar recurso privado</button>
      {forbidden && <p>Acceso denegado por el servidor</p>}
    </>
  )
}

describe('Authentication route and session behavior', () => {
  it('allows ADMIN to access an ADMIN-only route', async () => {
    const test = setup(admin)
    test.render()
    expect(await screen.findByText('Zona de prueba ADMIN')).toBeTruthy()
    expect(test.queryClient.getQueryData(authKeys.currentUser())).toEqual(admin)
  })

  it('denies OWNER without removing the authenticated user', async () => {
    const test = setup(owner)
    test.render()
    expect(await screen.findByText('Acceso denegado')).toBeTruthy()
    expect(test.router.state.location.pathname).toBe('/admin-test')
    expect(test.queryClient.getQueryData(authKeys.currentUser())).toEqual(owner)
  })

  it('redirects an anonymous visitor to login through RequireAuth', async () => {
    const test = setup(null)
    test.render()
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeTruthy()
    expect(test.router.state.location.pathname).toBe('/login')
    expect(test.router.state.location.state.from.pathname).toBe('/admin-test')
  })

  it('clears private caches and redirects once when a private request returns 401', async () => {
    const test = setup(owner)
    await test.router.navigate('/private')
    test.render()
    await screen.findByText('Consultar recurso privado')
    test.queryClient.setQueryData(['private', 'records'], ['sensitive'])
    await fetchCsrfToken()
    test.setUser(null)
    test.setPrivateStatus(401)
    fireEvent.click(screen.getByText('Consultar recurso privado'))
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeTruthy()
    await waitFor(() => expect(test.queryClient.getQueryData(['private', 'records'])).toBeUndefined())
    expect(test.queryClient.getQueryData(authKeys.currentUser())).toBeUndefined()
    expect(getCsrfToken()).toBeNull()
    expect(test.router.state.location.pathname).toBe('/login')
    expect(test.requests.filter((url) => url === '/api/users')).toHaveLength(1)
    expect(test.requests.filter((url) => url === '/api/auth/me')).toHaveLength(2)
    expect(test.requests).not.toContain('/api/auth/logout')
  })

  it('keeps OWNER authenticated when a private endpoint returns 403', async () => {
    const test = setup(owner)
    await test.router.navigate('/private')
    test.render()
    await screen.findByText('Consultar recurso privado')
    test.queryClient.setQueryData(['private', 'records'], ['sensitive'])
    await fetchCsrfToken()
    test.setPrivateStatus(403)
    fireEvent.click(screen.getByText('Consultar recurso privado'))
    expect(await screen.findByText('Acceso denegado por el servidor')).toBeTruthy()
    expect(test.router.state.location.pathname).toBe('/private')
    expect(test.queryClient.getQueryData(authKeys.currentUser())).toEqual(owner)
    expect(test.queryClient.getQueryData(['private', 'records'])).toEqual(['sensitive'])
    expect(getCsrfToken()?.token).toBe('test-token')
    expect(test.requests.filter((url) => url === '/api/auth/csrf')).toHaveLength(1)
    expect(test.requests.filter((url) => url === '/api/users')).toHaveLength(1)
    expect(test.requests).not.toContain('/api/auth/logout')
  })
})
