import { api } from '../../../services/api'
import type {
  AuthenticatedUser,
  LoginRequest,
} from '../types/auth.types'
import { ensureCsrfToken, fetchCsrfToken } from './csrf'

export async function getCsrf() {
  return fetchCsrfToken()
}

export async function login(credentials: Omit<LoginRequest, 'rememberMe'>) {
  await ensureCsrfToken()
  const response = await api.post<AuthenticatedUser>('/api/auth/login', {
    ...credentials,
    rememberMe: true,
  })
  return response.data
}

export async function getCurrentUser() {
  const response = await api.get<AuthenticatedUser>('/api/auth/me')
  return response.data
}

export async function logout() {
  await ensureCsrfToken()
  await api.post('/api/auth/logout')
}
