import { useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '../../components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/dialog'
import { Input } from '../../components/ui/input'
import { readCreationContext } from '../../lib/navigationContext'
import { PochiSelect, QueryError } from '../administration-management/ui'
import { errorMessage } from '../administration-management/utils'
import { useRule } from '../administration-fee-rules/hooks'
import { authKeys } from '../auth/utils/queryKeys'
import { usePochis } from '../pochis/hooks/usePochis'
import { amountToMinorUnits, formatAmount } from '../settlements/utils/settlementMoney'
import { useChargePreview, useCreateCharge } from './hooks'
import { chargeFormSchema, chargeSelectionSchema } from './schemas'
import type { AdministrationChargeCreate, AdministrationChargePreviewReason } from './types'

const reasonMessages: Record<AdministrationChargePreviewReason, string> = {
  CHARGE_ALREADY_EXISTS: 'Ya existe un cobro administrativo para este Pochi y fecha.',
  WEEK_CLOSED: 'La semana está cerrada y no permite registrar el cobro.',
  POCHI_DAILY_STATUS: 'El estado diario del Pochi impide registrar el cobro.',
  NO_ASSIGNMENTS: 'No hay asignaciones para este Pochi y fecha.',
  INVALID_ASSIGNMENTS: 'Las asignaciones del día no tienen turnos válidos.',
  SETTLEMENT_MISSING: 'Falta una liquidación para una asignación del día.',
  SETTLEMENT_ALREADY_LINKED: 'Una liquidación ya está asociada a otro cobro administrativo.',
  RULE_NOT_FOUND: 'No existe una regla administrativa aplicable.',
  RULE_OVERLAP: 'Hay reglas administrativas aplicables superpuestas.',
  NON_POSITIVE_SUGGESTED_AMOUNT: 'La regla aplicable no tiene un importe sugerido positivo.',
}

type Draft = {
  request: AdministrationChargeCreate
  pochiLabel: string
  displayedAmount: number
  previewUpdatedAt: number
}

export function ChargeCreatePage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [context] = useState(() => readCreationContext(params, 'chargeDate'))
  const [pochiId, setPochiId] = useState(context.pochiId ? String(context.pochiId) : '')
  const [chargeDate, setChargeDate] = useState(context.date)
  const client = useQueryClient()
  const mutation = useCreateCharge()
  const pochis = usePochis()
  const pending = useRef(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [validation, setValidation] = useState<Record<string, string>>({})
  const [draft, setDraft] = useState<Draft | null>(null)
  const parsedSelection = chargeSelectionSchema.safeParse({ pochiId, chargeDate })
  const selection = parsedSelection.success ? parsedSelection.data : null
  const preview = useChargePreview(selection)
  const currentPreview = selection && preview.data?.pochiId === selection.pochiId
    && preview.data.chargeDate === selection.chargeDate ? preview.data : undefined
  const mismatchedPreview = !!selection && !!preview.data && !currentPreview
  const visiblePreview = !preview.isFetching && !preview.isError ? currentPreview : undefined
  const rule = useRule(visiblePreview?.ruleId ?? NaN)
  const matchingRule = rule.data?.id === visiblePreview?.ruleId ? rule.data : undefined
  const rulePochiIdentifier = matchingRule?.pochiIdentifier?.trim()
    || pochis.data?.find((pochi) => pochi.id === matchingRule?.pochiId)?.economicNumber
  const ruleScope = !rule.isFetching && !rule.isError && matchingRule
    ? matchingRule.global === true ? 'Global'
      : matchingRule.global === false && matchingRule.pochiId === visiblePreview?.pochiId && rulePochiIdentifier
        ? `Específica del Pochi ${rulePochiIdentifier}` : null
    : null
  const ready = !!currentPreview?.available && currentPreview.suggestedAmount !== null
    && !preview.isFetching && !preview.isError

  function onFormChange(event: FormEvent<HTMLFormElement>) {
    const target = event.target
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement)) return
    if (target.name === 'pochiId') { setPochiId(target.value); setDraft(null) }
    if (target.name === 'chargeDate') { setChargeDate(target.value); setDraft(null) }
    setValidation((previous) => {
      const next = { ...previous }
      delete next[target.name]
      return next
    })
    setFailure(null)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current || !ready || !currentPreview || currentPreview.suggestedAmount === null) return
    const parsed = chargeFormSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)))
    if (!parsed.success) {
      const errors: Record<string, string> = {}
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0])
        errors[field] ??= issue.message
      }
      setValidation(errors)
      return
    }
    const { pochiId: selectedId, chargeDate: date, amount, note } = parsed.data
    if (selectedId !== currentPreview.pochiId || date !== currentPreview.chargeDate) return
    if (amount && amountToMinorUnits(amount) !== amountToMinorUnits(currentPreview.suggestedAmount) && !note) {
      setValidation({ note: 'Agrega una nota que justifique el ajuste.' })
      return
    }
    setValidation({})
    setFailure(null)
    setDraft({
      request: { pochiId: selectedId, chargeDate: date, ...(amount && { amount: Number(amount) }), ...(note && { note }) },
      pochiLabel: pochis.data?.find((pochi) => pochi.id === selectedId)?.economicNumber ?? `#${selectedId}`,
      displayedAmount: amount ? Number(amount) : currentPreview.suggestedAmount,
      previewUpdatedAt: preview.dataUpdatedAt,
    })
  }

  async function confirmCreation() {
    if (pending.current || !draft || !ready || preview.dataUpdatedAt !== draft.previewUpdatedAt
      || selection?.pochiId !== draft.request.pochiId || selection.chargeDate !== draft.request.chargeDate) return
    pending.current = true
    setFailure(null)
    const session = client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
    try {
      const result = await mutation.mutateAsync(draft.request)
      if (session !== client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      setDraft(null)
      toast.success('Cobro administrativo registrado.')
      if (amountToMinorUnits(result.amount) !== amountToMinorUnits(draft.displayedAmount)) {
        toast.warning(`El importe registrado es ${formatAmount(result.amount)}; el backend recalculó el cobro.`)
      }
      void navigate(`/app/charges/${result.id}`)
    } catch (error) {
      if (session !== client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      setDraft(null)
      const message = errorMessage(error)
      if (message) { setFailure(message); toast.error(message) }
      if (isAxiosError(error) && error.response?.status === 409) void preview.refetch()
    } finally { pending.current = false }
  }

  return <section className="space-y-5">
    <Link className="text-primary underline" to="/app/charges">Volver a cobros</Link>
    <h1 className="text-2xl font-semibold">Nuevo cobro administrativo</h1>
    {context.error && <p role="alert" className="text-destructive">{context.error}</p>}
    <form onSubmit={submit} onChange={onFormChange} className="space-y-4 rounded-xl border p-4 shadow-lg">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-2 text-sm">Pochi<PochiSelect name="pochiId" defaultValue={context.pochiId ? String(context.pochiId) : ''} disabled={mutation.isPending} required emptyLabel="Selecciona un Pochi" />{validation.pochiId && <span role="alert" className="text-destructive">{validation.pochiId}</span>}</label>
        <label className="grid gap-2 text-sm">Fecha<Input name="chargeDate" type="date" defaultValue={context.date} disabled={mutation.isPending} required />{validation.chargeDate && <span role="alert" className="text-destructive">{validation.chargeDate}</span>}</label>
      </div>
      <div className="space-y-2 rounded-lg border border-2 p-3" aria-label="Vista previa del cobro">
        {!selection && <p>Selecciona un Pochi y una fecha válida para consultar la vista previa.</p>}
        {selection && preview.isFetching && <p role="status">Consultando vista previa...</p>}
        {selection && preview.isError && <QueryError error={preview.error} retry={() => void preview.refetch()} />}
        {mismatchedPreview && <div role="alert"><p>La vista previa no corresponde a la selección actual.</p><Button type="button" variant="outline" onClick={() => void preview.refetch()}>Reintentar</Button></div>}
        {visiblePreview && <>
          <p>Disponibilidad: {visiblePreview.available ? 'Disponible' : 'No disponible'}</p>
          {visiblePreview.ruleId !== null && <>
            <p>Regla aplicada: #{visiblePreview.ruleId}{ruleScope && ` (${ruleScope})`}</p>
            {rule.isFetching && <p role="status">Consultando ámbito de la regla...</p>}
            {!rule.isFetching && !ruleScope && <p role="alert">No fue posible obtener el ámbito de la regla.</p>}
          </>}
          {visiblePreview.shiftCount !== null && <p>Turnos: {visiblePreview.shiftCount}</p>}
          {visiblePreview.suggestedAmount !== null && <p className='text-lg font-bold text-orange-900'>Importe sugerido: {formatAmount(visiblePreview.suggestedAmount)}</p>}
          {visiblePreview.reason && <p role="alert">{reasonMessages[visiblePreview.reason]}</p>}
        </>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-2 text-sm">
          Otro importe opcional
          <Input
            name="amount"
            inputMode="decimal"
            disabled={mutation.isPending}
            aria-invalid={!!validation.amount} />
          {
            validation.amount &&
            <span role="alert" className="text-destructive">
              {validation.amount}
            </span>
          }
        </label>
        <label className="grid gap-2 text-sm">
          Nota opcional
          <textarea
            name="note"
            maxLength={500}
            disabled={mutation.isPending}
            aria-invalid={!!validation.note}
            className="min-h-10 rounded-md border border-2 p-2" />
          {
            validation.note &&
            <span role="alert" className="text-destructive">{validation.note}
            </span>
          }
        </label>
      </div>
      <p className="text-sm text-muted-foreground">
        Deja el importe vacío para aceptar el sugerido. Si lo ajustas, 
        agrega una nota. La vista previa no garantiza el registro: 
        el servidor vuelve a validar y calcular al guardar.
        </p>
      {failure && <p role="alert" className="text-destructive">{failure}</p>}
      <Button type="submit" disabled={!ready || mutation.isPending || pochis.isPending || pochis.isError}>{mutation.isPending ? 'Guardando...' : 'Crear cobro'}</Button>
    </form>
    <Dialog open={draft !== null} onOpenChange={(open) => { if (!open && !mutation.isPending && !pending.current) setDraft(null) }}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Confirmar creación del cobro</DialogTitle>
          <DialogDescription>El cobro no podrá editarse ni cancelarse desde la aplicación. La vista previa no garantiza que se pueda registrar.</DialogDescription>
        </DialogHeader>
        {draft && <dl className="grid gap-2">
          <div><dt>Pochi</dt><dd>{draft.pochiLabel}</dd></div>
          <div><dt>Fecha</dt><dd>{draft.request.chargeDate}</dd></div>
          <div><dt>Importe a registrar</dt><dd>{formatAmount(draft.displayedAmount)}</dd></div>
        </dl>}
        {draft && preview.dataUpdatedAt !== draft.previewUpdatedAt && <p role="alert">La vista previa cambió. Cancela y revisa el cobro de nuevo.</p>}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" disabled={mutation.isPending} />}>Cancelar</DialogClose>
          <Button type="button" disabled={mutation.isPending || !ready || !draft || preview.dataUpdatedAt !== draft.previewUpdatedAt} onClick={() => void confirmCreation()}>{mutation.isPending ? 'Guardando...' : 'Confirmar creación'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </section>
}
