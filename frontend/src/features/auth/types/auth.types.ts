export type UserRole = 'ADMIN' | 'OWNER'

export interface AuthenticatedUser {
  id: number
  name: string
  username: string
  role: UserRole
}

export interface CsrfTokenResponse {
  headerName: 'X-CSRF-TOKEN'
  parameterName: '_csrf'
  token: string
}

export interface LoginFormValues {
  username: string
  password: string
}

export interface LoginRequest extends LoginFormValues {
  rememberMe: true
}

export interface ApiProblem {
  status: number
  title?: string
  detail?: string
  errors?: Record<string, string | string[]>
}
