import { isAxiosError } from 'axios'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card'
import { Skeleton } from '../../../components/ui/skeleton'
import { apiErrorMessage } from '../../../services/apiError'
import { useCurrentUser } from '../../auth/hooks/useCurrentUser'
import { usePochis } from '../../pochis/hooks/usePochis'
import { ClosingActions } from '../components/ClosingActions'
import { ClosingStatus } from '../components/ClosingStatus'
import { PendingDays } from '../components/PendingDays'
import { useWeeklyClosing } from '../hooks/useWeeklyClosings'
import type { UnresolvedDay } from '../types/weeklyClosing.types'

export function WeeklyClosingDetailPage() {
  const { id: param } = useParams()
  const id = param && /^[1-9]\d*$/.test(param) ? Number(param) : NaN
  const validId = Number.isSafeInteger(id) && id > 0
  const query = useWeeklyClosing(id)
  const pochis = usePochis()
  const { data: user } = useCurrentUser()
  const [conflict, setConflict] = useState<{ closingId: number; days: UnresolvedDay[] } | null>(null)
  const status = isAxiosError(query.error) ? query.error.response?.status : undefined
  const closing = query.data
  const names = new Map((pochis.data ?? []).map((pochi) => [pochi.id, pochi.economicNumber]))
  if (!user) return null
  return <section className="space-y-6">
    <Link to="/app/weekly-closings" className="text-sm text-primary underline">Volver a cierres semanales</Link>
    <div className="flex flex-wrap justify-between gap-4 rounded-lg border p-3 shadow-lg"><h1 className="text-2xl font-semibold">Detalle de cierre semanal</h1>
      {closing && !query.isError && <ClosingActions key={closing.id} closing={closing} user={user} names={names}
        onConflict={(days) => setConflict(days === null ? null : { closingId: closing.id, days })} />}
    </div>
    {!validId || status === 404 ? <p role="status">Cierre semanal no encontrado.</p> : <>
      {query.isPending && <div role="status" aria-label="Cargando cierre"><Skeleton className="h-32 w-full" /></div>}
      {query.isError && status !== 404 && <div role="alert"><p>{apiErrorMessage(query.error) ?? 'La sesión ya no está disponible.'}</p><Button variant="outline" onClick={() => void query.refetch()}>Reintentar</Button></div>}
      {closing && !query.isError && <div className="grid gap-4">
        <Card className='shadow-lg'><CardHeader><CardTitle>Información general</CardTitle></CardHeader><CardContent><dl className="grid gap-4 sm:grid-cols-2">
          <div><dt>Propietario</dt><dd>{closing.ownerName ?? `Propietario #${closing.ownerId}`}</dd></div>
          <div><dt>Semana</dt><dd>{closing.weekNumber}</dd></div>
          <div><dt>Período</dt><dd>{closing.weekStart} al {closing.weekEnd}</dd></div>
          <div><dt>Estado</dt><dd><ClosingStatus status={closing.status} /></dd></div>
          <div><dt>Progreso</dt><dd>{closing.resolvedDayCount} / {closing.totalDayCount} días resueltos</dd></div>
          {closing.adminClosedAt && <div><dt>Cierre administrativo</dt><dd>{closing.adminClosedAt}</dd></div>}
          {closing.ownerClosedAt && <div><dt>Cierre definitivo</dt><dd>{closing.ownerClosedAt}</dd></div>}
          {closing.closingComment && <div><dt>Comentario</dt><dd className="whitespace-pre-wrap break-words">{closing.closingComment}</dd></div>}
        </dl><p className="mt-4 text-sm text-muted-foreground">
            La disponibilidad del cierre depende de las validaciones del servidor.
          </p></CardContent>
        </Card>
        <Card className='shadow-lg'>
          <CardHeader><CardTitle>Pochis incluidos</CardTitle></CardHeader>
          <CardContent>
            {
              pochis.isError &&
              <p role="status">No se pudieron cargar las etiquetas actuales; se muestran los identificadores.</p>
            }
            {
              closing.pochiIds.length ?
                <ul className="list-disc pl-5">{closing.pochiIds.map(
                  (pochiId) =>
                    <li key={pochiId}>{names.get(pochiId) ?? `Pochi #${pochiId}`}
                    </li>
                )}
                </ul> : <p>No hay Pochis visibles.</p>
            }
          </CardContent>
        </Card>
        <Card className='shadow-lg'>
          <CardHeader><CardTitle>Días pendientes</CardTitle></CardHeader>
          <CardContent>
            <PendingDays
              days={closing.unresolvedDays}
              names={names}
              closingId={closing.id}
              canResolve={user.role === 'ADMIN'} />
            {
              conflict?.closingId === closing.id &&
              <div className="mt-4">
                <h3 className="font-semibold">Pendientes informados por el último intento</h3>
                <PendingDays days={conflict.days} names={names} closingId={closing.id} canResolve={user.role === 'ADMIN'} />
              </div>
            }
          </CardContent>
        </Card>
        <Card className='shadow-lg'>
          <CardHeader><CardTitle>Historial de reaperturas</CardTitle></CardHeader>
          <CardContent>
            {
              closing.reopens?.length ?
                <ul className="space-y-3">
                  {
                    closing.reopens.map((reopen) =>
                      <li key={reopen.id} className="rounded border p-3">
                        <p>{reopen.reopenedAt} · {reopen.reopenedByName ?? `Usuario #${reopen.reopenedById}`}</p>
                        <p className="whitespace-pre-wrap break-words">{reopen.reason}</p>
                      </li>
                    )
                  }
                </ul> : <p>Sin historial disponible para esta consulta.</p>
            }
          </CardContent></Card>
      </div>}
    </>}
  </section>
}
