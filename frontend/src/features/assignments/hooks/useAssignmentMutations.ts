import { useMutation, useQueryClient } from '@tanstack/react-query'
import { authKeys } from '../../auth/utils/queryKeys'
import { closingKeys } from '../../weekly-closings/hooks/useWeeklyClosings'
import { createAssignment, deleteAssignment, updateAssignment } from '../api/assignments.api'
import type { AssignmentCreateRequest, AssignmentUpdateRequest } from '../types/assignment.types'
import { assignmentKeys } from '../utils/queryKeys'

function currentSessionQuery(queryClient: ReturnType<typeof useQueryClient>) {
  return queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
}

export function useCreateAssignment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (request: AssignmentCreateRequest) => createAssignment(request),
    onMutate: () => currentSessionQuery(queryClient),
    onSuccess: async (_assignments, _request, session) => {
      if (session !== currentSessionQuery(queryClient)) return
      await queryClient.invalidateQueries({ queryKey: assignmentKeys.lists() })
      if (session === currentSessionQuery(queryClient)) await queryClient.invalidateQueries({ queryKey: closingKeys.all })
    },
  })
}

export function useUpdateAssignment(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: assignmentKeys.mutation(id),
    mutationFn: (request: AssignmentUpdateRequest) => updateAssignment(id, request),
    onMutate: () => currentSessionQuery(queryClient),
    onSuccess: async (assignment, _request, session) => {
      if (session !== currentSessionQuery(queryClient)) return
      queryClient.setQueryData(assignmentKeys.detail(id), assignment)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: assignmentKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: assignmentKeys.detail(id), exact: true }),
        queryClient.invalidateQueries({ queryKey: closingKeys.all }),
      ])
    },
  })
}

export function useDeleteAssignment(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: assignmentKeys.mutation(id),
    mutationFn: () => deleteAssignment(id),
    onMutate: () => currentSessionQuery(queryClient),
    onSuccess: async (_data, _variables, session) => {
      if (session !== currentSessionQuery(queryClient)) return
      await queryClient.cancelQueries({ queryKey: assignmentKeys.detail(id), exact: true })
      if (session !== currentSessionQuery(queryClient)) return
      queryClient.removeQueries({ queryKey: assignmentKeys.detail(id), exact: true })
      await queryClient.invalidateQueries({ queryKey: assignmentKeys.lists() })
      if (session === currentSessionQuery(queryClient)) await queryClient.invalidateQueries({ queryKey: closingKeys.all })
    },
  })
}
