import { z } from 'zod'
import { amountToMinorUnits } from '../utils/settlementMoney'

export const settlementDateSchema = z.iso.date({ error: 'Ingresa una fecha válida (AAAA-MM-DD).' })
const idSchema = z.number({ error: 'Selecciona una opción válida.' })
  .int('Selecciona una opción válida.')
  .positive('Selecciona una opción válida.')
export const acceptedAmountSchema = z.string({ error: 'Ingresa un importe válido.' })
  .regex(/^\d{1,8}(?:\.\d{1,2})?$/, 'Usa hasta 8 dígitos enteros y 2 decimales.')
  .transform(Number)
const optionalTextSchema = z.string().max(500, 'El texto no puede superar 500 caracteres.')

export function createSettlementFormSchema(expectedAmount?: number) {
  return z.object({
    acceptedAmount: acceptedAmountSchema,
    adjustmentReason: optionalTextSchema,
    notes: optionalTextSchema,
  }).superRefine((values, ctx) => {
    if (expectedAmount !== undefined
      && amountToMinorUnits(values.acceptedAmount) !== amountToMinorUnits(expectedAmount)
      && !values.adjustmentReason.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['adjustmentReason'],
        message: 'Indica el motivo cuando el importe aceptado difiere del esperado.',
      })
    }
  })
}

export const settlementFormSchema = createSettlementFormSchema()

export const settlementFiltersSchema = z.object({
  driverId: idSchema.optional(),
  pochiId: idSchema.optional(),
  workDate: settlementDateSchema.optional(),
  workDateFrom: settlementDateSchema.optional(),
  workDateTo: settlementDateSchema.optional(),
  page: z.number().int().nonnegative().optional(),
  size: z.number().int().positive().optional(),
  sort: z.string().optional(),
}).superRefine((filters, ctx) => {
  if (filters.workDate && (filters.workDateFrom || filters.workDateTo)) {
    ctx.addIssue({
      code: 'custom',
      path: ['workDate'],
      message: 'La fecha exacta no se puede combinar con un rango.',
    })
  }
  if (filters.workDateFrom && filters.workDateTo && filters.workDateTo < filters.workDateFrom) {
    ctx.addIssue({
      code: 'custom',
      path: ['workDateTo'],
      message: 'La fecha final no puede ser anterior a la inicial.',
    })
  }
})

export const settlementRuleResolveSchema = z.object({
  pochiId: idSchema,
  shiftCount: z.union([z.literal(1), z.literal(2)]),
  date: settlementDateSchema,
})

export type SettlementFormInput = z.input<typeof settlementFormSchema>
export type SettlementFormOutput = z.output<typeof settlementFormSchema>
