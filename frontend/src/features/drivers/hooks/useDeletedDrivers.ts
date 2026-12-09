import { useQuery } from '@tanstack/react-query'
import { getDeletedDrivers } from '../api/drivers.api'
import { driverKeys } from '../utils/queryKeys'

export function useDeletedDrivers() {
  return useQuery({
    queryKey: driverKeys.deleted(),
    queryFn: getDeletedDrivers,
  })
}
