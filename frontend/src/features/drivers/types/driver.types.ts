export const driverStatuses = ['ACTIVE', 'INACTIVE'] as const
export type DriverStatus = (typeof driverStatuses)[number]

export const bloodTypes = [
  'A_POSITIVE',
  'A_NEGATIVE',
  'B_POSITIVE',
  'B_NEGATIVE',
  'AB_POSITIVE',
  'AB_NEGATIVE',
  'O_POSITIVE',
  'O_NEGATIVE',
] as const
export type BloodType = (typeof bloodTypes)[number]

export interface DriverResponse {
  id: number
  firstName: string
  firstLastName: string
  secondLastName: string | null
  fullName: string
  curp: string
  bloodType: BloodType
  employmentStatus: DriverStatus
  createdAt: string
  updatedAt: string
}

export interface DriverCreateRequest {
  firstName: string
  firstLastName: string
  secondLastName?: string | null
  curp: string
  bloodType: BloodType
}

export interface DriverUpdateRequest {
  firstName: string
  firstLastName: string
  secondLastName: string | null
  bloodType: BloodType
  employmentStatus: DriverStatus
}
