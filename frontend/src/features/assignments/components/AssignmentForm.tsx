import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { useEffect, useRef } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Link, useBlocker, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import type { z } from 'zod'
import { Button } from '../../../components/ui/button'
import { Card, CardContent } from '../../../components/ui/card'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog'
import { Input } from '../../../components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../components/ui/select'
import type { readCreationContext } from '../../../lib/navigationContext'
import { authKeys } from '../../auth/utils/queryKeys'
import type { DriverResponse } from '../../drivers/types/driver.types'
import type { PochiResponse } from '../../pochis/types/pochi.types'
import { useCreateAssignment, useUpdateAssignment } from '../hooks/useAssignmentMutations'
import { createAssignmentSchema, updateAssignmentSchema } from '../schemas/assignment.schema'
import { assignmentCreateShifts, assignmentShifts, type AssignmentResponse } from '../types/assignment.types'
import { assignmentShiftLabel } from '../utils/assignmentLabels'
import { assignmentErrorMessage } from './assignmentDisplay'

type FormInput = z.input<typeof createAssignmentSchema>
type FormOutput = z.output<typeof createAssignmentSchema>
const fieldMessages = {
  assignmentDate: 'Revisa la fecha.',
  pochiId: 'Selecciona un Pochi válido.',
  driverId: 'Selecciona un conductor válido.',
  shift: 'Selecciona un turno válido.',
  notes: 'Revisa las notas.',
} as const

export function AssignmentForm({ assignment, pochis, drivers, context }: Readonly<{
  assignment?: AssignmentResponse
  pochis: PochiResponse[]
  drivers: DriverResponse[]
  context?: ReturnType<typeof readCreationContext>
}>) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const create = useCreateAssignment()
  const update = useUpdateAssignment(assignment?.id ?? NaN)
  const submitting = useRef(false)
  const allowNavigation = useRef(false)
  const form = useForm<FormInput, unknown, FormOutput>({
    resolver: zodResolver(createAssignmentSchema),
    defaultValues: {
      assignmentDate: assignment?.assignmentDate ?? context?.date ?? '',
      pochiId: assignment?.pochiId ?? (pochis.some((p) => p.id === context?.pochiId && p.active) ? context?.pochiId : 0),
      driverId: assignment?.driverId ?? 0,
      shift: assignment?.shift === 'MORNING' || assignment?.shift === 'AFTERNOON' ? assignment.shift : undefined,
      notes: assignment?.notes ?? '',
    },
  })
  const { errors, isDirty } = form.formState
  const pending = form.formState.isSubmitting || create.isPending || update.isPending
  const blocker = useBlocker(({ currentLocation, nextLocation }) => !allowNavigation.current && isDirty
    && nextLocation.pathname !== '/login' && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search))
  useEffect(() => {
    if (!isDirty) return
    const preventUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', preventUnload)
    return () => window.removeEventListener('beforeunload', preventUnload)
  }, [isDirty])

  const activePochis = pochis.filter((p) => p.active)
  const activeDrivers = drivers.filter((d) => d.employmentStatus === 'ACTIVE')
  const pochiOptions = [
    ...(assignment && !activePochis.some((p) => p.id === assignment.pochiId) ? [{ value: String(assignment.pochiId), label: `${assignment.pochiIdentifier ?? `Pochi #${assignment.pochiId}`} (no disponible)`, disabled: true }] : []),
    ...activePochis.map((p) => ({ value: String(p.id), label: p.economicNumber, disabled: false })),
  ]
  const driverOptions = [
    ...(assignment && !activeDrivers.some((d) => d.id === assignment.driverId) ? [{ value: String(assignment.driverId), label: `${assignment.driverName ?? `Conductor #${assignment.driverId}`} (no disponible)`, disabled: true }] : []),
    ...activeDrivers.map((d) => ({ value: String(d.id), label: d.fullName, disabled: false })),
  ]
  const shiftOptions = (assignment ? assignmentShifts : assignmentCreateShifts)
    .map((value) => ({ value, label: assignmentShiftLabel(value) }))

  async function onSubmit(values: FormOutput) {
    if (submitting.current) return
    submitting.current = true
    form.clearErrors('root')
    const session = queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
    try {
      if (assignment) {
        const parsed = updateAssignmentSchema.safeParse(values)
        if (!parsed.success) {
          form.setError('shift', { message: 'Selecciona un turno válido para edición.' })
          return
        }
        await update.mutateAsync(parsed.data)
        if (session !== queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
        toast.success('Asignación actualizada.')
        allowNavigation.current = true
        void navigate(`/app/assignments/${assignment.id}`, { replace: true })
      } else {
        const result = await create.mutateAsync(values)
        if (session !== queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
        toast.success(result.length === 1 ? 'Se creó 1 asignación.' : `Se crearon ${result.length} asignaciones.`)
        allowNavigation.current = true
        void navigate(context?.returnTo ?? '/app/assignments', { replace: true })
      }
    } catch (error: unknown) {
      if (session !== queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      const status = isAxiosError(error) ? error.response?.status : undefined
      if (status === 401) return
      if (status === 400 && isAxiosError(error)) {
        const data: unknown = error.response?.data
        const backendErrors = typeof data === 'object' && data !== null && 'errors' in data && typeof data.errors === 'object' && data.errors !== null ? data.errors : null
        let mapped = 0
        for (const field of Object.keys(fieldMessages) as (keyof typeof fieldMessages)[]) {
          if (backendErrors && field in backendErrors) {
            const value: unknown = Reflect.get(backendErrors, field)
            form.setError(field, { message: typeof value === 'string' && value ? value : fieldMessages[field] })
            mapped++
          }
        }
        if (backendErrors && mapped > 0 && mapped === Object.keys(backendErrors).length) return
      }
      const message = assignmentErrorMessage(error)
      if (message) {
        form.setError('root', { message })
        toast.error(message)
      }
    } finally {
      submitting.current = false
    }
  }

  return <>
    <Card className="shadow-lg"><CardContent>
      {!assignment && context?.pochiId && !activePochis.some((p) => p.id === context.pochiId) ? <p role="alert" className="mb-4 text-sm text-destructive">El Pochi precargado no está disponible para asignación. Selecciona un Pochi activo.</p> : null}
      <form className="grid gap-4" onSubmit={(event) => void form.handleSubmit(onSubmit)(event)} noValidate>
        <div className="grid gap-1.5"><label htmlFor="assignment-date" className="text-sm font-medium">Fecha de asignación *</label>
          <Input id="assignment-date" type="date" aria-required="true" aria-invalid={Boolean(errors.assignmentDate)} aria-describedby={errors.assignmentDate ? 'assignment-date-error' : undefined} {...form.register('assignmentDate')} />
          {errors.assignmentDate && <p id="assignment-date-error" role="alert" className="text-sm text-destructive">{errors.assignmentDate.message}</p>}
        </div>
        <div className="grid gap-1.5"><label htmlFor="assignment-pochi" className="text-sm font-medium">Pochi *</label>
          <Controller control={form.control} name="pochiId" render={({ field }) => <Select items={pochiOptions} value={field.value ? String(field.value) : null} onValueChange={(value) => field.onChange(value ? Number(value) : 0)}>
            <SelectTrigger id="assignment-pochi" ref={field.ref} onBlur={field.onBlur} aria-required="true" aria-invalid={Boolean(errors.pochiId)} aria-describedby={errors.pochiId ? 'assignment-pochi-error' : undefined} className="w-full"><SelectValue placeholder="Selecciona un Pochi" /></SelectTrigger>
            <SelectContent>{pochiOptions.map((option) => <SelectItem key={option.value} value={option.value} disabled={option.disabled}>{option.label}</SelectItem>)}</SelectContent>
          </Select>} />
          {errors.pochiId && <p id="assignment-pochi-error" role="alert" className="text-sm text-destructive">{errors.pochiId.message}</p>}
          {!activePochis.length && <p className="text-sm text-muted-foreground">No hay Pochis activos disponibles.</p>}
        </div>
        <div className="grid gap-1.5"><label htmlFor="assignment-driver" className="text-sm font-medium">Conductor *</label>
          <Controller control={form.control} name="driverId" render={({ field }) => <Select items={driverOptions} value={field.value ? String(field.value) : null} onValueChange={(value) => field.onChange(value ? Number(value) : 0)}>
            <SelectTrigger id="assignment-driver" ref={field.ref} onBlur={field.onBlur} aria-required="true" aria-invalid={Boolean(errors.driverId)} aria-describedby={errors.driverId ? 'assignment-driver-error' : undefined} className="w-full"><SelectValue placeholder="Selecciona un conductor" /></SelectTrigger>
            <SelectContent>{driverOptions.map((option) => <SelectItem key={option.value} value={option.value} disabled={option.disabled}>{option.label}</SelectItem>)}</SelectContent>
          </Select>} />
          {errors.driverId && <p id="assignment-driver-error" role="alert" className="text-sm text-destructive">{errors.driverId.message}</p>}
          {!activeDrivers.length && <p className="text-sm text-muted-foreground">No hay conductores activos disponibles.</p>}
        </div>
        <div className="grid gap-1.5"><label htmlFor="assignment-shift" className="text-sm font-medium">Turno *</label>
          <Controller control={form.control} name="shift" render={({ field }) => <Select items={shiftOptions} value={field.value ?? null} onValueChange={field.onChange}>
            <SelectTrigger id="assignment-shift" ref={field.ref} onBlur={field.onBlur} aria-required="true" aria-invalid={Boolean(errors.shift)} aria-describedby={errors.shift ? 'assignment-shift-error' : undefined} className="w-full"><SelectValue placeholder="Selecciona un turno" /></SelectTrigger>
            <SelectContent>{shiftOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
          </Select>} />
          {errors.shift && <p id="assignment-shift-error" role="alert" className="text-sm text-destructive">{errors.shift.message}</p>}
        </div>
        <div className="grid gap-1.5"><label htmlFor="assignment-notes" className="text-sm font-medium">Notas</label>
          <textarea id="assignment-notes" maxLength={500} rows={4} aria-invalid={Boolean(errors.notes)} aria-describedby={errors.notes ? 'assignment-notes-error' : undefined} className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" {...form.register('notes')} />
          {errors.notes && <p id="assignment-notes-error" role="alert" className="text-sm text-destructive">{errors.notes.message}</p>}
        </div>
        {errors.root && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{errors.root.message}</p>}
        <div className="flex flex-wrap gap-2"><Button type="submit" disabled={pending}>{pending ? 'Guardando...' : 'Guardar'}</Button><Button nativeButton={false} role="link" variant="outline" render={<Link to={assignment ? `/app/assignments/${assignment.id}` : context?.returnTo ?? '/app/assignments'} />}>Cancelar</Button></div>
      </form>
    </CardContent></Card>
    <Dialog open={blocker.state === 'blocked'} onOpenChange={(open) => { if (!open && blocker.state === 'blocked') blocker.reset() }}>
      <DialogContent showCloseButton={false}><DialogHeader><DialogTitle>Descartar cambios</DialogTitle><DialogDescription>Hay cambios sin guardar. ¿Quieres salir y descartarlos?</DialogDescription></DialogHeader>
        <DialogFooter><DialogClose render={<Button variant="outline" disabled={pending} />}>Seguir editando</DialogClose><Button variant="destructive" disabled={pending} onClick={() => blocker.state === 'blocked' && blocker.proceed()}>Descartar cambios</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>
}
