import { api } from '../../../services/api'
import { ensureCsrfToken } from '../../auth/api/csrf'
import { assignmentFiltersSchema } from '../schemas/assignment.schema'
import type {
  AssignmentCreateRequest,
  AssignmentFilters,
  AssignmentPage,
  AssignmentResponse,
  AssignmentUpdateRequest,
} from '../types/assignment.types'

const endpoint = '/api/pochi-assignments'

export async function getAssignments(filters: AssignmentFilters = {}) {
  const params = assignmentFiltersSchema.parse(filters)
  const response = await api.get<AssignmentPage>(endpoint, { params })
  return response.data
}

export async function getAssignment(id: number) {
  const response = await api.get<AssignmentResponse>(`${endpoint}/${id}`)
  return response.data
}

export async function createAssignment(request: AssignmentCreateRequest) {
  await ensureCsrfToken()
  const response = await api.post<AssignmentResponse[]>(endpoint, request)
  return response.data
}

export async function updateAssignment(id: number, request: AssignmentUpdateRequest) {
  await ensureCsrfToken()
  const response = await api.put<AssignmentResponse>(`${endpoint}/${id}`, request)
  return response.data
}

export async function deleteAssignment(id: number) {
  await ensureCsrfToken()
  await api.delete<void>(`${endpoint}/${id}`)
}
