import { isAxiosError } from 'axios'
import { Copy } from 'lucide-react'
import { useParams, Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Badge } from '../../../components/ui/badge'
import { Button } from '../../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card'
import { Skeleton } from '../../../components/ui/skeleton'
import { useCurrentUser } from '../../auth/hooks/useCurrentUser'
import { DriverActions } from '../components/DriverActions'
import { useDriver } from '../hooks/useDriver'
import { bloodTypeLabels, driverStatusLabel } from '../utils/driverLabels'
import { parseDriverId } from '../utils/parseDriverId'

const dateFormatter = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' })

function DateValue({ value }: Readonly<{ value: string }>) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return <span>Fecha no disponible</span>
  return <time dateTime={value}>{dateFormatter.format(date)}</time>
}

export function DriverDetailPage() {
  const { id: idParam } = useParams()
  const id = parseDriverId(idParam)
  const validId = !Number.isNaN(id)
  const query = useDriver(validId ? id : NaN)
  const { data: user } = useCurrentUser()
  const errorStatus = isAxiosError(query.error) ? query.error.response?.status : undefined
  const unavailable = !validId || errorStatus === 404 || errorStatus === 409
  const driver = query.data

  async function copyCurp() {
    try {
      await navigator.clipboard.writeText(driver?.curp ?? '')
      toast.success('CURP copiada.')
    } catch {
      toast.error('No fue posible copiar la CURP.')
    }
  }

  if (!user) return null

  return (
    <section className="space-y-6">
      <Link to="/app/drivers" className="inline-block text-sm text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
        Volver al listado
      </Link>
      {unavailable ? (
        <p role="status" className="rounded-xl border bg-card p-4 text-sm">Conductor no encontrado.</p>
      ) : (
        <>
          <div className="p-3  shadow-lg rounded-lg border shadow-lg flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h1 className="break-words text-2xl font-semibold tracking-tight md:text-3xl">Detalle del conductor</h1>
              {driver && !query.isError && <p className="mt-2 break-words text-lg">{driver.fullName}</p>}
              {driver && !query.isError && (
                <Badge variant={driver.employmentStatus === 'ACTIVE' ? 'default' : 'secondary'} className={driver.employmentStatus === 'ACTIVE' ? 'mt-2 bg-emerald-700 text-white hover:bg-emerald-700' : 'mt-2'}>
                  {driverStatusLabel(driver.employmentStatus)}
                </Badge>
              )}
            </div>
            {driver && !query.isError && user.role === 'ADMIN' && <DriverActions driver={driver} mode="detail" />}
          </div>
          {query.isPending && (
            <div role="status" aria-label="Cargando conductor" className="space-y-3">
              <span className="sr-only">Cargando conductor...</span>
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          )}
          {query.isError && (
            <div role="alert" className="rounded-xl border bg-card p-4 text-sm">
              <p>{errorStatus === 403 ? 'No tienes permiso para consultar este conductor.' : 'No fue posible cargar el conductor. Intenta nuevamente.'}</p>
              <Button variant="outline" className="mt-3" onClick={() => void query.refetch()}>Reintentar</Button>
            </div>
          )}
          {driver && !query.isError && ![401, 403, 404, 409].includes(errorStatus ?? 0) && (
            <div className="grid gap-4">
              <Card className='shadow-lg'>
                <CardHeader><CardTitle>Datos personales</CardTitle></CardHeader>
                <CardContent>
                  <dl className="grid min-w-0 gap-4 sm:grid-cols-2">
                    <div><dt className="text-muted-foreground">Nombre</dt><dd className="break-words font-medium">{driver.firstName}</dd></div>
                    <div><dt className="text-muted-foreground">Primer apellido</dt><dd className="break-words">{driver.firstLastName}</dd></div>
                    <div><dt className="text-muted-foreground">Segundo apellido</dt><dd className="break-words">{driver.secondLastName ?? 'No especificado'}</dd></div>
                    <div>
                      <dt className="text-muted-foreground">CURP</dt>
                      <dd className="flex min-w-0 flex-wrap items-center gap-2">
                        <span className="break-all font-medium">{driver.curp}</span>
                        <Button type="button" variant="outline" size="icon-sm" aria-label="Copiar CURP" onClick={() => void copyCurp()}>
                          <Copy aria-hidden="true" />
                        </Button>
                      </dd>
                    </div>
                    <div><dt className="text-muted-foreground">Tipo de sangre</dt><dd>{bloodTypeLabels[driver.bloodType]}</dd></div>
                  </dl>
                </CardContent>
              </Card>
              <Card className='shadow-lg'>
                <CardHeader><CardTitle>Información del registro</CardTitle></CardHeader>
                <CardContent>
                  <dl className="grid gap-4 sm:grid-cols-3">
                    <div><dt className="text-muted-foreground">ID</dt><dd>{driver.id}</dd></div>
                    <div><dt className="text-muted-foreground">Creación</dt><dd><DateValue value={driver.createdAt} /></dd></div>
                    <div><dt className="text-muted-foreground">Última actualización</dt><dd><DateValue value={driver.updatedAt} /></dd></div>
                  </dl>
                </CardContent>
              </Card>
            </div>
          )}
        </>
      )}
    </section>
  )
}
