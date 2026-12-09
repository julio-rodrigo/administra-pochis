import { isAxiosError } from 'axios'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../../../components/ui/button'
import { Skeleton } from '../../../components/ui/skeleton'
import { DriverForm } from '../components/DriverForm'
import { useDriver } from '../hooks/useDriver'
import { parseDriverId } from '../utils/parseDriverId'

export function DriverFormPage() {
  const { id: idParam } = useParams()
  const editing = idParam !== undefined
  const id = parseDriverId(idParam)
  const validId = !Number.isNaN(id)
  const detail = useDriver(id)
  const detailStatus = isAxiosError(detail.error) ? detail.error.response?.status : undefined
  const unavailable = editing && (!validId || detailStatus === 404 || detailStatus === 409)
  const ready = !editing || (detail.data && !detail.isError)

  return (
    <section className="space-y-6">
      <Link to={editing && validId ? `/app/drivers/${id}` : '/app/drivers'} className="inline-block text-sm text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
        {editing && validId ? 'Volver al detalle' : 'Volver al listado'}
      </Link>
      <h1 className="p-3 border shadow-lg rounded-lg text-2xl font-semibold tracking-tight md:text-3xl">{editing ? 'Editar conductor' : 'Nuevo conductor'}</h1>
      {unavailable ? (
        <div role="status" className="rounded-xl border bg-card p-4 text-sm">
          <p>Conductor no encontrado.</p>
          {validId && detailStatus === 404 && <Button variant="outline" className="mt-3" onClick={() => void detail.refetch()}>Reintentar</Button>}
        </div>
      ) : (
        <>
          {editing && detail.isPending && (
            <div role="status" aria-label="Cargando formulario" className="space-y-3">
              <span className="sr-only">Cargando formulario...</span>
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          )}
          {editing && detail.isError && !unavailable && (
            <div role="alert" className="rounded-xl border bg-card p-4 text-sm">
              <p>{detailStatus === 403 ? 'No tienes permiso para consultar este conductor.' : 'No fue posible cargar el conductor.'}</p>
              <Button variant="outline" className="mt-3" onClick={() => void detail.refetch()}>Reintentar</Button>
            </div>
          )}
          {ready && <DriverForm key={editing ? id : 'new'} driver={editing ? detail.data : undefined} />}
        </>
      )}
    </section>
  )
}
