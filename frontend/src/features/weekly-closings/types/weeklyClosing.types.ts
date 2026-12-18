export type WeeklyClosingStatus = 'OPEN' | 'ADMIN_CLOSED' | 'OWNER_CLOSED'
export type UnresolvedReason = 'MISSING_ACTIVITY' | 'MISSING_SETTLEMENT'

export interface UnresolvedDay {
  pochiId: number
  date: string
  reason: UnresolvedReason
}

export interface Reopen {
  id: number
  weeklyClosingId: number
  reopenedById: number
  reopenedByName: string | null
  reopenedAt: string
  reason: string
}

export interface WeeklyClosing {
  id: number
  ownerId: number
  ownerName: string | null
  weekYear: number
  weekNumber: number
  weekStart: string
  weekEnd: string
  status: WeeklyClosingStatus
  closingComment: string | null
  adminClosedById: number | null
  adminClosedAt: string | null
  ownerClosedById: number | null
  ownerClosedAt: string | null
  createdAt: string
  pochiIds: number[]
  reopens: Reopen[] | null
  unresolvedDays: UnresolvedDay[]
  resolvedDayCount: number
  totalDayCount: number
  complete: boolean
}

export interface ClosingFilters {
  ownerId?: number
  weekYear?: number
  weekNumber?: number
  status?: WeeklyClosingStatus
}

export interface CreateClosing {
  ownerId: number
  weekYear: number
  weekNumber: number
}
