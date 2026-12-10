import { useQuery } from '@tanstack/react-query'
import { getAssignments } from '../api/assignments.api'
import type { AssignmentFilters } from '../types/assignment.types'
import { assignmentKeys } from '../utils/queryKeys'

export function useAssignments(filters: AssignmentFilters = {}) {
  return useQuery({
    queryKey: assignmentKeys.list(filters),
    queryFn: () => getAssignments(filters),
  })
}
