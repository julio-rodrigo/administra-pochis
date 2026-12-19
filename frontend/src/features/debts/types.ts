import type { SpringPage } from '../assignments/types/assignment.types'

export type DebtStatus = 'PENDING' | 'PARTIALLY_PAID' | 'PAID' | 'CANCELLED'
export interface Debt {
  id: number
  driverId: number
  driverName: string
  ownerId: number
  ownerName: string
  settlementId: number | null
  amount: number
  paidAmount: number
  remainingAmount: number
  collectibleAmount: number
  status: DebtStatus
  description: string
  debtDate: string
  createdById: number | null
  createdByName: string | null
  cancellationReason: string | null
  cancelledAt: string | null
  cancelledById: number | null
  cancelledByName: string | null
  createdAt: string
  updatedAt: string
}
export interface DebtPayment {
  id: number
  driverDebtId: number
  amount: number
  paymentDate: string
  notes: string | null
  createdById: number | null
  createdByName: string | null
  createdAt: string
}
export interface DebtFilters {
  driverId?: number
  settlementId?: number
  status?: DebtStatus
  debtDateFrom?: string
  debtDateTo?: string
  page: number
  size: number
  sort: string
}
export interface CreateDebt {
  driverId: number
  ownerId: number
  settlementId?: number
  amount: number
  description: string
  debtDate: string
}
export interface CreatePayment {
  amount: number
  paymentDate: string
  notes?: string | null
}
export type DebtPage = SpringPage<Debt>
