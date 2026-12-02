import { api } from '../../../services/api'
import type { CsrfTokenResponse } from '../types/auth.types'

let csrfToken: CsrfTokenResponse | null = null
let pendingFetch: Promise<CsrfTokenResponse> | null = null

const mutatingMethods = new Set(['post', 'put', 'patch', 'delete'])

api.interceptors.request.use((config) => {
  if (config.url?.endsWith('/api/auth/csrf')) {
    return config
  }

  if (mutatingMethods.has((config.method ?? 'get').toLowerCase()) && csrfToken) {
    config.headers.set(csrfToken.headerName, csrfToken.token)
  }

  return config
})

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (
      typeof error === 'object'
      && error !== null
      && 'response' in error
      && typeof error.response === 'object'
      && error.response !== null
      && 'status' in error.response
      && error.response.status === 401
      && 'config' in error
      && typeof error.config === 'object'
      && error.config !== null
      && 'url' in error.config
      && typeof error.config.url === 'string'
    ) {
      const url = error.config.url
      if (!url.includes('/api/auth/me') && !url.includes('/api/auth/login') && !url.includes('/api/auth/csrf')) {
        clearCsrfToken()
        window.dispatchEvent(new CustomEvent('auth:unauthorized'))
      }
    }

    return Promise.reject(error)
  },
)

export function getCsrfToken() {
  return csrfToken
}

export async function fetchCsrfToken() {
  if (pendingFetch) {
    return pendingFetch
  }

  pendingFetch = api
    .get<CsrfTokenResponse>('/api/auth/csrf')
    .then(({ data }) => {
      csrfToken = data
      return data
    })
    .finally(() => {
      pendingFetch = null
    })

  return pendingFetch
}

export async function ensureCsrfToken() {
  return csrfToken ?? fetchCsrfToken()
}

export function clearCsrfToken() {
  csrfToken = null
}

export async function refreshCsrfToken() {
  clearCsrfToken()
  return fetchCsrfToken()
}
