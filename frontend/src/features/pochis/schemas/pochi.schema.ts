import { z } from 'zod'

const economicNumberSchema = z
  .string()
  .trim()
  .min(1, 'El número económico es obligatorio.')
  .toUpperCase()
  .max(10, 'El número económico no puede superar 10 caracteres.')

const licensePlateSchema = z
  .string()
  .trim()
  .toUpperCase()
  .max(10, 'La placa no puede superar 10 caracteres.')
  .transform((value) => value || null)

const ownerIdSchema = z
  .number()
  .int('El propietario es obligatorio.')
  .positive('Selecciona un propietario válido.')

export const createPochiSchema = z.object({
  economicNumber: economicNumberSchema,
  licensePlate: licensePlateSchema.nullable().optional(),
  unionName: z.literal('UNTRAC'),
  ownerId: ownerIdSchema,
})

export const updatePochiSchema = z.object({
  economicNumber: economicNumberSchema,
  licensePlate: licensePlateSchema.nullable().optional(),
  ownerId: ownerIdSchema,
})

export type CreatePochiFormValues = z.infer<typeof createPochiSchema>
export type UpdatePochiFormValues = z.infer<typeof updatePochiSchema>
