import { useMutation, useQueryClient } from '@tanstack/react-query'
import { authKeys } from '../../auth/utils/queryKeys'
import {
  activateDriver,
  createDriver,
  deactivateDriver,
  deleteDriver,
  restoreDriver,
  updateDriver,
} from '../api/drivers.api'
import type {
  DriverCreateRequest,
  DriverResponse,
  DriverUpdateRequest,
} from '../types/driver.types'
import { driverKeys } from '../utils/queryKeys'

function currentSessionQuery(queryClient: ReturnType<typeof useQueryClient>) {
  return queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
}

function useDriverMutation<TData, TVariables>(
  id: number,
  mutationFn: (variables: TVariables) => Promise<TData>,
  onSuccess: (data: TData, queryClient: ReturnType<typeof useQueryClient>) => Promise<void> | void,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationKey: driverKeys.mutation(id),
    mutationFn,
    onMutate: () => currentSessionQuery(queryClient),
    onSuccess: async (data, _variables, sessionQuery) => {
      if (sessionQuery !== currentSessionQuery(queryClient)) return
      await onSuccess(data, queryClient)
    },
  })
}

export function useCreateDriver() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (request: DriverCreateRequest) => createDriver(request),
    onMutate: () => currentSessionQuery(queryClient),
    onSuccess: async (driver: DriverResponse, _request, sessionQuery) => {
      if (sessionQuery !== currentSessionQuery(queryClient)) return
      queryClient.setQueryData(driverKeys.detail(driver.id), driver)
      await queryClient.invalidateQueries({ queryKey: driverKeys.list() })
    },
  })
}

export function useUpdateDriver(id: number) {
  return useDriverMutation(
    id,
    (request: DriverUpdateRequest) => updateDriver(id, request),
    async (driver, queryClient) => {
      queryClient.setQueryData(driverKeys.detail(driver.id), driver)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: driverKeys.list() }),
        queryClient.invalidateQueries({ queryKey: driverKeys.detail(driver.id) }),
      ])
    },
  )
}

function useDriverStatusMutation(id: number, mutateStatus: (id: number) => Promise<DriverResponse>) {
  return useDriverMutation(
    id,
    () => mutateStatus(id),
    async (driver, queryClient) => {
      queryClient.setQueryData(driverKeys.detail(driver.id), driver)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: driverKeys.list() }),
        queryClient.invalidateQueries({ queryKey: driverKeys.detail(driver.id) }),
      ])
    },
  )
}

export function useActivateDriver(id: number) {
  return useDriverStatusMutation(id, activateDriver)
}

export function useDeactivateDriver(id: number) {
  return useDriverStatusMutation(id, deactivateDriver)
}

export function useDeleteDriver(id: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationKey: driverKeys.mutation(id),
    mutationFn: () => deleteDriver(id),
    onMutate: () => currentSessionQuery(queryClient),
    onSuccess: async (_data, _variables, sessionQuery) => {
      if (sessionQuery !== currentSessionQuery(queryClient)) return
      queryClient.removeQueries({ queryKey: driverKeys.detail(id), exact: true })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: driverKeys.list() }),
        queryClient.invalidateQueries({ queryKey: driverKeys.deleted() }),
      ])
    },
  })
}

export function useRestoreDriver(id: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationKey: driverKeys.mutation(id),
    mutationFn: () => restoreDriver(id),
    onMutate: () => currentSessionQuery(queryClient),
    onSuccess: async (driver: DriverResponse, _variables, sessionQuery) => {
      if (sessionQuery !== currentSessionQuery(queryClient)) return
      queryClient.setQueryData(driverKeys.detail(driver.id), driver)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: driverKeys.list() }),
        queryClient.invalidateQueries({ queryKey: driverKeys.deleted() }),
        queryClient.invalidateQueries({ queryKey: driverKeys.detail(driver.id) }),
      ])
    },
  })
}
