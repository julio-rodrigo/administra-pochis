import { zodResolver } from '@hookform/resolvers/zod'
import { useIsMutating, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Link, useBlocker, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/button'
import { Card, CardContent } from '../../../components/ui/card'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog'
import { Input } from '../../../components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../components/ui/select'
import { authKeys } from '../../auth/utils/queryKeys'
import type { PochiResponse } from '../../pochis/types/pochi.types'
import { amountInputValue } from '../../settlements/utils/settlementMoney'
import { useCreateSettlementRule, useUpdateSettlementRule } from '../hooks/useSettlementRuleMutations'
import { createSettlementRuleFormSchema } from '../schemas/settlementRule.schema'
import type { SettlementRuleFormInput, SettlementRuleFormOutput } from '../schemas/settlementRule.schema'
import type { SettlementRuleResponse } from '../types/settlementRule.types'
import { ruleErrorMessage, ruleFieldErrors } from '../utils/ruleErrors'
import { settlementRuleKeys } from '../utils/queryKeys'

const scopeOptions = [{ value: 'GENERAL', label: 'General' }, { value: 'SPECIFIC', label: 'Específica' }]
const shiftOptions = [{ value: '1', label: '1 turno' }, { value: '2', label: '2 turnos' }]

export function SettlementRuleForm({ rule, pochis, pochiLoading }: Readonly<{ rule?: SettlementRuleResponse; pochis: PochiResponse[]; pochiLoading: boolean }>) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const create = useCreateSettlementRule()
  const update = useUpdateSettlementRule(rule?.id)
  const mutationKey = settlementRuleKeys.mutation(rule?.id)
  const otherMutationPending = useIsMutating({ mutationKey, exact: true }) > 0
  const submitting = useRef(false)
  const allowNavigation = useRef(false)
  const [pendingValues, setPendingValues] = useState<SettlementRuleFormOutput | null>(null)
  const form = useForm<SettlementRuleFormInput, unknown, SettlementRuleFormOutput>({
    resolver: zodResolver(createSettlementRuleFormSchema),
    defaultValues: {
      scope: rule?.pochiId == null ? 'GENERAL' : 'SPECIFIC',
      pochiId: rule?.pochiId ?? null,
      shiftCount: rule?.shiftCount === 1 || rule?.shiftCount === 2 ? rule.shiftCount : undefined,
      amount: rule ? amountInputValue(rule.amount) : '',
      validFrom: rule?.validFrom ?? '',
      validTo: rule?.validTo ?? '',
    },
  })
  const scope = useWatch({ control: form.control, name: 'scope' })
  const { errors, isDirty } = form.formState
  const pending = form.formState.isSubmitting || otherMutationPending
  const blocker = useBlocker(({ currentLocation, nextLocation }) => !allowNavigation.current && isDirty
    && nextLocation.pathname !== '/login' && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (!isDirty) return
    const preventUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', preventUnload)
    return () => window.removeEventListener('beforeunload', preventUnload)
  }, [isDirty])

  const missingPochi = rule?.pochiId != null && !pochis.some((pochi) => pochi.id === rule.pochiId)
  const pochiOptions = [
    ...(missingPochi ? [{ value: String(rule.pochiId), label: `${rule.pochiEconomicNumber ?? `Pochi #${rule.pochiId}`} (no disponible)` }] : []),
    ...pochis.map((pochi) => ({ value: String(pochi.id), label: `${pochi.economicNumber}${pochi.active ? '' : ' (inactivo)'}` })),
  ]

  async function save(values: SettlementRuleFormOutput) {
    if (submitting.current || queryClient.isMutating({ mutationKey, exact: true })) return
    submitting.current = true
    form.clearErrors('root')
    const session = queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
    try {
      const saved = rule ? await update.mutateAsync(values) : await create.mutateAsync(values)
      if (session !== queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      setPendingValues(null)
      toast.success(rule ? 'Regla actualizada.' : 'Regla creada.')
      allowNavigation.current = true
      void navigate(`/app/rules/settlement-rules/${saved.id}`, { replace: true })
    } catch (error: unknown) {
      if (session !== queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      setPendingValues(null)
      const fields = ruleFieldErrors(error)
      const names = ['pochiId', 'shiftCount', 'amount', 'validFrom', 'validTo'] as const
      let mapped = 0
      for (const name of names) {
        const message = fields?.[name]
        if (typeof message === 'string' && message) {
          if (name === 'pochiId' && scope === 'GENERAL') form.setError('root', { message })
          else form.setError(name, { message })
          mapped++
        }
      }
      if (typeof fields?.validDateRange === 'string') {
        form.setError('validTo', { message: fields.validDateRange })
        mapped++
      }
      if (fields && mapped > 0 && mapped === Object.keys(fields).length) return
      const message = ruleErrorMessage(error)
      if (message) { form.setError('root', { message }); toast.error(message) }
    } finally {
      submitting.current = false
    }
  }

  function onSubmit(values: SettlementRuleFormOutput) {
    if (rule) setPendingValues(values)
    else void save(values)
  }

  return <>
    {rule ? <p className="rounded-lg border border-orange-300 bg-orange-50 p-3 text-sm text-orange-950">Modificar una regla puede alterar su interpretación histórica. El backend no impide editar una regla utilizada ni conserva versiones anteriores.</p>
      : <p className="shadow-lg rounded-lg border p-3 text-sm">Para cambiar una tarifa, cierra la vigencia anterior y crea una regla nueva por separado. Si la creación falla después del cierre, puede quedar un intervalo sin regla; corrige los datos y vuelve a intentar sin repetir el cierre. La nueva vigencia comienza después del último día de la anterior.</p>}
    <Card className="shadow-lg"><CardContent>
      <form className="grid gap-4" noValidate onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}>
        <div className="grid gap-1.5"><label htmlFor="rule-scope" className="text-sm font-medium">Tipo de regla *</label>
          <Controller control={form.control} name="scope" render={({ field }) => <Select items={scopeOptions} value={field.value} onValueChange={(value) => {
            if (value === 'GENERAL' || value === 'SPECIFIC') {
              field.onChange(value)
              if (value === 'GENERAL') form.setValue('pochiId', null, { shouldDirty: true, shouldValidate: true })
            }
          }}><SelectTrigger id="rule-scope" className="w-full" disabled={pending}><SelectValue /></SelectTrigger>
            <SelectContent>{scopeOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
          </Select>} />
        </div>
        {scope === 'SPECIFIC' && <div className="grid gap-1.5"><label htmlFor="rule-pochi" className="text-sm font-medium">Pochi *</label>
          <Controller control={form.control} name="pochiId" render={({ field }) => <Select items={pochiOptions} value={field.value === null ? null : String(field.value)} onValueChange={(value) => field.onChange(value ? Number(value) : null)}>
            <SelectTrigger id="rule-pochi" ref={field.ref} onBlur={field.onBlur} className="w-full" disabled={pending} aria-required="true" aria-invalid={Boolean(errors.pochiId)} aria-describedby={errors.pochiId ? 'rule-pochi-error' : undefined}><SelectValue placeholder="Selecciona un Pochi" /></SelectTrigger>
            <SelectContent>{pochiOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
          </Select>} />
          {errors.pochiId && <p id="rule-pochi-error" role="alert" className="text-sm text-destructive">{errors.pochiId.message}</p>}
          {missingPochi && <p className="text-sm text-muted-foreground">El Pochi histórico no aparece en las opciones actuales; se conserva su identificador.</p>}
          {!pochiOptions.length && !pochiLoading && <p role="status" className="text-sm text-muted-foreground">No hay Pochis disponibles.</p>}
        </div>}
        <div className="grid gap-1.5"><label htmlFor="rule-shifts" className="text-sm font-medium">Turnos *</label>
          <Controller control={form.control} name="shiftCount" render={({ field }) => <Select items={shiftOptions} value={field.value ? String(field.value) : null} onValueChange={(value) => field.onChange(value ? Number(value) : undefined)}>
            <SelectTrigger id="rule-shifts" ref={field.ref} onBlur={field.onBlur} className="w-full" disabled={pending} aria-required="true" aria-invalid={Boolean(errors.shiftCount)} aria-describedby={errors.shiftCount ? 'rule-shifts-error' : undefined}><SelectValue placeholder="Selecciona turnos" /></SelectTrigger>
            <SelectContent>{shiftOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
          </Select>} />
          {errors.shiftCount && <p id="rule-shifts-error" role="alert" className="text-sm text-destructive">{errors.shiftCount.message}</p>}
        </div>
        <div className="grid gap-1.5"><label htmlFor="rule-amount" className="text-sm font-medium">Importe *</label>
          <Input id="rule-amount" inputMode="decimal" disabled={pending} aria-required="true" aria-invalid={Boolean(errors.amount)} aria-describedby={errors.amount ? 'rule-amount-error' : undefined} {...form.register('amount')} />
          {errors.amount && <p id="rule-amount-error" role="alert" className="text-sm text-destructive">{errors.amount.message}</p>}
        </div>
        <div className="grid gap-1.5"><label htmlFor="rule-from" className="text-sm font-medium">Inicio de vigencia *</label>
          <Input id="rule-from" type="date" disabled={pending} aria-required="true" aria-invalid={Boolean(errors.validFrom)} aria-describedby={errors.validFrom ? 'rule-from-error' : undefined} {...form.register('validFrom')} />
          {errors.validFrom && <p id="rule-from-error" role="alert" className="text-sm text-destructive">{errors.validFrom.message}</p>}
        </div>
        <div className="grid gap-1.5"><label htmlFor="rule-to" className="text-sm font-medium">Fin de vigencia</label>
          <Input id="rule-to" type="date" disabled={pending} aria-invalid={Boolean(errors.validTo)} aria-describedby={errors.validTo ? 'rule-to-error' : 'rule-to-help'} {...form.register('validTo')} />
          <p id="rule-to-help" className="text-sm text-muted-foreground">Deja vacío para una regla sin fecha final. Las fechas son inclusivas.</p>
          {errors.validTo && <p id="rule-to-error" role="alert" className="text-sm text-destructive">{errors.validTo.message}</p>}
        </div>
        {errors.root && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{errors.root.message}</p>}
        <div className="flex flex-wrap gap-2"><Button type="submit" disabled={pending}>{pending ? 'Guardando...' : rule ? 'Revisar cambios' : 'Crear regla'}</Button>
          <Button nativeButton={false} role="link" variant="outline" render={<Link to={rule ? `/app/rules/settlement-rules/${rule.id}` : '/app/rules/settlement-rules'} />}>Cancelar</Button></div>
      </form>
    </CardContent></Card>
    <Dialog open={pendingValues !== null} onOpenChange={(open) => { if (!open && !pending) setPendingValues(null) }}>
      <DialogContent showCloseButton={false}><DialogHeader><DialogTitle>Confirmar cambios</DialogTitle><DialogDescription>Modificar esta regla puede alterar su interpretación histórica. Revisa los cambios antes de guardar.</DialogDescription></DialogHeader>
        {pendingValues && <div className="grid gap-1 text-sm"><p>Ámbito: {pendingValues.pochiId === null ? 'General' : `Pochi #${pendingValues.pochiId}`}</p><p>Turnos: {pendingValues.shiftCount} · Importe: {pendingValues.amount}</p><p>Vigencia: {pendingValues.validFrom} a {pendingValues.validTo ?? 'sin fecha final'}</p></div>}
        <DialogFooter><DialogClose render={<Button variant="outline" disabled={pending} />}>Volver</DialogClose><Button disabled={pending} onClick={() => pendingValues && void save(pendingValues)}>{pending ? 'Guardando...' : 'Confirmar cambios'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
    <Dialog open={blocker.state === 'blocked'} onOpenChange={(open) => { if (!open && blocker.state === 'blocked') blocker.reset() }}>
      <DialogContent showCloseButton={false}><DialogHeader><DialogTitle>Descartar cambios</DialogTitle><DialogDescription>Hay datos sin guardar. ¿Quieres salir y descartarlos?</DialogDescription></DialogHeader>
        <DialogFooter><DialogClose render={<Button variant="outline" disabled={pending} />}>Seguir editando</DialogClose><Button variant="destructive" disabled={pending} onClick={() => blocker.state === 'blocked' && blocker.proceed()}>Descartar cambios</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>
}
