import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { useEffect, useRef } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Link, useBlocker, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import type { z } from 'zod'
import { Button } from '../../../components/ui/button'
import { Card, CardContent } from '../../../components/ui/card'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog'
import { Input } from '../../../components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../components/ui/select'
import { withReturnTo } from '../../../lib/navigationContext'
import { apiErrorMessage } from '../../../services/apiError'
import { authKeys } from '../../auth/utils/queryKeys'
import type { PochiResponse } from '../../pochis/types/pochi.types'
import { useCreateDailyStatus, useUpdateDailyStatus } from '../hooks/useDailyStatusMutations'
import { createDailyStatusSchema } from '../schemas/dailyStatus.schema'
import { dailyStatusTypes, type DailyStatusResponse } from '../types/dailyStatus.types'
import { dailyStatusLabels } from '../utils/dailyStatusLabels'

type Values = z.infer<typeof createDailyStatusSchema>
const fieldMessages = {
  pochiId: 'Selecciona un Pochi.', statusDate: 'Revisa la fecha.',
  status: 'Selecciona un estado.', comment: 'Revisa el comentario.',
} as const
const statusOptions = dailyStatusTypes.map((value) => ({ value, label: dailyStatusLabels[value] }))

export function DailyStatusForm({ item, pochis, initialPochiId = 0, initialDate = '', returnTo }: Readonly<{
  item?: DailyStatusResponse
  pochis: PochiResponse[]
  initialPochiId?: number
  initialDate?: string
  returnTo: string | null
}>) {
  const client = useQueryClient()
  const navigate = useNavigate()
  const create = useCreateDailyStatus()
  const update = useUpdateDailyStatus(item?.id ?? NaN)
  const submitting = useRef(false)
  const allowNavigation = useRef(false)
  const form = useForm<Values>({
    resolver: zodResolver(createDailyStatusSchema),
    defaultValues: {
      pochiId: item?.pochiId ?? initialPochiId, statusDate: item?.statusDate ?? initialDate,
      status: item?.status, comment: item?.comment ?? '',
    },
  })
  const status = useWatch({ control: form.control, name: 'status' })
  const { errors, isDirty } = form.formState
  const pending = form.formState.isSubmitting || create.isPending || update.isPending
  const blocker = useBlocker(({ currentLocation, nextLocation }) => !allowNavigation.current && isDirty
    && nextLocation.pathname !== '/login'
    && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search))
  const backTo = item ? withReturnTo(`/app/daily-statuses/${item.id}`, returnTo) : returnTo ?? '/app/daily-statuses'
  const pochiOptions = pochis.map((pochi) => ({ value: String(pochi.id), label: `${pochi.economicNumber}${pochi.active ? '' : ' (inactivo)'}` }))

  useEffect(() => {
    if (!isDirty) return
    const preventUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', preventUnload)
    return () => window.removeEventListener('beforeunload', preventUnload)
  }, [isDirty])

  async function save(values: Values) {
    if (submitting.current) return
    submitting.current = true
    form.clearErrors()
    const session = client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
    try {
      const request = { statusDate: values.statusDate, status: values.status, comment: values.comment || null }
      const result = item
        ? await update.mutateAsync(request)
        : await create.mutateAsync({ ...request, pochiId: values.pochiId })
      if (session !== client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      toast.success(item ? 'Estado diario actualizado.' : 'Estado diario creado.')
      allowNavigation.current = true
      void navigate(withReturnTo(`/app/daily-statuses/${result.id}`, returnTo), { replace: true })
    } catch (failure: unknown) {
      if (session !== client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      if (isAxiosError(failure) && failure.response?.status === 400) {
        const data: unknown = failure.response.data
        if (typeof data === 'object' && data !== null && 'errors' in data && typeof data.errors === 'object' && data.errors !== null) {
          for (const field of Object.keys(fieldMessages) as (keyof typeof fieldMessages)[]) {
            if (field in data.errors) {
              const value: unknown = Reflect.get(data.errors, field)
              form.setError(field, { message: typeof value === 'string' && value ? value : fieldMessages[field] })
            }
          }
        }
      }
      const message = apiErrorMessage(failure)
      if (message) { form.setError('root', { message }); toast.error(message) }
    } finally { submitting.current = false }
  }

  return <>
    <Card className="shadow-lg"><CardContent>
      <form className="grid gap-4" noValidate onSubmit={(event) => void form.handleSubmit(save)(event)}>
        {item ? <div><p className="text-sm font-medium">Pochi</p><p>{item.pochiIdentifier}</p><p className="text-sm text-muted-foreground">El Pochi no se puede cambiar al editar.</p></div> : <div className="grid gap-1.5">
          <label htmlFor="daily-pochi" className="text-sm font-medium">Pochi *</label>
          <Controller control={form.control} name="pochiId" render={({ field }) => <Select items={pochiOptions} value={field.value ? String(field.value) : null} onValueChange={(value) => field.onChange(value ? Number(value) : 0)}>
            <SelectTrigger id="daily-pochi" ref={field.ref} onBlur={field.onBlur} className="w-full" aria-required="true" aria-invalid={Boolean(errors.pochiId)} aria-describedby={errors.pochiId ? 'daily-pochi-error' : undefined}><SelectValue placeholder="Selecciona un Pochi" /></SelectTrigger>
            <SelectContent>{pochiOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
          </Select>} />
          {errors.pochiId && <p id="daily-pochi-error" role="alert" className="text-sm text-destructive">{errors.pochiId.message}</p>}
          {!pochis.length && <p role="status" className="text-sm">No hay Pochis disponibles para seleccionar.</p>}
        </div>}
        <div className="grid gap-1.5"><label htmlFor="daily-date" className="text-sm font-medium">Fecha *</label>
          <Input id="daily-date" type="date" aria-required="true" aria-invalid={Boolean(errors.statusDate)} aria-describedby={errors.statusDate ? 'daily-date-error' : undefined} {...form.register('statusDate')} />
          {errors.statusDate && <p id="daily-date-error" role="alert" className="text-sm text-destructive">{errors.statusDate.message}</p>}
        </div>
        <div className="grid gap-1.5"><label htmlFor="daily-status" className="text-sm font-medium">Estado *</label>
          <Controller control={form.control} name="status" render={({ field }) => <Select items={statusOptions} value={field.value ?? null} onValueChange={field.onChange}>
            <SelectTrigger id="daily-status" ref={field.ref} onBlur={field.onBlur} className="w-full" aria-required="true" aria-invalid={Boolean(errors.status)} aria-describedby={errors.status ? 'daily-status-error' : undefined}><SelectValue placeholder="Selecciona un estado" /></SelectTrigger>
            <SelectContent>{statusOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
          </Select>} />
          {errors.status && <p id="daily-status-error" role="alert" className="text-sm text-destructive">{errors.status.message}</p>}
        </div>
        {status === 'DAY_OFF' && <p role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-950">El día libre afecta todo el Pochi, incluso con asignaciones. No requiere liquidaciones ni cargos administrativos. ADMIN decide cuándo otorgarlo.</p>}
        <div className="grid gap-1.5"><label htmlFor="daily-comment" className="text-sm font-medium">Comentario{status === 'NOT_WORKED' ? ' *' : ''}</label>
          <textarea id="daily-comment" rows={4} maxLength={500} aria-required={status === 'NOT_WORKED'} aria-invalid={Boolean(errors.comment)} aria-describedby={errors.comment ? 'daily-comment-error' : undefined} className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" {...form.register('comment')} />
          {errors.comment && <p id="daily-comment-error" role="alert" className="text-sm text-destructive">{errors.comment.message}</p>}
        </div>
        {errors.root && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{errors.root.message}</p>}
        <div className="flex flex-wrap gap-2"><Button type="submit" disabled={pending}>{pending ? 'Guardando...' : 'Guardar'}</Button><Button nativeButton={false} role="link" variant="outline" render={<Link to={backTo} />}>Cancelar</Button></div>
      </form>
    </CardContent></Card>
    <Dialog open={blocker.state === 'blocked'} onOpenChange={(open) => { if (!open && blocker.state === 'blocked') blocker.reset() }}>
      <DialogContent showCloseButton={false}><DialogHeader><DialogTitle>Descartar cambios</DialogTitle><DialogDescription>Hay cambios sin guardar. ¿Quieres salir y descartarlos?</DialogDescription></DialogHeader>
        <DialogFooter><DialogClose render={<Button variant="outline" disabled={pending} />}>Seguir editando</DialogClose><Button variant="destructive" disabled={pending} onClick={() => blocker.state === 'blocked' && blocker.proceed()}>Descartar cambios</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>
}
