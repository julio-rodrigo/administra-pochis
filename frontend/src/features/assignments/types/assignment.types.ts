export const assignmentShifts = ['MORNING', 'AFTERNOON'] as const
export const assignmentCreateShifts = ['MORNING', 'AFTERNOON', 'FULL_DAY'] as const

export type AssignmentShift = (typeof assignmentShifts)[number]
export type AssignmentCreateShift = (typeof assignmentCreateShifts)[number]

export interface AssignmentResponse {
  id: number
  assignmentDate: string
  shift: string
  pochiId: number
  pochiIdentifier: string
  driverId: number
  driverName: string
  notes: string | null
  createdAt: string
  updatedAt: string
  createdById: number | null
  createdByName: string | null
  updatedById: number | null
  updatedByName: string | null
}

export interface AssignmentCreateRequest {
  assignmentDate: string
  pochiId: number
  driverId: number
  shift: AssignmentCreateShift
  notes?: string | null
}

export interface AssignmentUpdateRequest {
  assignmentDate: string
  pochiId: number
  driverId: number
  shift: AssignmentShift
  notes?: string | null
}

export interface AssignmentFilters {
  assignmentDate?: string
  startDate?: string
  endDate?: string
  driverId?: number
  pochiId?: number
  shift?: AssignmentShift
  page?: number
  size?: number
  sort?: string
}

export interface SpringPage<T> {
  content: T[]
  number: number
  size: number
  totalElements: number
  totalPages: number
  numberOfElements: number
  first: boolean
  last: boolean
  empty: boolean
  pageable: {
    pageNumber: number
    pageSize: number
    offset: number
    paged: boolean
    unpaged: boolean
    sort: SpringSort
  }
  sort: SpringSort
}

export interface SpringSort {
  empty: boolean
  sorted: boolean
  unsorted: boolean
}

export type AssignmentPage = SpringPage<AssignmentResponse>
