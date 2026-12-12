import { z } from 'zod'

const dateSchema = z.iso.date({ error: 'Ingresa una fecha válida (AAAA-MM-DD).' })
const idSchema = z.number({ error: 'Selecciona un Pochi válido.' })
  .int('Selecciona un Pochi válido.')
  .positive('Selecciona un Pochi válido.')
const shiftCountSchema = z.union([z.literal(1), z.literal(2)], { error: 'Selecciona uno o dos turnos.' })
const amountSchema = z.string({ error: 'Ingresa un importe válido.' })
  .regex(/^\d{1,8}(?:\.\d{1,2})?$/, 'Usa hasta 8 dígitos enteros y 2 decimales.')
  .transform(Number)
  .pipe(z.number().positive('El importe debe ser mayor que cero.'))

export const createSettlementRuleFormSchema = z.object({
  scope: z.enum(['GENERAL', 'SPECIFIC'], { error: 'Selecciona el tipo de regla.' }),
  pochiId: idSchema.nullable(),
  shiftCount: shiftCountSchema,
  amount: amountSchema,
  validFrom: dateSchema,
  validTo: z.union([dateSchema, z.literal('')]).transform((value) => value || null),
}).superRefine((values, ctx) => {
  if ((values.scope === 'GENERAL' && values.pochiId !== null)
    || (values.scope === 'SPECIFIC' && values.pochiId === null)) {
    ctx.addIssue({
      code: 'custom',
      path: ['pochiId'],
      message: values.scope === 'GENERAL' ? 'Una regla general no debe tener Pochi.' : 'Selecciona un Pochi.',
    })
  }
  if (values.validTo && values.validTo < values.validFrom) {
    ctx.addIssue({
      code: 'custom',
      path: ['validTo'],
      message: 'La fecha final no puede ser anterior a la inicial.',
    })
  }
}).transform(({ pochiId, shiftCount, amount, validFrom, validTo }) => ({
  pochiId, shiftCount, amount, validFrom, validTo,
}))

export function createSettlementRuleValidToSchema(validFrom: string) {
  const start = dateSchema.parse(validFrom)
  return z.object({
    validTo: dateSchema,
  }).refine((values) => values.validTo >= start, {
    path: ['validTo'],
    message: 'La fecha final no puede ser anterior a la inicial.',
  })
}

export const settlementRuleFiltersSchema = z.object({
  pochiId: idSchema.optional(),
  shiftCount: shiftCountSchema.optional(),
  validOn: dateSchema.optional(),
  page: z.number().int().nonnegative().optional(),
  size: z.number().int().positive().optional(),
  sort: z.string().optional(),
})

export type SettlementRuleFormInput = z.input<typeof createSettlementRuleFormSchema>
export type SettlementRuleFormOutput = z.output<typeof createSettlementRuleFormSchema>
