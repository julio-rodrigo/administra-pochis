import { z } from 'zod'
import { assignmentCreateShifts, assignmentShifts } from '../types/assignment.types'

const dateSchema = z.iso.date({ error: 'Ingresa una fecha válida (AAAA-MM-DD).' })
const idSchema = z.number({ error: 'Selecciona una opción válida.' })
  .int('Selecciona una opción válida.')
  .positive('Selecciona una opción válida.')
const notesSchema = z.string().max(500, 'Las notas no pueden superar 500 caracteres.').nullable().optional()

const commonFields = {
  assignmentDate: dateSchema,
  pochiId: idSchema,
  driverId: idSchema,
  notes: notesSchema,
}

export const createAssignmentSchema = z.object({
  ...commonFields,
  shift: z.enum(assignmentCreateShifts, { error: 'Selecciona un turno.' }),
})

export const updateAssignmentSchema = z.object({
  ...commonFields,
  shift: z.enum(assignmentShifts, { error: 'Selecciona un turno.' }),
})

export const assignmentFiltersSchema = z.object({
  assignmentDate: dateSchema.optional(),
  startDate: dateSchema.optional(),
  endDate: dateSchema.optional(),
  driverId: idSchema.optional(),
  pochiId: idSchema.optional(),
  shift: z.enum(assignmentShifts).optional(),
  page: z.number().int().nonnegative().optional(),
  size: z.number().int().positive().optional(),
  sort: z.string().optional(),
}).superRefine((filters, ctx) => {
  if (filters.assignmentDate && (filters.startDate || filters.endDate)) {
    ctx.addIssue({
      code: 'custom',
      path: ['assignmentDate'],
      message: 'La fecha exacta no se puede combinar con un rango.',
    })
  }
  if (filters.startDate && filters.endDate && filters.endDate < filters.startDate) {
    ctx.addIssue({
      code: 'custom',
      path: ['endDate'],
      message: 'La fecha final no puede ser anterior a la inicial.',
    })
  }
})

export type CreateAssignmentFormValues = z.infer<typeof createAssignmentSchema>
export type UpdateAssignmentFormValues = z.infer<typeof updateAssignmentSchema>
