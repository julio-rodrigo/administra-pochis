import type { BloodType, DriverStatus } from '../types/driver.types'

export const bloodTypeLabels: Record<BloodType, string> = {
  A_POSITIVE: 'A+',
  A_NEGATIVE: 'A-',
  B_POSITIVE: 'B+',
  B_NEGATIVE: 'B-',
  AB_POSITIVE: 'AB+',
  AB_NEGATIVE: 'AB-',
  O_POSITIVE: 'O+',
  O_NEGATIVE: 'O-',
}

export function driverStatusLabel(status: DriverStatus) {
  return status === 'ACTIVE' ? 'Activo' : 'Inactivo'
}
