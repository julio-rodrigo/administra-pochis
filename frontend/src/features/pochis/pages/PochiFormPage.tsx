import { isAxiosError } from 'axios'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../../../components/ui/button'
import { Skeleton } from '../../../components/ui/skeleton'
import { useCurrentUser } from '../../auth/hooks/useCurrentUser'
import { PochiForm } from '../components/PochiForm'
import { usePochi } from '../hooks/usePochi'
import { usePochiOwnerOptions } from '../hooks/usePochiOwnerOptions'
import { parsePochiId } from '../utils/parsePochiId'

export function PochiFormPage() {
  const { id: idParam } = useParams()
  const editing = idParam !== undefined
  const id = parsePochiId(idParam)
  const validId = !Number.isNaN(id)
  const { data: user } = useCurrentUser()
  const detail = usePochi(id)
  const users = usePochiOwnerOptions(!editing || validId ? user?.role ?? 'OWNER' : 'OWNER')
  const detailStatus = isAxiosError(detail.error) ? detail.error.response?.status : undefined
  const usersStatus = isAxiosError(users.error) ? users.error.response?.status : undefined
  const notFound = editing && (!validId || detailStatus === 404)
  const detailLoading = editing && detail.isPending
  const ready = users.data && !users.isError && (!editing || (detail.data && !detail.isError))

  return (
    <section className="space-y-6">
      <Link to={editing && validId ? `/app/pochis/${id}` : '/app/pochis'} className="inline-block text-sm text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
        {editing && validId ? 'Volver al detalle' : 'Volver al listado'}
      </Link>
      <h1 className="p-3 shadow-lg rounded-lg border text-2xl font-semibold tracking-tight md:text-3xl">{editing ? 'Editar Pochi' : 'Nuevo Pochi'}</h1>
      {notFound ? (
        <div role="status" className="rounded-xl border bg-card p-4 text-sm">
          <p>Pochi no encontrado.</p>
          {validId && detailStatus === 404 && (
            <Button variant="outline" className="mt-3" onClick={() => void detail.refetch()}>Reintentar Pochi</Button>
          )}
        </div>
      ) : (
        <>
          {(users.isPending || detailLoading) && (
            <div role="status" aria-label="Cargando formulario" className="space-y-3">
              <span className="sr-only">Cargando formulario...</span>
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          )}
          {editing && detail.isError && (
            <div role="alert" className="rounded-xl border bg-card p-4 text-sm">
              <p>{detailStatus === 403 ? 'No tienes permiso para consultar este Pochi.' : 'No fue posible cargar el Pochi.'}</p>
              <Button variant="outline" className="mt-3" onClick={() => void detail.refetch()}>Reintentar Pochi</Button>
            </div>
          )}
          {users.isError && (
            <div role="alert" className="rounded-xl border bg-card p-4 text-sm">
              <p>{usersStatus === 403 ? 'No tienes permiso para consultar los propietarios.' : 'No fue posible cargar los propietarios.'}</p>
              <Button variant="outline" className="mt-3" onClick={() => void users.refetch()}>Reintentar propietarios</Button>
            </div>
          )}
          {ready && <PochiForm key={editing ? id : 'new'} pochi={editing ? detail.data : undefined} users={users.data} />}
        </>
      )}
    </section>
  )
}
