import { isAxiosError } from 'axios'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../../../components/ui/button'
import { Skeleton } from '../../../components/ui/skeleton'
import { useDrivers } from '../../drivers/hooks/useDrivers'
import { parseSettlementId } from '../utils/parseSettlementId'
import { usePochis } from '../../pochis/hooks/usePochis'
import { useSettlement } from '../hooks/useSettlement'
import { SettlementForm } from '../components/SettlementForm'

export function SettlementFormPage() {
  const { id: idParam } = useParams()
  const editing = idParam !== undefined
  const id = parseSettlementId(idParam)
  const detail = useSettlement(id)
  const pochis = usePochis()
  const drivers = useDrivers()
  const status = isAxiosError(detail.error) ? detail.error.response?.status : undefined
  const unavailable = editing && (!Number.isFinite(id) || (status === 404 && !detail.data))
  const loading = editing
    ? !detail.data && detail.isPending && !unavailable
    : ((!pochis.data && pochis.isPending) || (!drivers.data && drivers.isPending))
  const error = editing
    ? !detail.data && detail.isError && !unavailable
    : ((!pochis.data && pochis.isError) || (!drivers.data && drivers.isError))

  function retryFailed() {
    if (editing && detail.isError) void detail.refetch()
    if (!editing && pochis.isError) void pochis.refetch()
    if (!editing && drivers.isError) void drivers.refetch()
  }

  return <section className="space-y-6">
    {unavailable
      ? <Link to="/app/settlements" className="inline-block text-sm text-primary underline-offset-4 hover:underline">Volver a liquidaciones</Link>
      : <Link to={editing && Number.isFinite(id) ? `/app/settlements/${id}` : '/app/settlements'} className="inline-block text-sm text-primary underline-offset-4 hover:underline">{editing ? 'Volver al detalle' : 'Volver a liquidaciones'}</Link>}
    {unavailable ? <p role="status" className="rounded-xl border bg-card p-4 text-sm">Liquidación no encontrada.</p> : <>
      {loading && <div role="status" aria-label="Cargando formulario" className="space-y-3"><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /></div>}
      {error && <div role="alert" className="rounded-xl border bg-card p-4 text-sm">
        <p>{status === 403 ? 'No tienes permiso para consultar esta liquidación.' : 'No fue posible cargar los datos del formulario.'}</p>
        <Button variant="outline" className="mt-3" onClick={retryFailed}>Reintentar</Button>
      </div>}
      {!editing && !loading && !error && pochis.data && drivers.data && <SettlementForm pochis={pochis.data} drivers={drivers.data} />}
      {editing && detail.data && !detail.isError && <SettlementForm key={id} settlement={detail.data} />}
    </>}
  </section>
}
