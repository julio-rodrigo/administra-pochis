import { useQuery } from '@tanstack/react-query'
import { getDriver } from '../api/drivers.api'
import { driverKeys } from '../utils/queryKeys'

export function useDriver(id: number) {
  return useQuery({
    queryKey: driverKeys.detail(id),
    queryFn: () => getDriver(id),
    enabled: Number.isInteger(id) && id > 0,
  })
}
