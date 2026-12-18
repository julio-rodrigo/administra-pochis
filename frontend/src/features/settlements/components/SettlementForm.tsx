import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useBlocker, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog'
import { Input } from '../../../components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../components/ui/select'
import { Skeleton } from '../../../components/ui/skeleton'
import { withReturnTo, type readCreationContext } from '../../../lib/navigationContext'
import { apiErrorMessage } from '../../../services/apiError'
import { authKeys } from '../../auth/utils/queryKeys'
import { assignmentShiftLabel } from '../../assignments/utils/assignmentLabels'
import type { PochiResponse } from '../../pochis/types/pochi.types'
import { useSettlementAvailability } from '../hooks/useSettlementAvailability'
import { useCreateSettlement, useUpdateSettlement } from '../hooks/useSettlementMutations'
import { useSettlementRulePreview } from '../hooks/useSettlementRulePreview'
import { acceptedAmountSchema, createSettlementFormSchema, settlementDateSchema } from '../schemas/settlement.schema'
import type {
  SettlementAvailabilityParams,
  SettlementAvailability,
  SettlementResponse,
} from '../types/settlement.types'
import { amountInputValue, amountToMinorUnits, formatAmount, formatMinorUnits } from '../utils/settlementMoney'
import type { SettlementFormInput, SettlementFormOutput } from '../schemas/settlement.schema'

export function SettlementForm({ settlement, pochis = [], context }: Readonly<{
  settlement?: SettlementResponse
  pochis?: PochiResponse[]
  context?: ReturnType<typeof readCreationContext>
}>) {
  const creating = settlement === undefined
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const create = useCreateSettlement()
  const update = useUpdateSettlement(settlement?.id ?? Number.NaN)
  const submitting = useRef(false)
  const allowNavigation = useRef(false)
  const lastAppliedPreview = useRef('')
  const [workDate, setWorkDate] = useState(context?.date ?? '')
  const [pochiId, setPochiId] = useState(() => context?.pochiId && pochis.some((p) => p.id === context.pochiId) ? String(context.pochiId) : '')
  const [driverChoice, setDriverChoice] = useState<{ id: string; availability: SettlementAvailability | undefined } | null>(null)
  const [selection, setSelection] = useState<{ availability: SettlementAvailability | undefined; context: string; ids: number[] }>({
    availability: undefined, context: '', ids: [],
  })
  const [adjustAcceptedAmount, setAdjustAcceptedAmount] = useState(false)
  const [confirmationOpen, setConfirmationOpen] = useState(false)
  const [pendingValues, setPendingValues] = useState<SettlementFormOutput | null>(null)
  const validDate = settlementDateSchema.safeParse(workDate).success
  const validPochiId = /^[1-9]\d*$/.test(pochiId) && Number.isSafeInteger(Number(pochiId))
  const availabilityParams: SettlementAvailabilityParams | null = creating && validDate && validPochiId
    ? { workDate, pochiId: Number(pochiId) }
    : null
  const availabilityQuery = useSettlementAvailability(availabilityParams)
  const availability = availabilityQuery.data
  const driverId = driverChoice?.availability === availability ? driverChoice?.id ?? '' : ''
  const settledIds = useMemo(() => new Set(availability?.settledAssignmentIds ?? []), [availability?.settledAssignmentIds])
  const allCompatibleAssignments = (availability?.assignments ?? []).filter(
    (assignment) => assignment.shift === 'MORNING' || assignment.shift === 'AFTERNOON',
  )
  const allAvailableAssignments = allCompatibleAssignments.filter((assignment) => !settledIds.has(assignment.id))
  const driverOptions = [...new Map(allAvailableAssignments.map((assignment) => [
    assignment.driverId, { value: String(assignment.driverId), label: assignment.driverName },
  ])).values()]
  const effectiveDriverId = driverOptions.some((driver) => driver.value === driverId)
    ? driverId : driverOptions.length === 1 ? driverOptions[0].value : ''
  const selectionContext = `${workDate}|${pochiId}|${effectiveDriverId}`
  // A changed availability result invalidates the previously selected shifts.
  const selectedIds = selection.availability === availability && selection.context === selectionContext ? selection.ids : []
  const validDriverId = /^[1-9]\d*$/.test(effectiveDriverId) && Number.isSafeInteger(Number(effectiveDriverId))
  const compatibleAssignments = allCompatibleAssignments.filter((assignment) => String(assignment.driverId) === effectiveDriverId)
  const availableAssignments = compatibleAssignments.filter((assignment) => !settledIds.has(assignment.id))
  const selectedAssignments = availableAssignments.filter((assignment) => selectedIds.includes(assignment.id))
  const selectionIsCurrent = selectedIds.length >= 1 && selectedIds.length <= 2
    && selectedAssignments.length === selectedIds.length
  const selectedShiftCount: 1 | 2 | null = selectedIds.length === 1 ? 1 : selectedIds.length === 2 ? 2 : null
  const previewParams = creating && availability && !availabilityQuery.isError
    && !availabilityQuery.isFetching && selectionIsCurrent && selectedShiftCount
    ? { pochiId: Number(pochiId), shiftCount: selectedShiftCount, date: workDate }
    : null
  const previewQuery = useSettlementRulePreview(previewParams)
  const expectedAmount = creating
    ? previewQuery.data && previewQuery.isSuccess && !previewQuery.isFetching && !previewQuery.isError
      ? previewQuery.data.amount
      : undefined
    : settlement.expectedAmount
  const form = useForm<SettlementFormInput, unknown, SettlementFormOutput>({
    resolver: zodResolver(createSettlementFormSchema(expectedAmount)),
    defaultValues: {
      acceptedAmount: settlement ? amountInputValue(settlement.acceptedAmount) : '',
      adjustmentReason: settlement?.adjustmentReason ?? '',
      notes: settlement?.notes ?? '',
    },
  })
  const { errors, isDirty } = form.formState
  const pending = form.formState.isSubmitting || create.isPending || update.isPending
  const hasUnsavedChanges = isDirty || selectedIds.length > 0 || Boolean(workDate || pochiId || driverId)
  const blocker = useBlocker(({ currentLocation, nextLocation }) => !allowNavigation.current && hasUnsavedChanges
    && nextLocation.pathname !== '/login' && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search))
  const selectedToken = `${workDate}|${pochiId}|${effectiveDriverId}|${[...selectedIds].sort((a, b) => a - b).join(',')}`
  const acceptedAmountValue = useWatch({ control: form.control, name: 'acceptedAmount' })
  const parsedAcceptedAmount = acceptedAmountSchema.safeParse(acceptedAmountValue)
  const acceptedAmount = parsedAcceptedAmount.success ? parsedAcceptedAmount.data : undefined
  const difference = expectedAmount !== undefined && acceptedAmount !== undefined
    ? amountToMinorUnits(acceptedAmount) - amountToMinorUnits(expectedAmount)
    : undefined

  useEffect(() => {
    if (!creating || !selectionIsCurrent || !previewQuery.data || !previewQuery.isSuccess
      || previewQuery.isFetching || previewQuery.isError || lastAppliedPreview.current === selectedToken) return
    form.setValue('acceptedAmount', amountInputValue(previewQuery.data.amount), { shouldDirty: true, shouldValidate: true })
    form.setValue('adjustmentReason', '', { shouldDirty: true })
    setAdjustAcceptedAmount(false)
    lastAppliedPreview.current = selectedToken
  }, [creating, form, previewQuery.data, previewQuery.isError, previewQuery.isFetching, previewQuery.isSuccess, selectedToken, selectionIsCurrent])

  useEffect(() => {
    if (!isDirty && selectedIds.length === 0 && !workDate && !pochiId && !driverId) return
    const preventUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', preventUnload)
    return () => window.removeEventListener('beforeunload', preventUnload)
  }, [driverId, isDirty, pochiId, selectedIds.length, workDate])

  function clearSelection() {
    setSelection({ availability: undefined, context: '', ids: [] })
    setAdjustAcceptedAmount(false)
    lastAppliedPreview.current = ''
    form.setValue('acceptedAmount', '')
    form.setValue('adjustmentReason', '')
    form.clearErrors()
  }

  function updateCriteria(update: () => void) {
    update()
    clearSelection()
  }

  function toggleAssignment(id: number, checked: boolean) {
    setSelection((selection) => {
      const current = selection.availability === availability && selection.context === selectionContext ? selection.ids : []
      const next = checked
        ? current.length < 2 && !current.includes(id) ? [...current, id] : current
        : current.filter((value) => value !== id)
      return { availability, context: selectionContext, ids: next }
    })
    setAdjustAcceptedAmount(false)
    lastAppliedPreview.current = ''
    form.setValue('acceptedAmount', '')
    form.setValue('adjustmentReason', '')
    form.clearErrors()
  }

  function toggleAmountAdjustment(enabled: boolean) {
    setAdjustAcceptedAmount(enabled)
    if (!enabled && expectedAmount !== undefined) {
      form.setValue('acceptedAmount', amountInputValue(expectedAmount), { shouldDirty: true, shouldValidate: true })
      form.setValue('adjustmentReason', '', { shouldDirty: true })
    }
  }

  function beginConfirmation(values: SettlementFormOutput) {
    const baseline = expectedAmount
    if (baseline === undefined) {
      form.setError('root', { message: 'Espera a que se resuelva el importe esperado antes de continuar.' })
      return
    }
    if (amountToMinorUnits(values.acceptedAmount) !== amountToMinorUnits(baseline) && !values.adjustmentReason.trim()) {
      form.setError('adjustmentReason', { message: 'Indica el motivo cuando el importe aceptado difiere del esperado.' })
      return
    }
    setPendingValues(values)
    setConfirmationOpen(true)
  }

  async function saveSettlement() {
    if (submitting.current || !pendingValues) return
    submitting.current = true
    form.clearErrors('root')
    const session = queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
    try {
      const request = {
        acceptedAmount: pendingValues.acceptedAmount,
        adjustmentReason: pendingValues.adjustmentReason.trim() || null,
        notes: pendingValues.notes.trim() || null,
      }
      const response = creating
        ? await create.mutateAsync({ ...request, pochiAssignmentIds: [...selectedIds] })
        : await update.mutateAsync(request)
      if (session !== queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      setConfirmationOpen(false)
      setPendingValues(null)
      const previewChanged = creating && expectedAmount !== undefined
        && amountToMinorUnits(response.expectedAmount) !== amountToMinorUnits(expectedAmount)
      toast.success(creating ? 'Liquidación creada.' : 'Liquidación actualizada.')
      if (previewChanged) toast.warning(`El importe esperado definitivo es ${formatAmount(response.expectedAmount)}; el backend recalculó la regla al guardar.`)
      allowNavigation.current = true
      void navigate(context?.returnTo ?? `/app/settlements/${response.id}`, { replace: true })
    } catch (error: unknown) {
      if (session !== queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      const status = isAxiosError(error) ? error.response?.status : undefined
      const message = apiErrorMessage(error)
      if (message) {
        form.setError('root', { message })
        toast.error(message)
      }
      if (creating && status === 409) {
        setPendingValues(null)
        setConfirmationOpen(false)
      }
    } finally {
      submitting.current = false
    }
  }

  const canSubmit = pending || (creating && (!selectionIsCurrent || expectedAmount === undefined
    || previewQuery.isFetching || previewQuery.isError || availabilityQuery.isFetching || availabilityQuery.isError))
  const pochiOptions = pochis.map((pochi) => ({ value: String(pochi.id), label: pochi.economicNumber }))
  const linkedSettlement = (assignmentId: number) => availability?.settlements.find(
    (item) => item.pochiAssignments.some((assignment) => assignment.id === assignmentId),
  )

  return <>
    <Link to={settlement ? `/app/settlements/${settlement.id}` : '/app/settlements'} className="inline-block text-sm text-primary underline-offset-4 hover:underline">
      {settlement && 'Volver al detalle' }
    </Link>
    <h1 className="rounded-lg border p-3 text-2xl font-semibold tracking-tight shadow-lg md:text-3xl">{settlement ? 'Editar liquidación' : 'Nueva liquidación'}</h1>
    <Card className="shadow-lg"><CardContent>
      {creating && context?.pochiId && !pochis.some((p) => p.id === context.pochiId) ? <p role="alert" className="mb-4 text-sm text-destructive">El Pochi precargado no está disponible. Selecciona un Pochi del catálogo.</p> : null}
      <form className="grid gap-5" noValidate onSubmit={(event) => void form.handleSubmit(beginConfirmation)(event)}>
        {creating && <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="grid gap-1.5"><label htmlFor="settlement-work-date" className="text-sm font-medium">Fecha de trabajo *</label>
              <Input id="settlement-work-date" type="date" value={workDate} aria-required="true" aria-invalid={!validDate && Boolean(workDate)} onChange={(event) => updateCriteria(() => { setWorkDate(event.target.value); setDriverChoice(null) })} />
            </div>
            <div className="grid gap-1.5"><label htmlFor="settlement-pochi" className="text-sm font-medium">Pochi *</label>
              <Select items={pochiOptions} value={pochiId || null} onValueChange={(value) => updateCriteria(() => { setPochiId(value ?? ''); setDriverChoice(null) })}>
                <SelectTrigger id="settlement-pochi" className="w-full" aria-required="true" disabled={!pochiOptions.length}><SelectValue placeholder="Selecciona un Pochi" /></SelectTrigger>
                <SelectContent>{pochiOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5"><label htmlFor="settlement-driver" className="text-sm font-medium">Conductor *</label>
              <Select items={driverOptions} value={effectiveDriverId || null} onValueChange={(value) => updateCriteria(() => setDriverChoice(value ? { id: value, availability } : null))}>
                <SelectTrigger id="settlement-driver" className="w-full" aria-required="true" disabled={!driverOptions.length || availabilityQuery.isFetching || availabilityQuery.isError}><SelectValue placeholder="Selecciona un conductor" /></SelectTrigger>
                <SelectContent>{driverOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          {!pochis.length && <p role="status" className="text-sm text-muted-foreground">No hay Pochis disponibles para seleccionar.</p>}
          {!validDate && workDate && <p role="alert" className="text-sm text-destructive">Ingresa una fecha válida.</p>}

          <section aria-labelledby="settlement-assignment-heading" className="space-y-3">
            <div><h2 id="settlement-assignment-heading" className="text-lg font-semibold">Asignaciones de la liquidación</h2><p className="text-sm text-muted-foreground">Selecciona uno o dos turnos de la misma fecha, Pochi y conductor.</p></div>
            {!availabilityParams && <p role="status" className="rounded-lg border bg-muted/30 p-3 text-sm">Selecciona fecha y Pochi para consultar las asignaciones.</p>}
            {availabilityQuery.isPending && availabilityParams && <div role="status" aria-label="Consultando disponibilidad"><Skeleton className="h-20 w-full" /><Skeleton className="h-20 w-full" /></div>}
            {availabilityQuery.isError && <div role="alert" className="rounded-lg border p-3 text-sm">
              <p>{apiErrorMessage(availabilityQuery.error) ?? 'La sesión ya no está disponible.'}</p>
              <Button type="button" variant="outline" className="mt-2" onClick={() => void availabilityQuery.refetch()}>Reintentar</Button>
            </div>}
            {availabilityQuery.isFetching && availabilityQuery.data && <p role="status" className="text-sm text-muted-foreground">Actualizando disponibilidad; la selección está temporalmente deshabilitada.</p>}
            {availability && !availabilityQuery.isError && !availabilityQuery.isFetching && <>
              {availability.assignments.length === 0 && <div role="status" className="rounded-lg border bg-muted/30 p-4 text-sm">
                <p>No existen asignaciones para estos criterios.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button nativeButton={false} role="link" variant="outline" render={<Link to={withReturnTo('/app/assignments/new', context?.returnTo ?? null)} />}>Crear asignación</Button>
                  <Button type="button" variant="outline" onClick={() => document.getElementById('settlement-work-date')?.focus()}>Cambiar criterios</Button>
                </div>
              </div>}
              {availability.assignments.length > 0 && allCompatibleAssignments.length === 0 && <div role="status" className="rounded-lg border bg-muted/30 p-4 text-sm">
                <p>Las asignaciones encontradas no contienen turnos compatibles para una liquidación.</p>
                <Button type="button" variant="outline" className="mt-3" onClick={() => document.getElementById('settlement-work-date')?.focus()}>Cambiar criterios</Button>
              </div>}
              {allCompatibleAssignments.length > 0 && allAvailableAssignments.length === 0 && <div role="status" className="rounded-lg border bg-muted/30 p-4 text-sm">
                <p>Todas las asignaciones compatibles de esta combinación ya están liquidadas.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button type="button" variant="outline" onClick={() => document.getElementById('settlement-work-date')?.focus()}>Cambiar criterios</Button>
                  <Button nativeButton={false} role="link" variant="outline" render={<Link to={`/app/settlements?workDate=${workDate}&pochiId=${pochiId}`} onClick={() => { allowNavigation.current = true }} />}>Ver liquidaciones</Button>
                </div>
              </div>}
              {compatibleAssignments.length > 0 && <div className="grid gap-3 sm:grid-cols-2">
                {compatibleAssignments.map((assignment) => {
                  const linked = linkedSettlement(assignment.id)
                  const settled = settledIds.has(assignment.id)
                  const disabled = settled || availabilityQuery.isFetching || !validDate || !validPochiId || !validDriverId
                  return <label key={assignment.id} className={`flex items-start gap-3 rounded-lg border p-4 ${settled ? 'bg-muted/40' : 'cursor-pointer hover:border-primary'}`}>
                    <input type="checkbox" checked={selectedIds.includes(assignment.id)} disabled={disabled || (selectedIds.length >= 2 && !selectedIds.includes(assignment.id))} onChange={(event) => toggleAssignment(assignment.id, event.target.checked)} className="mt-1 size-4 accent-primary" aria-label={`Seleccionar turno ${assignmentShiftLabel(assignment.shift)}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{assignmentShiftLabel(assignment.shift)}</span>
                      <span className="block text-sm text-muted-foreground">Asignación #{assignment.id} · {assignment.assignmentDate}</span>
                      {settled && linked && <Link className="mt-1 inline-block text-sm text-primary underline-offset-4 hover:underline" to={`/app/settlements/${linked.id}`} onClick={() => { allowNavigation.current = true }}>Liquidada · ver #{linked.id}</Link>}
                      {settled && !linked && <span className="mt-1 block text-sm text-muted-foreground">Ya liquidada</span>}
                      {!settled && <span className="mt-1 block text-sm text-muted-foreground">Disponible</span>}
                    </span>
                  </label>
                })}
              </div>}
              {selectedIds.length === 2 && <p role="status" className="text-sm text-muted-foreground">Se seleccionaron dos turnos; no se pueden agregar más.</p>}
            </>}
          </section>
          <section aria-labelledby="settlement-preview-heading" className="space-y-3">
            <div><h2 id="settlement-preview-heading" className="text-lg font-semibold">Importes</h2><p className="text-sm text-muted-foreground">El importe esperado lo resuelve el backend según la regla vigente.</p></div>
            {selectedIds.length === 0 && <p className="rounded-lg border bg-muted/30 p-3 text-sm">Selecciona al menos un turno disponible para consultar el importe esperado.</p>}
            {previewQuery.isPending && previewParams && <p role="status" className="rounded-lg border p-3 text-sm">Consultando importe esperado...</p>}
            {previewQuery.isError && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              <p>{apiErrorMessage(previewQuery.error) ?? 'La sesión ya no está disponible.'}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => void previewQuery.refetch()}>Reintentar</Button>
                <Button type="button" variant="outline" onClick={() => document.getElementById('settlement-work-date')?.focus()}>Cambiar fecha o Pochi</Button>
              </div>
            </div>}
            {expectedAmount !== undefined && <Card className="border-primary/30 bg-primary/5 shadow-none"><CardHeader className="pb-2"><CardTitle className="text-base">Importe esperado</CardTitle></CardHeader><CardContent><p className="text-2xl font-semibold text-primary">{formatAmount(expectedAmount)}</p></CardContent></Card>}
            {expectedAmount !== undefined && <div className="grid gap-3">
              {creating && <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={adjustAcceptedAmount} onChange={(event) => toggleAmountAdjustment(event.target.checked)} className="size-4 accent-primary" />
                Modificar importe aceptado
              </label>}
              <div className="grid gap-1.5"><label htmlFor="settlement-accepted-amount" className="text-sm font-medium">Importe aceptado *</label>
                <Input id="settlement-accepted-amount" inputMode="decimal" readOnly={creating && (!adjustAcceptedAmount || expectedAmount === undefined)} aria-required="true" aria-invalid={Boolean(errors.acceptedAmount)} aria-describedby={errors.acceptedAmount ? 'settlement-amount-error' : undefined} {...form.register('acceptedAmount')} />
                {errors.acceptedAmount && <p id="settlement-amount-error" role="alert" className="text-sm text-destructive">{errors.acceptedAmount.message}</p>}
              </div>
              <div className="grid gap-1.5"><label htmlFor="settlement-adjustment-reason" className="text-sm font-medium">Justificación del ajuste</label>
                <textarea id="settlement-adjustment-reason" maxLength={500} rows={3} aria-invalid={Boolean(errors.adjustmentReason)} aria-describedby={errors.adjustmentReason ? 'settlement-reason-error' : undefined} className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" {...form.register('adjustmentReason')} />
                {errors.adjustmentReason && <p id="settlement-reason-error" role="alert" className="text-sm text-destructive">{errors.adjustmentReason.message}</p>}
              </div>
              <div className="grid gap-1.5"><label htmlFor="settlement-notes" className="text-sm font-medium">Notas</label>
                <textarea id="settlement-notes" maxLength={500} rows={3} aria-invalid={Boolean(errors.notes)} aria-describedby={errors.notes ? 'settlement-notes-error' : undefined} className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" {...form.register('notes')} />
                {errors.notes && <p id="settlement-notes-error" role="alert" className="text-sm text-destructive">{errors.notes.message}</p>}
              </div>
              <Card className="shadow-none"><CardContent className="grid gap-2 pt-5 text-sm sm:grid-cols-3">
                <p>Esperado: <strong>{formatAmount(expectedAmount)}</strong></p>
                <p>Aceptado: <strong>{acceptedAmount === undefined ? '—' : formatAmount(acceptedAmount)}</strong></p>
                <p>Diferencia informativa: <strong>{difference === undefined ? '—' : formatMinorUnits(difference)}</strong></p>
              </CardContent></Card>
            </div>}
          </section>
        </>}

        {!creating && settlement && <section className="space-y-4">
          <Card className="shadow-none"><CardContent className="grid gap-3 pt-5 sm:grid-cols-2">
            <p>Fecha: <strong>{settlement.workDate}</strong></p><p>Pochi: <strong>{settlement.pochiIdentifier}</strong></p>
            <p>Conductor: <strong>{settlement.driverName}</strong></p><p>Turnos: <strong>{settlement.pochiAssignments.map((assignment) => assignmentShiftLabel(assignment.shift)).join(' + ')}</strong></p>
            <p>Importe esperado histórico: <strong>{formatAmount(settlement.expectedAmount)}</strong></p>
          </CardContent></Card>
          <div className="grid gap-1.5"><label htmlFor="settlement-accepted-amount" className="text-sm font-medium">Importe aceptado *</label>
            <Input id="settlement-accepted-amount" inputMode="decimal" aria-required="true" aria-invalid={Boolean(errors.acceptedAmount)} aria-describedby={errors.acceptedAmount ? 'settlement-amount-error' : undefined} {...form.register('acceptedAmount')} />
            {errors.acceptedAmount && <p id="settlement-amount-error" role="alert" className="text-sm text-destructive">{errors.acceptedAmount.message}</p>}
          </div>
          <div className="grid gap-1.5"><label htmlFor="settlement-adjustment-reason" className="text-sm font-medium">Justificación del ajuste</label>
            <textarea id="settlement-adjustment-reason" maxLength={500} rows={3} aria-invalid={Boolean(errors.adjustmentReason)} aria-describedby={errors.adjustmentReason ? 'settlement-reason-error' : undefined} className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" {...form.register('adjustmentReason')} />
            {errors.adjustmentReason && <p id="settlement-reason-error" role="alert" className="text-sm text-destructive">{errors.adjustmentReason.message}</p>}
          </div>
          <div className="grid gap-1.5"><label htmlFor="settlement-notes" className="text-sm font-medium">Notas</label>
            <textarea id="settlement-notes" maxLength={500} rows={3} className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" {...form.register('notes')} />
          </div>
          <p className="text-sm text-muted-foreground">El importe esperado es histórico y no se recalcula al editar.</p>
          <Card className="shadow-none"><CardContent className="grid gap-2 pt-5 text-sm sm:grid-cols-3">
            <p>Esperado: <strong>{formatAmount(settlement.expectedAmount)}</strong></p>
            <p>Aceptado: <strong>{acceptedAmount === undefined ? '—' : formatAmount(acceptedAmount)}</strong></p>
            <p>Diferencia informativa: <strong>{difference === undefined ? '—' : formatMinorUnits(difference)}</strong></p>
          </CardContent></Card>
        </section>}

        {errors.root && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{errors.root.message}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={canSubmit}>{pending ? 'Guardando...' : settlement ? 'Revisar cambios' : 'Revisar liquidación'}</Button>
          <Button nativeButton={false} role="link" variant="outline" render={<Link to={settlement ? `/app/settlements/${settlement.id}` : context?.returnTo ?? '/app/settlements'} />}>Cancelar</Button>
        </div>
      </form>
    </CardContent></Card>
    <Dialog open={confirmationOpen} onOpenChange={(open) => {
      if (!pending) {
        setConfirmationOpen(open)
        if (!open) setPendingValues(null)
      }
    }}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{settlement ? 'Confirmar cambios' : 'Confirmar liquidación'}</DialogTitle>
          <DialogDescription>Revisa los importes antes de continuar. El importe esperado definitivo de una nueva liquidación sera confirmado al guardar.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 rounded-lg border p-3 text-sm">
          {settlement ? <p>Liquidación #{settlement.id} · {settlement.workDate}</p> : <p>{workDate} · Pochi {pochiId} · {selectedAssignments.map((assignment) => assignmentShiftLabel(assignment.shift)).join(' + ')}</p>}
          <p>Esperado: <strong>{expectedAmount === undefined ? 'No disponible' : formatAmount(expectedAmount)}</strong></p>
          <p>Aceptado: <strong>{pendingValues ? formatAmount(pendingValues.acceptedAmount) : 'No disponible'}</strong></p>
          {pendingValues && amountToMinorUnits(pendingValues.acceptedAmount) !== amountToMinorUnits(expectedAmount ?? settlement?.expectedAmount ?? 0)
            && <p>Justificación: {pendingValues.adjustmentReason}</p>}
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" disabled={pending} />}>Volver al formulario</DialogClose>
          <Button disabled={pending || !pendingValues} onClick={() => void saveSettlement()}>{pending ? 'Guardando...' : settlement ? 'Confirmar cambios' : 'Confirmar y crear'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <Dialog open={blocker.state === 'blocked'} onOpenChange={(open) => { if (!open && blocker.state === 'blocked') blocker.reset() }}>
      <DialogContent showCloseButton={false}><DialogHeader><DialogTitle>Descartar cambios</DialogTitle><DialogDescription>Hay datos sin guardar. ¿Quieres salir y descartarlos?</DialogDescription></DialogHeader>
        <DialogFooter><DialogClose render={<Button variant="outline" disabled={pending} />}>Seguir editando</DialogClose><Button variant="destructive" disabled={pending} onClick={() => blocker.state === 'blocked' && blocker.proceed()}>Descartar cambios</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>
}
