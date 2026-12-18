import { isAxiosError } from 'axios'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Button } from '../../../components/ui/button'
import { Skeleton } from '../../../components/ui/skeleton'
import { readCreationContext } from '../../../lib/navigationContext'
import { parseSettlementId } from '../utils/parseSettlementId'
import { usePochis } from '../../pochis/hooks/usePochis'
import { useSettlement } from '../hooks/useSettlement'
import { SettlementForm } from '../components/SettlementForm'

export function SettlementFormPage() {
  const { id: idParam } = useParams()
  const editing = idParam !== undefined
  const [params] = useSearchParams()
  const context = readCreationContext(params, 'workDate')
  const id = parseSettlementId(idParam)
  const detail = useSettlement(id)
  const pochis = usePochis()
  const status = isAxiosError(detail.error) ? detail.error.response?.status : undefined
  const unavailable = editing && (!Number.isFinite(id) || (status === 404 && !detail.data))
  const loading = editing
    ? !detail.data && detail.isPending && !unavailable
    : !pochis.data && pochis.isPending
  const error = editing
    ? !detail.data && detail.isError && !unavailable
    : !pochis.data && pochis.isError

  function retryFailed() {
    if (editing && detail.isError) void detail.refetch()
    if (!editing && pochis.isError) void pochis.refetch()
  }

  return <section className="space-y-6">
    {!editing && context.returnTo && <Link className="inline-block text-sm text-primary underline" to={context.returnTo}>Volver al cierre</Link>}
    {!editing && context.error && <p role="alert" className="text-sm text-destructive">{context.error}</p>}
    {unavailable
      ? <Link to="/app/settlements" className="inline-block text-sm text-primary underline-offset-4 hover:underline">Volver a liquidaciones</Link>
      : <Link to={editing && Number.isFinite(id) ? `/app/settlements/${id}` : '/app/settlements'} className="inline-block text-sm text-primary underline-offset-4 hover:underline">{editing ? 'Volver al detalle' : 'Volver a liquidaciones'}</Link>}
    {unavailable ? <p role="status" className="rounded-xl border bg-card p-4 text-sm">Liquidación no encontrada.</p> : <>
      {loading && <div role="status" aria-label="Cargando formulario" className="space-y-3"><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /></div>}
      {error && <div role="alert" className="rounded-xl border bg-card p-4 text-sm">
        <p>{status === 403 ? 'No tienes permiso para consultar esta liquidación.' : 'No fue posible cargar los datos del formulario.'}</p>
        <Button variant="outline" className="mt-3" onClick={retryFailed}>Reintentar</Button>
      </div>}
      {!editing && !loading && !error && pochis.data && <SettlementForm key={params.toString()} pochis={pochis.data} context={context} />}
      {editing && detail.data && !detail.isError && <SettlementForm key={id} settlement={detail.data} />}
    </>}
  </section>
}
