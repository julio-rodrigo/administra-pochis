import { z } from 'zod'

const date = z.iso.date({ error: 'Ingresa una fecha válida.' })
const money = z.string().regex(/^\d{1,8}(?:\.\d{1,2})?$/, 'Usa hasta 8 dígitos enteros y 2 decimales.')
const id = z.number().int().positive().safe()

export const ruleFormSchema = z.object({
  pochiId: z.union([z.literal(''), z.string().regex(/^[1-9]\d*$/)]).refine((value) => !value || Number.isSafeInteger(Number(value)), 'Selecciona un Pochi válido.'),
  oneShiftAmount: money, twoShiftsAmount: money,
  validFrom: date, validTo: z.union([z.literal(''), date]),
  active: z.boolean(),
}).superRefine((value, ctx) => {
  if (value.validTo && value.validTo < value.validFrom) ctx.addIssue({ code: 'custom', path: ['validTo'], message: 'La fecha final no puede ser anterior a la inicial.' })
  if (Number(value.twoShiftsAmount) < Number(value.oneShiftAmount)) ctx.addIssue({ code: 'custom', path: ['twoShiftsAmount'], message: 'El importe de dos turnos debe ser al menos el de un turno.' })
})

export const ruleFiltersSchema = z.object({
  pochiId: id.optional(), global: z.boolean().optional(), active: z.boolean().optional(), validOn: date.optional(),
}).refine((value) => !(value.global === true && value.pochiId), 'No combines un Pochi con el ámbito global.')
