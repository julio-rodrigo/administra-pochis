import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { PochiSelect, QueryError } from '../administration-management/ui'
import { errorMessage, parseId } from '../administration-management/utils'
import { authKeys } from '../auth/utils/queryKeys'
import { usePochis } from '../pochis/hooks/usePochis'
import { useCreateRule, useRule, useUpdateRule } from './hooks'
import { ruleFormSchema } from './schemas'
import type { AdministrationFeeRule } from './types'

function RuleForm({ rule }: Readonly<{ rule?: AdministrationFeeRule }>) {
  const [originalRule] = useState(rule)
  const navigate = useNavigate()
  const client = useQueryClient()
  const pochis = usePochis()
  const create = useCreateRule()
  const update = useUpdateRule(originalRule?.id ?? NaN)
  const pending = useRef(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [validation, setValidation] = useState<string[]>([])
  const busy = create.isPending || update.isPending
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current) return
    const data = new FormData(event.currentTarget)
    const parsed = ruleFormSchema.safeParse({
      pochiId: originalRule ? String(originalRule.pochiId ?? '') : String(data.get('pochiId') ?? ''),
      oneShiftAmount: originalRule ? String(originalRule.oneShiftAmount) : data.get('oneShiftAmount'),
      twoShiftsAmount: originalRule ? String(originalRule.twoShiftsAmount) : data.get('twoShiftsAmount'),
      validFrom: originalRule ? originalRule.validFrom : data.get('validFrom'), validTo: data.get('validTo'),
      active: originalRule ? data.get('active') === 'true' : true,
    })
    if (!parsed.success) { setValidation(parsed.error.issues.map((issue) => issue.message)); return }
    setValidation([])
    pending.current = true
    setFailure(null)
    const session = client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
    const v = parsed.data
    const values = { oneShiftAmount: originalRule ? originalRule.oneShiftAmount : Number(v.oneShiftAmount), twoShiftsAmount: originalRule ? originalRule.twoShiftsAmount : Number(v.twoShiftsAmount), validFrom: originalRule ? originalRule.validFrom : v.validFrom, validTo: v.validTo || null }
    try {
      const result = originalRule ? await update.mutateAsync({ ...values, active: v.active })
        : await create.mutateAsync({ ...values, pochiId: v.pochiId ? Number(v.pochiId) : null })
      if (session === client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) navigate(`/app/rules/administrative/${result.id}`)
    } catch (error) {
      if (session === client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) setFailure(errorMessage(error))
    } finally { pending.current = false }
  }
  return <form onSubmit={(event) => void submit(event)} className="space-y-4 rounded-xl border p-4 shadow-lg">
    <div className="grid gap-4 sm:grid-cols-2">
      {originalRule ? <div className="text-sm">Ámbito fijo<p>{originalRule.global ? 'Global' : `Pochi ${originalRule.pochiIdentifier ?? originalRule.pochiId}`}</p></div>
        : <label className="grid gap-2 text-sm">Ámbito<PochiSelect name="pochiId" emptyLabel="Global" /></label>}
      <label className="grid gap-2 text-sm">Importe por un turno<Input name="oneShiftAmount" inputMode="decimal" defaultValue={originalRule?.oneShiftAmount.toFixed(2) ?? ''} readOnly={!!originalRule} className={originalRule ? 'bg-muted/50' : undefined} required /></label>
      <label className="grid gap-2 text-sm">Importe por dos turnos<Input name="twoShiftsAmount" inputMode="decimal" defaultValue={originalRule?.twoShiftsAmount.toFixed(2) ?? ''} readOnly={!!originalRule} className={originalRule ? 'bg-muted/50' : undefined} required /></label>
      <label className="grid gap-2 text-sm">Vigente desde<Input name="validFrom" type="date" defaultValue={originalRule?.validFrom ?? ''} readOnly={!!originalRule} className={originalRule ? 'bg-muted/50' : undefined} required /></label>
      <label className="grid gap-2 text-sm">Vigente hasta (inclusive, opcional)<Input name="validTo" type="date" defaultValue={originalRule?.validTo ?? ''} /></label>
      {originalRule && <label className="grid gap-2 text-sm">Estado<select name="active" defaultValue={String(originalRule.active)} className="h-9 rounded-md border bg-background px-3"><option value="true">Activa</option><option value="false">Inactiva</option></select></label>}
    </div>
    <p className="text-sm text-muted-foreground">Los extremos de vigencia son inclusivos. Cerrar la vigencia mediante una fecha final no desactiva la regla; al reactivarla el servidor valida traslapes.</p>
    {validation.length > 0 && <ul role="alert" className="text-destructive">{validation.map((message, index) => <li key={index}>{message}</li>)}</ul>}
    {failure && <p role="alert" className="text-destructive">{failure}</p>}
    <Button type="submit" disabled={busy || (!originalRule && (pochis.isPending || pochis.isError))}>{busy ? 'Guardando...' : originalRule ? 'Guardar cambios' : 'Crear regla activa'}</Button>
  </form>
}

export function AdministrativeRuleFormPage() {
  const { id: rawId } = useParams()
  const editing = rawId !== undefined
  const id = parseId(rawId)
  const query = useRule(id)
  return <section className="space-y-5">
    <Link className="text-primary underline" to={editing && Number.isFinite(id) ? `/app/rules/administrative/${id}` : '/app/rules/administrative'}>Volver</Link>
    <h1 className="text-2xl font-semibold">{editing ? 'Editar regla administrativa' : 'Nueva regla administrativa'}</h1>
    {editing && !Number.isFinite(id) && <p role="alert">Identificador de regla inválido.</p>}
    {editing && Number.isFinite(id) && query.isPending && <p role="status">Cargando regla...</p>}
    {editing && query.isError && <QueryError error={query.error} retry={() => void query.refetch()} />}
    {!editing ? <RuleForm /> : query.data && !query.isError ? <RuleForm key={id} rule={query.data} /> : null}
  </section>
}
