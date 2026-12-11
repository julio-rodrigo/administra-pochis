import type { AssignmentResponse, SpringPage } from '../../assignments/types/assignment.types'

export interface SettlementResponse {
  id: number
  driverId: number
  driverName: string
  pochiId: number
  pochiIdentifier: string
  workDate: string
  expectedAmount: number
  acceptedAmount: number
  adjustmentReason: string | null
  notes: string | null
  pochiAssignments: AssignmentResponse[]
  createdById: number | null
  createdByName: string | null
  modifiedById: number | null
  modifiedByName: string | null
  createdAt: string
  updatedAt: string
}

export type SettlementPage = SpringPage<SettlementResponse>

export interface SettlementCreateRequest {
  pochiAssignmentIds: number[]
  acceptedAmount: number
  adjustmentReason?: string | null
  notes?: string | null
}

export interface SettlementUpdateRequest {
  acceptedAmount: number
  adjustmentReason?: string | null
  notes?: string | null
}

export interface SettlementFilters {
  driverId?: number
  pochiId?: number
  workDate?: string
  workDateFrom?: string
  workDateTo?: string
  page?: number
  size?: number
  sort?: string
}

export interface SettlementRuleResponse {
  id: number
  pochiId: number | null
  pochiEconomicNumber: string | null
  shiftCount: number
  amount: number
  validFrom: string
  validTo: string | null
  createdAt: string
  updatedAt: string
}

export interface SettlementRuleResolveParams {
  pochiId: number
  shiftCount: 1 | 2
  date: string
}

export interface SettlementAvailability {
  assignments: AssignmentResponse[]
  settlements: SettlementResponse[]
  settledAssignmentIds: number[]
}

export interface SettlementAvailabilityParams {
  workDate: string
  pochiId: number
  driverId: number
}
