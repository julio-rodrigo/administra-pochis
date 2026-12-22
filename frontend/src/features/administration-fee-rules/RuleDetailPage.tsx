import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/dialog'
import { QueryError } from '../administration-management/ui'
import { errorMessage, parseId } from '../administration-management/utils'
import { authKeys } from '../auth/utils/queryKeys'
import { formatAmount } from '../settlements/utils/settlementMoney'
import { useDeactivateRule, useRule } from './hooks'

export function AdministrativeRuleDetailPage() {
  const { id: rawId } = useParams()
  const id = parseId(rawId)
  const query = useRule(id)
  const mutation = useDeactivateRule(id)
  const client = useQueryClient()
  const pending = useRef(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const rule = query.data
  async function deactivate() {
    if (pending.current || !confirming || !rule?.active) return
    pending.current = true
    setFailure(null)
    const session = client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
    try {
      await mutation.mutateAsync()
      if (session === client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) {
        setConfirming(false)
        toast.success('Regla administrativa desactivada correctamente.')
      }
    } catch (error) {
      if (session === client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) {
        const message = errorMessage(error)
        if (message) {
          setFailure(message)
          toast.error(`No fue posible desactivar la regla administrativa. ${message}`)
        }
      }
    } finally { pending.current = false }
  }
  return <section className="space-y-5"><Link className="text-primary underline" to="/app/rules/administrative">Volver a reglas</Link>
    <h1 className="text-2xl font-semibold">Detalle de regla administrativa</h1>
    {!Number.isFinite(id) && <p role="alert">Identificador de regla inválido.</p>}
    {Number.isFinite(id) && query.isPending && <p role="status">Cargando regla...</p>}
    {query.isError && <QueryError error={query.error} retry={() => void query.refetch()} />}
    {rule && !query.isError && <Card><CardHeader><CardTitle>Regla #{rule.id}</CardTitle></CardHeader><CardContent className="space-y-4">
      <dl className="grid gap-4 sm:grid-cols-2">
        <div><dt>Ámbito</dt><dd>{rule.global ? 'Global' : `Pochi ${rule.pochiIdentifier ?? rule.pochiId}`}</dd></div>
        <div><dt>Estado</dt><dd>{rule.active ? 'Activa' : 'Inactiva'}</dd></div>
        <div><dt>Un turno</dt><dd>{formatAmount(rule.oneShiftAmount)}</dd></div><div><dt>Dos turnos</dt><dd>{formatAmount(rule.twoShiftsAmount)}</dd></div>
        <div><dt>Vigencia desde</dt><dd>{rule.validFrom}</dd></div><div><dt>Vigencia hasta (inclusive)</dt><dd>{rule.validTo ?? 'Sin fin'}</dd></div>
        <div><dt>Creación</dt><dd>{rule.createdAt}</dd></div><div><dt>Actualización</dt><dd>{rule.updatedAt}</dd></div>
      </dl>
      <p className="text-sm text-muted-foreground">Desactivar una regla no es lo mismo que cerrar su vigencia. Para cambiar la fecha final, edita la regla.</p>
      <div className="flex flex-wrap gap-2"><Button nativeButton={false} disabled={mutation.isPending} render={<Link to={`/app/rules/administrative/${id}/edit`} />}>Editar{!rule.active ? ' o reactivar' : ''}</Button>
        {rule.active && <Button variant="outline" disabled={mutation.isPending} onClick={() => { setFailure(null); setConfirming(true) }}>Desactivar</Button>}</div>
    </CardContent></Card>}
    <Dialog open={confirming} onOpenChange={(open) => { if (!open && !mutation.isPending && !pending.current) setConfirming(false) }}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>¿Desactivar regla administrativa?</DialogTitle>
          <DialogDescription>La regla dejará de aplicarse a nuevos cobros, pero conservará su vigencia configurada y no modificará los cobros ya registrados.</DialogDescription>
        </DialogHeader>
        <p>Regla #{id}</p>
        {failure && <p role="alert" className="text-destructive">{failure}</p>}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" disabled={mutation.isPending} />}>Cancelar</DialogClose>
          <Button type="button" disabled={mutation.isPending || !rule?.active} onClick={() => void deactivate()}>Desactivar regla</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </section>
}
