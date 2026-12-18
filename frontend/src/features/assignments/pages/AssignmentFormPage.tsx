import { isAxiosError } from 'axios'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Button } from '../../../components/ui/button'
import { Skeleton } from '../../../components/ui/skeleton'
import { readCreationContext } from '../../../lib/navigationContext'
import { useDrivers } from '../../drivers/hooks/useDrivers'
import { parseDriverId } from '../../drivers/utils/parseDriverId'
import { usePochis } from '../../pochis/hooks/usePochis'
import { AssignmentForm } from '../components/AssignmentForm'
import { useAssignment } from '../hooks/useAssignment'

export function AssignmentFormPage() {
  const { id: idParam } = useParams()
  const editing = idParam !== undefined
  const [params] = useSearchParams()
  const context = readCreationContext(params, 'assignmentDate')
  const id = parseDriverId(idParam)
  const detail = useAssignment(id)
  const pochis = usePochis()
  const drivers = useDrivers()
  const status = isAxiosError(detail.error) ? detail.error.response?.status : undefined
  const unavailable = editing && (!Number.isFinite(id) || (status === 404 && !detail.data))
  const loading = (!pochis.data && pochis.isPending) || (!drivers.data && drivers.isPending) || (editing && !detail.data && detail.isPending && !unavailable)
  const error = (!pochis.data && pochis.isError) || (!drivers.data && drivers.isError) || (editing && !detail.data && detail.isError && !unavailable)
  const refreshError = !error && (pochis.isError || drivers.isError || (editing && detail.isError))

  function retryFailed() {
    if (pochis.isError) void pochis.refetch()
    if (drivers.isError) void drivers.refetch()
    if (editing && detail.isError) void detail.refetch()
  }

  return <section className="space-y-6">
    <Link to={!editing && context.returnTo ? context.returnTo : editing && Number.isFinite(id) ? `/app/assignments/${id}` : '/app/assignments'} className="inline-block text-sm text-primary underline-offset-4 hover:underline">{!editing && context.returnTo ? 'Volver al cierre' : editing ? 'Volver al detalle' : 'Volver al historial'}</Link>
    <h1 className="rounded-lg border p-3 text-2xl font-semibold tracking-tight shadow-lg md:text-3xl">{editing ? 'Editar asignación' : 'Nueva asignación'}</h1>
    {!editing && context.error && <p role="alert" className="text-sm text-destructive">{context.error}</p>}
    {unavailable ? <p role="status" className="rounded-xl border bg-card p-4 text-sm">Asignación no encontrada.</p> : <>
      {loading && <div role="status" aria-label="Cargando formulario" className="space-y-3"><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /></div>}
      {error && <div role="alert" className="rounded-xl border bg-card p-4 text-sm">
        <p>{status === 403 ? 'No tienes permiso para consultar esta asignación.' : 'No fue posible cargar los datos del formulario.'}</p>
        <Button variant="outline" className="mt-3" onClick={retryFailed}>Reintentar</Button>
      </div>}
      {refreshError && <div role="alert" className="rounded-xl border bg-card p-4 text-sm">
        <p>No fue posible actualizar los datos. Se conservan los valores del formulario.</p>
        <Button variant="outline" className="mt-3" onClick={retryFailed}>Reintentar</Button>
      </div>}
      {!loading && !error && pochis.data && drivers.data && (!editing || detail.data) && <AssignmentForm key={editing ? id : params.toString()} assignment={editing ? detail.data : undefined} pochis={pochis.data} drivers={drivers.data} context={editing ? undefined : context} />}
    </>}
  </section>
}
