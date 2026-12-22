export interface AdministrationFeeRule {
  id: number
  pochiId: number | null
  pochiIdentifier: string | null
  oneShiftAmount: number
  twoShiftsAmount: number
  validFrom: string
  validTo: string | null
  active: boolean
  global: boolean
  createdAt: string
  updatedAt: string
}

export interface AdministrationFeeRuleCreate {
  pochiId: number | null
  oneShiftAmount: number
  twoShiftsAmount: number
  validFrom: string
  validTo: string | null
}

export interface AdministrationFeeRuleUpdate {
  oneShiftAmount: number
  twoShiftsAmount: number
  validFrom: string
  validTo: string | null
  active: boolean
}

export interface AdministrationFeeRuleFilters {
  pochiId?: number
  global?: boolean
  active?: boolean
  validOn?: string
}
