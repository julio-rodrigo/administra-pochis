import { z } from 'zod'
import { chargePreviewReasons } from './types'

const date = z.iso.date({ error: 'Ingresa una fecha válida.' })
const id = z.number().int().positive().safe()
const money = z.string().regex(/^\d{1,8}(?:\.\d{1,2})?$/, 'Usa hasta 8 dígitos enteros y 2 decimales.')

export const chargeFormSchema = z.object({
  pochiId: z.string().regex(/^[1-9]\d*$/, 'Selecciona un Pochi.').transform(Number).pipe(id),
  chargeDate: date,
  amount: z.union([z.literal(''), money]).refine((value) => !value || Number(value) > 0, 'El importe debe ser mayor que cero.'),
  note: z.string().trim().max(500, 'Máximo 500 caracteres.'),
})

export const chargeSelectionSchema = chargeFormSchema.pick({ pochiId: true, chargeDate: true })

export const chargePreviewSchema = z.object({
  pochiId: id,
  chargeDate: date,
  shiftCount: z.union([z.literal(1), z.literal(2)]).nullable(),
  ruleId: id.nullable(),
  suggestedAmount: z.number().finite().nullable(),
  available: z.boolean(),
  reason: z.enum(chargePreviewReasons).nullable(),
}).superRefine((value, context) => {
  if (value.available && (value.shiftCount === null || value.ruleId === null
    || value.suggestedAmount === null || value.suggestedAmount <= 0 || value.reason !== null)) {
    context.addIssue({ code: 'custom', message: 'La previsualización disponible está incompleta.' })
  }
  if (!value.available && value.reason === null) {
    context.addIssue({ code: 'custom', message: 'La previsualización no indica el motivo de indisponibilidad.' })
  }
})

export const chargeFiltersSchema = z.object({
  pochiId: id.optional(), createdById: id.optional(), chargeDate: date.optional(),
  chargeDateFrom: date.optional(), chargeDateTo: date.optional(), adjusted: z.boolean().optional(),
  page: z.number().int().nonnegative().safe().optional(), size: z.number().int().positive().safe().optional(), sort: z.string().optional(),
}).refine((v) => !(v.chargeDate && (v.chargeDateFrom || v.chargeDateTo)), 'No combines fecha exacta con un rango.')
  .refine((v) => !v.chargeDateFrom || !v.chargeDateTo || v.chargeDateFrom <= v.chargeDateTo, 'El final del rango no puede ser anterior al inicio.')
