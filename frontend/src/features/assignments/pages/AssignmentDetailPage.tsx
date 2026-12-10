import { isAxiosError } from 'axios'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card'
import { Skeleton } from '../../../components/ui/skeleton'
import { useCurrentUser } from '../../auth/hooks/useCurrentUser'
import { parseDriverId } from '../../drivers/utils/parseDriverId'
import { AssignmentActions } from '../components/AssignmentActions'
import { useAssignment } from '../hooks/useAssignment'
import { assignmentShiftLabel } from '../utils/assignmentLabels'

function AuditDate({ value }: Readonly<{ value: string | null }>) {
  if (!value) return <>No disponible</>
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? <>No disponible</> : <time dateTime={value}>{new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(date)}</time>
}

export function AssignmentDetailPage() {
  const { id: idParam } = useParams()
  const id = parseDriverId(idParam)
  const query = useAssignment(id)
  const { data: user } = useCurrentUser()
  const status = isAxiosError(query.error) ? query.error.response?.status : undefined
  const assignment = query.data
  if (!user) return null

  return (
    <section className="space-y-6">
      <Link to="/app/assignments" className="inline-block text-sm text-primary underline-offset-4 hover:underline">Volver al historial</Link>
      <div className="flex flex-col gap-4 rounded-lg border p-3 shadow-lg sm:flex-row sm:items-start sm:justify-between">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Detalle de asignación</h1>
        {assignment && !query.isError && user.role === 'ADMIN' && <AssignmentActions assignment={assignment} mode="detail" />}
      </div>
      {!Number.isFinite(id) || status === 404 ? <p role="status" className="rounded-xl border bg-card p-4 text-sm">Asignación no encontrada.</p> : (
        <>
          {query.isPending && <div role="status" aria-label="Cargando asignación"><Skeleton className="h-32 w-full" /></div>}
          {query.isError && <div role="alert" className="rounded-xl border bg-card p-4 text-sm">
            <p>{status === 403 ? 'No tienes permiso para consultar esta asignación.' : 'No fue posible cargar la asignación.'}</p>
            <Button variant="outline" className="mt-3" onClick={() => void query.refetch()}>Reintentar</Button>
          </div>}
          {assignment && !query.isError && <div className="grid gap-4">
            <Card className="shadow-lg"><CardHeader><CardTitle>Asignación</CardTitle></CardHeader><CardContent>
              <dl className="grid gap-4 sm:grid-cols-2">
                <div><dt className="text-muted-foreground">Fecha</dt><dd>{assignment.assignmentDate}</dd></div>
                <div><dt className="text-muted-foreground">Turno</dt><dd>{assignmentShiftLabel(assignment.shift)}</dd></div>
                <div><dt className="text-muted-foreground">Pochi</dt><dd>{assignment.pochiIdentifier ?? 'No disponible'}</dd></div>
                <div><dt className="text-muted-foreground">Conductor</dt><dd>{assignment.driverName ?? 'No disponible'}</dd></div>
                <div className="sm:col-span-2"><dt className="text-muted-foreground">Notas</dt><dd className="whitespace-pre-wrap break-words">{assignment.notes || 'Sin notas'}</dd></div>
              </dl>
            </CardContent></Card>
            <Card className="shadow-lg"><CardHeader><CardTitle>Información del registro</CardTitle></CardHeader><CardContent>
              <dl className="grid gap-4 sm:grid-cols-2">
                <div><dt className="text-muted-foreground">Creación</dt><dd><AuditDate value={assignment.createdAt} /></dd></div>
                <div><dt className="text-muted-foreground">Creado por</dt><dd>{assignment.createdByName ?? 'No disponible'}</dd></div>
                <div><dt className="text-muted-foreground">Última actualización</dt><dd><AuditDate value={assignment.updatedAt} /></dd></div>
                <div><dt className="text-muted-foreground">Actualizado por</dt><dd>{assignment.updatedByName ?? 'No disponible'}</dd></div>
              </dl>
            </CardContent></Card>
          </div>}
        </>
      )}
    </section>
  )
}
