import { z } from 'zod'
import { bloodTypes, driverStatuses } from '../types/driver.types'

const nameSchema = (label: string) => z
  .string()
  .trim()
  .min(1, `${label} es obligatorio.`)
  .max(40, `${label} no puede superar 40 caracteres.`)

const optionalLastNameSchema = z
  .union([
    z.string()
      .trim()
      .max(40, 'El segundo apellido no puede superar 40 caracteres.')
      .transform((value) => value || null),
    z.null(),
  ])

const bloodTypeSchema = z.enum(bloodTypes, {
  error: 'Selecciona un tipo de sangre.',
})

export const createDriverSchema = z.object({
  firstName: nameSchema('El nombre'),
  firstLastName: nameSchema('El primer apellido'),
  secondLastName: optionalLastNameSchema,
  curp: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{18}$/, 'La CURP debe contener exactamente 18 caracteres alfanuméricos.'),
  bloodType: bloodTypeSchema,
})

export const updateDriverSchema = z.object({
  firstName: nameSchema('El nombre'),
  firstLastName: nameSchema('El primer apellido'),
  secondLastName: optionalLastNameSchema,
  bloodType: bloodTypeSchema,
  employmentStatus: z.enum(driverStatuses),
})

export type CreateDriverFormInput = z.input<typeof createDriverSchema>
export type CreateDriverFormOutput = z.output<typeof createDriverSchema>
