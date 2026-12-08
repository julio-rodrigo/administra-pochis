import type { UserRole } from '../../auth/types/auth.types'

export interface PochiResponse {
  id: number
  economicNumber: string
  licensePlate: string | null
  unionName: string
  ownerId: number
  active: boolean
  createdAt: string
  updatedAt: string
}

export interface CreatePochiRequest {
  economicNumber: string
  licensePlate?: string | null
  unionName: 'UNTRAC'
  ownerId: number
}

export interface UpdatePochiRequest {
  economicNumber: string
  licensePlate?: string | null
  ownerId: number
}

export interface PochiOwnerOption {
  id: number
  name: string
  username: string
  phone: string | null
  role: UserRole
  active: boolean
  createdAt: string
}

export interface ApiProblem {
  status: number
  title?: string
  detail?: string
  errors?: Record<string, string | string[]>
}
