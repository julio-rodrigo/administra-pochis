import { zodResolver } from '@hookform/resolvers/zod'
import { useIsMutating, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { Button } from '../../../components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog'
import { Input } from '../../../components/ui/input'
import { authKeys } from '../../auth/utils/queryKeys'
import { formatAmount } from '../../settlements/utils/settlementMoney'
import { useUpdateSettlementRuleValidTo } from '../hooks/useSettlementRuleMutations'
import { createSettlementRuleValidToSchema } from '../schemas/settlementRule.schema'
import type { SettlementRuleResponse } from '../types/settlementRule.types'
import { ruleErrorMessage, ruleFieldErrors } from '../utils/ruleErrors'
import { settlementRuleKeys } from '../utils/queryKeys'

export function RuleValidToDialog({ rule, onClose }: Readonly<{ rule: SettlementRuleResponse; onClose: () => void }>) {
  const queryClient = useQueryClient()
  const mutation = useUpdateSettlementRuleValidTo(rule.id)
  const busy = useIsMutating({ mutationKey: settlementRuleKeys.mutation(rule.id), exact: true }) > 0
  const submitting = useRef(false)
  const [saved, setSaved] = useState(false)
  const form = useForm<{ validTo: string }>({
    resolver: zodResolver(createSettlementRuleValidToSchema(rule.validFrom)),
    defaultValues: { validTo: rule.validTo ?? '' },
  })

  async function submit(values: { validTo: string }) {
    if (submitting.current || queryClient.isMutating({ mutationKey: settlementRuleKeys.mutation(rule.id), exact: true })) return
    submitting.current = true
    form.clearErrors('root')
    const session = queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
    try {
      await mutation.mutateAsync(values)
      if (session === queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) setSaved(true)
    } catch (error: unknown) {
      if (session !== queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      const fields = ruleFieldErrors(error)
      if (typeof fields?.validTo === 'string') form.setError('validTo', { message: fields.validTo })
      if (typeof fields?.validDateRange === 'string') form.setError('validTo', { message: fields.validDateRange })
      if (fields && Object.keys(fields).length > 0
        && Object.entries(fields).every(([key, value]) => (key === 'validTo' || key === 'validDateRange') && typeof value === 'string' && value)) return
      const message = ruleErrorMessage(error)
      if (message) form.setError('root', { message })
    } finally {
      submitting.current = false
    }
  }

  return <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose() }}>
    <DialogContent showCloseButton={false}><DialogHeader>
      <DialogTitle>{saved ? 'Fecha final actualizada' : rule.validTo ? 'Ajustar vigencia' : 'Cerrar vigencia'}</DialogTitle>
      <DialogDescription>{saved
        ? 'El cierre se guardó de forma independiente. Puedes crear una regla nueva sin repetir este paso.'
        : 'Esta operación modifica la fecha final de la regla. La fecha final es inclusiva y puede cambiar la interpretación histórica.'}</DialogDescription>
    </DialogHeader>
      {saved ? <>
        <p className="text-sm">Si la creación de la nueva regla falla, puede quedar un intervalo sin regla. Corrige los datos y vuelve a intentar la creación sin repetir el cierre.</p>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cerrar</Button>
          <Button nativeButton={false} role="link" render={<Link to="/app/rules/settlement-rules/new" />}>Crear nueva regla</Button></DialogFooter>
      </> : <form className="space-y-4" noValidate onSubmit={(event) => void form.handleSubmit(submit)(event)}>
        <div className="grid gap-1 text-sm"><p>Regla #{rule.id} · {rule.pochiId === null ? 'General' : rule.pochiEconomicNumber ?? `Pochi #${rule.pochiId}`}</p>
          <p>{rule.shiftCount} turno(s) · {formatAmount(rule.amount)}</p><p>Inicio: {rule.validFrom} · Fin actual: {rule.validTo ?? 'Sin fecha final'}</p></div>
        <div className="grid gap-1.5"><label htmlFor="rule-close-date" className="text-sm font-medium">Nueva fecha final *</label>
          <Input id="rule-close-date" type="date" disabled={busy} aria-required="true" aria-invalid={Boolean(form.formState.errors.validTo)} aria-describedby="rule-close-help" {...form.register('validTo')} />
          <p id="rule-close-help" className="text-sm text-muted-foreground">La regla se aplica también el último día. Una regla sucesora debe comenzar después de esa fecha.</p>
          {form.formState.errors.validTo && <p role="alert" className="text-sm text-destructive">{form.formState.errors.validTo.message}</p>}
        </div>
        {form.formState.errors.root && <p role="alert" className="text-sm text-destructive">{form.formState.errors.root.message}</p>}
        <DialogFooter><DialogClose render={<Button type="button" variant="outline" disabled={busy} />}>Cancelar</DialogClose>
          <Button type="submit" disabled={busy}>{busy ? 'Guardando...' : 'Confirmar fecha final'}</Button></DialogFooter>
      </form>}
    </DialogContent>
  </Dialog>
}
