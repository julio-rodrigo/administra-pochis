import { z } from 'zod'
import { dailyStatusTypes } from '../types/dailyStatus.types'

const date = z.iso.date({ error: 'Ingresa una fecha válida (AAAA-MM-DD).' })
const id = z.number({ error: 'Selecciona un Pochi.' }).int().positive('Selecciona un Pochi.')
const fields = {
  statusDate: date,
  status: z.enum(dailyStatusTypes, { error: 'Selecciona un estado.' }),
  comment: z.string().max(500, 'El comentario no puede superar 500 caracteres.').trim(),
}

function requireComment(value: { status: string; comment: string }, ctx: z.RefinementCtx) {
  if (value.status === 'NOT_WORKED' && !value.comment) {
    ctx.addIssue({ code: 'custom', path: ['comment'], message: 'Indica el motivo por el que el Pochi no trabajó.' })
  }
}

export const createDailyStatusSchema = z.object({ pochiId: id, ...fields }).superRefine(requireComment)
export const updateDailyStatusSchema = z.object(fields).superRefine(requireComment)

export const dailyStatusFiltersSchema = z.object({
  pochiId: id.optional(),
  status: z.enum(dailyStatusTypes).optional(),
  statusDate: date.optional(),
  dateFrom: date.optional(),
  dateTo: date.optional(),
  page: z.number().int().nonnegative().optional(),
  size: z.number().int().positive().optional(),
  sort: z.string().optional(),
}).superRefine((filters, ctx) => {
  if (filters.statusDate && (filters.dateFrom || filters.dateTo)) {
    ctx.addIssue({ code: 'custom', path: ['statusDate'], message: 'La fecha exacta no se puede combinar con un rango.' })
  }
  if (filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo) {
    ctx.addIssue({ code: 'custom', path: ['dateTo'], message: 'La fecha final no puede ser anterior a la inicial.' })
  }
})
