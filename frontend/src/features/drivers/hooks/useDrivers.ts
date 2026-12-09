import { useQuery } from '@tanstack/react-query'
import { getDrivers } from '../api/drivers.api'
import { driverKeys } from '../utils/queryKeys'

export function useDrivers() {
  return useQuery({
    queryKey: driverKeys.list(),
    queryFn: getDrivers,
  })
}
