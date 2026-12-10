import { useQuery } from '@tanstack/react-query'
import { getAssignment } from '../api/assignments.api'
import { assignmentKeys } from '../utils/queryKeys'

export function useAssignment(id: number) {
  return useQuery({
    queryKey: assignmentKeys.detail(id),
    queryFn: () => getAssignment(id),
    enabled: Number.isInteger(id) && id > 0,
  })
}
