import { isAxiosError } from 'axios'
import { Link, useParams } from 'react-router-dom'
import { Badge } from '../../../components/ui/badge'
import { Button } from '../../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card'
import { Skeleton } from '../../../components/ui/skeleton'
import { useCurrentUser } from '../../auth/hooks/useCurrentUser'
import { usePochi } from '../hooks/usePochi'
import { usePochiOwnerOptions } from '../hooks/usePochiOwnerOptions'
import { PochiStatusActions } from '../components/PochiStatusActions'
import { ownerLabel, ownerNamesById } from '../utils/ownerLabel'
import { parsePochiId } from '../utils/parsePochiId'

const dateFormatter = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' })

function DateValue({ value }: { value: string }) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return <span>Fecha no disponible</span>
  return <time dateTime={value}>{dateFormatter.format(date)}</time>
}

export function PochiDetailPage() {
  const { id: idParam } = useParams()
  const id = parsePochiId(idParam)
  const validId = !Number.isNaN(id)
  const pochiQuery = usePochi(validId ? id : NaN)
  const { data: user } = useCurrentUser()
  const ownersQuery = usePochiOwnerOptions(validId ? user?.role ?? 'OWNER' : 'OWNER')
  const ownerNames = ownerNamesById(user?.role === 'ADMIN' && !ownersQuery.isError ? ownersQuery.data : undefined)
  const errorStatus = isAxiosError(pochiQuery.error) ? pochiQuery.error.response?.status : undefined
  const notFound = !validId || errorStatus === 404
  const pochi = pochiQuery.data

  if (!user) return null

  return (
    <section className="space-y-6">
      <Link to="/app/pochis" className="inline-block text-sm text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
        Volver al listado
      </Link>
      <h1 className="p-3 shadow-lg rounded-xl border text-2xl font-semibold tracking-tight md:text-3xl">Detalle del Pochi</h1>

      {user.role === 'ADMIN' && ownersQuery.isError && (
        <div role="alert" className="rounded-xl border bg-card p-4 text-sm">
          <p>No fue posible cargar los nombres de propietarios.</p>
          <Button variant="outline" className="mt-3" onClick={() => void ownersQuery.refetch()}>Reintentar propietarios</Button>
        </div>
      )}
      {notFound ? (
        <p role="status" className="rounded-xl border bg-card p-4 text-sm">Pochi no encontrado.</p>
      ) : (
        <>
          {pochiQuery.isPending && (
            <div role="status" aria-label="Cargando Pochi" className="space-y-3">
              <span className="sr-only">Cargando Pochi...</span>
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          )}
          {pochiQuery.isError && (
            <div role="alert" className="rounded-xl border bg-card p-4 text-sm">
              <p>{errorStatus === 403 ? 'No tienes permiso para consultar este Pochi.' : 'No fue posible cargar el Pochi. Intenta nuevamente.'}</p>
              <Button variant="outline" className="mt-3" onClick={() => void pochiQuery.refetch()}>Reintentar</Button>
            </div>
          )}
          {pochi && errorStatus !== 401 && errorStatus !== 403 && (
            <>
              {user.role === 'ADMIN' && (
                <div>
                  <div className="flex flex-wrap gap-2">
                    <Button nativeButton={false} role="link" render={<Link to={`/app/pochis/${pochi.id}/edit`} />}>Editar</Button>
                    <PochiStatusActions pochi={pochi} />
                  </div>
                </div>
              )}
              <div className="grid gap-4 lg:grid-cols-2">
                <Card className='shadow-lg'>
                  <CardHeader><CardTitle>Información general</CardTitle></CardHeader>
                  <CardContent>
                    <dl className="grid gap-4 sm:grid-cols-2">
                      <div><dt className="text-muted-foreground">Número económico</dt><dd className="break-words font-medium">{pochi.economicNumber}</dd></div>
                      <div><dt className="text-muted-foreground">Placa</dt><dd className="break-words">{pochi.licensePlate ?? 'Sin placa'}</dd></div>
                      <div><dt className="text-muted-foreground">Sindicato</dt><dd className="break-words">{pochi.unionName}</dd></div>
                      <div><dt className="text-muted-foreground">Propietario</dt><dd className="break-words">{ownerLabel(pochi, user, ownerNames, ownersQuery.isPending)}</dd></div>
                      <div><dt className="text-muted-foreground">Estado</dt><dd><Badge variant={pochi.active ? 'default' : 'secondary'}>{pochi.active ? 'Activo' : 'Inactivo'}</Badge></dd></div>
                    </dl>
                  </CardContent>
                </Card>
                <Card className='shadow-lg'>
                  <CardHeader><CardTitle>Información del registro</CardTitle></CardHeader>
                  <CardContent>
                    <dl className="grid gap-4">
                      <div><dt className="text-muted-foreground">Creación</dt><dd><DateValue value={pochi.createdAt} /></dd></div>
                      <div><dt className="text-muted-foreground">Última actualización</dt><dd><DateValue value={pochi.updatedAt} /></dd></div>
                    </dl>
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </>
      )}
    </section>
  )
}
