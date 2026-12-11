import { api } from '../../../services/api'
import { ensureCsrfToken } from '../../auth/api/csrf'
import { getAssignments } from '../../assignments/api/assignments.api'
import type { AssignmentResponse } from '../../assignments/types/assignment.types'
import { settlementFiltersSchema, settlementRuleResolveSchema } from '../schemas/settlement.schema'
import type {
  SettlementAvailability,
  SettlementAvailabilityParams,
  SettlementCreateRequest,
  SettlementFilters,
  SettlementPage,
  SettlementResponse,
  SettlementRuleResolveParams,
  SettlementRuleResponse,
  SettlementUpdateRequest,
} from '../types/settlement.types'

const endpoint = '/api/settlements'
const availabilityPageSize = 20

export async function getSettlements(filters: SettlementFilters = {}) {
  const params = settlementFiltersSchema.parse(filters)
  const response = await api.get<SettlementPage>(endpoint, { params })
  return response.data
}

export async function getSettlement(id: number) {
  const response = await api.get<SettlementResponse>(`${endpoint}/${id}`)
  return response.data
}

export async function getSettlementRule(params: SettlementRuleResolveParams) {
  const validated = settlementRuleResolveSchema.parse(params)
  const response = await api.get<SettlementRuleResponse>('/api/settlement-rules/resolve', { params: validated })
  return response.data
}

export async function createSettlement(request: SettlementCreateRequest) {
  await ensureCsrfToken()
  const response = await api.post<SettlementResponse>(endpoint, request)
  return response.data
}

export async function updateSettlement(id: number, request: SettlementUpdateRequest) {
  await ensureCsrfToken()
  const response = await api.put<SettlementResponse>(`${endpoint}/${id}`, request)
  return response.data
}

export async function deleteSettlement(id: number) {
  await ensureCsrfToken()
  await api.delete<void>(`${endpoint}/${id}`)
}

async function getAllSettlementPages(filters: SettlementFilters) {
  const records: SettlementResponse[] = []
  let pageNumber = 0

  while (true) {
    const page = await getSettlements({
      ...filters,
      page: pageNumber,
      size: availabilityPageSize,
      sort: 'workDate,desc',
    })
    records.push(...page.content)
    if (page.last || page.number + 1 >= page.totalPages) return records
    pageNumber = page.number + 1
  }
}

async function getAllAssignmentPages(params: SettlementAvailabilityParams) {
  const records: AssignmentResponse[] = []
  let pageNumber = 0

  while (true) {
    const page = await getAssignments({
      assignmentDate: params.workDate,
      pochiId: params.pochiId,
      driverId: params.driverId,
      page: pageNumber,
      size: availabilityPageSize,
    })
    records.push(...page.content)
    if (page.last || page.number + 1 >= page.totalPages) return records
    pageNumber = page.number + 1
  }
}

export async function getSettlementAvailability(
  params: SettlementAvailabilityParams,
): Promise<SettlementAvailability> {
  const [assignments, settlements] = await Promise.all([
    getAllAssignmentPages(params),
    getAllSettlementPages({
      workDate: params.workDate,
      pochiId: params.pochiId,
      driverId: params.driverId,
    }),
  ])
  const settledAssignmentIds = [...new Set(
    settlements.flatMap((settlement) => settlement.pochiAssignments.map((assignment) => assignment.id)),
  )]

  return { assignments, settlements, settledAssignmentIds }
}

