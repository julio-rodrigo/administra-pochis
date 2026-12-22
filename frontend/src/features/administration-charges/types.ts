import type { SpringPage } from '../assignments/types/assignment.types'

export interface AdministrationChargeSettlement {
  settlementId: number
  pochiAssignmentIds: number[]
  shifts: string
  expectedAmount: number
  acceptedAmount: number
  settledAt: string
}

export interface AdministrationCharge {
  id: number
  pochiId: number
  pochiIdentifier: string
  chargeDate: string
  administrationFeeRuleId: number
  globalRule: boolean
  shiftCount: number
  suggestedAmount: number
  amount: number
  adjusted: boolean
  note: string | null
  createdById: number | null
  createdByName: string | null
  createdAt: string
  settlements: AdministrationChargeSettlement[]
}

export interface AdministrationChargeCreate {
  pochiId: number
  chargeDate: string
  amount?: number
  note?: string
}

export const chargePreviewReasons = [
  'CHARGE_ALREADY_EXISTS', 'WEEK_CLOSED', 'POCHI_DAILY_STATUS', 'NO_ASSIGNMENTS',
  'INVALID_ASSIGNMENTS', 'SETTLEMENT_MISSING', 'SETTLEMENT_ALREADY_LINKED',
  'RULE_NOT_FOUND', 'RULE_OVERLAP', 'NON_POSITIVE_SUGGESTED_AMOUNT',
] as const

export type AdministrationChargePreviewReason = (typeof chargePreviewReasons)[number]

export interface AdministrationChargePreview {
  pochiId: number
  chargeDate: string
  shiftCount: 1 | 2 | null
  ruleId: number | null
  suggestedAmount: number | null
  available: boolean
  reason: AdministrationChargePreviewReason | null
}

export interface AdministrationChargeFilters {
  pochiId?: number
  chargeDate?: string
  chargeDateFrom?: string
  chargeDateTo?: string
  createdById?: number
  adjusted?: boolean
  page?: number
  size?: number
  sort?: string
}

export type AdministrationChargePage = SpringPage<AdministrationCharge>
