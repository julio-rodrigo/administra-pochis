import { z } from 'zod'
import { settlementDateSchema } from '../settlements/schemas/settlement.schema'
import { amountToMinorUnits } from '../settlements/utils/settlementMoney'

const id = z.string().regex(/^[1-9]\d*$/, 'Selecciona una opción válida.')
  .refine((value) => Number.isSafeInteger(Number(value)), 'Selecciona una opción válida.')
const money = z.string().regex(/^\d{1,8}(?:\.\d{1,2})?$/, 'Usa hasta 8 dígitos enteros y 2 decimales.')
  .refine((value) => Number(value) > 0, 'El importe debe ser mayor que cero.')
const text = z.string().trim().min(1, 'Este campo es obligatorio.').max(500, 'Máximo 500 caracteres.')

export const debtSchema = z.object({
  driverId: id,
  ownerId: id,
  settlementId: z.union([z.literal(''), id]),
  amount: money,
  description: text,
  debtDate: settlementDateSchema,
})
export type DebtFormValues = z.input<typeof debtSchema>

export function paymentSchema(balance: number) {
  return z.object({
    amount: money.refine((value) => {
      if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(value)) return false
      return amountToMinorUnits(value) <= amountToMinorUnits(balance)
    }, 'El pago no puede superar el saldo cobrable.'),
    paymentDate: settlementDateSchema,
    notes: z.string().max(500, 'Máximo 500 caracteres.'),
  })
}
export const cancelSchema = z.object({ cancellationReason: text })
