import type { SpringPage } from '../../assignments/types/assignment.types'

export const dailyStatusTypes = ['DAY_OFF', 'UNION_REST', 'NOT_WORKED'] as const
export type DailyStatusType = (typeof dailyStatusTypes)[number]

export interface DailyStatusResponse {
  id: number
  pochiId: number
  pochiIdentifier: string
  statusDate: string
  status: DailyStatusType
  comment: string | null
  createdBy: number
  createdAt: string
  updatedBy: number | null
  updatedAt: string | null
}

export interface DailyStatusUpdateRequest {
  statusDate: string
  status: DailyStatusType
  comment?: string | null
}

export interface DailyStatusCreateRequest extends DailyStatusUpdateRequest {
  pochiId: number
}

export interface DailyStatusFilters {
  pochiId?: number
  status?: DailyStatusType
  statusDate?: string
  dateFrom?: string
  dateTo?: string
  page?: number
  size?: number
  sort?: string
}

export type DailyStatusPage = SpringPage<DailyStatusResponse>
