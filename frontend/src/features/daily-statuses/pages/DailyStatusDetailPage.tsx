import { isAxiosError } from 'axios'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Button } from '../../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card'
import { Skeleton } from '../../../components/ui/skeleton'
import { safeReturnTo } from '../../../lib/navigationContext'
import { apiErrorMessage } from '../../../services/apiError'
import { useCurrentUser } from '../../auth/hooks/useCurrentUser'
import { DailyStatusActions } from '../components/DailyStatusActions'
import { DailyStatusBadge } from '../components/DailyStatusBadge'
import { useDailyStatus } from '../hooks/useDailyStatuses'

export function DailyStatusDetailPage() {
  const { id: param } = useParams()
  const id = param && /^[1-9]\d*$/.test(param) ? Number(param) : NaN
  const validId = Number.isSafeInteger(id) && id > 0
  const [params] = useSearchParams()
  const returnTo = safeReturnTo(params.get('returnTo'))
  const query = useDailyStatus(id)
  const { data: user } = useCurrentUser()
  const status = isAxiosError(query.error) ? query.error.response?.status : undefined
  const item = query.data
  if (!user) return null
  return <section className="space-y-6">
    <Link className="inline-block text-sm text-primary underline-offset-4 hover:underline" to={returnTo ?? '/app/daily-statuses'}>{returnTo?.startsWith('/app/weekly-closings/') ? 'Volver al cierre' : 'Volver al listado'}</Link>
    <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border p-3 shadow-lg">
      <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Detalle de estado diario</h1>
      {item && !query.isError && user.role === 'ADMIN' && <DailyStatusActions item={item} returnTo={returnTo} mode="detail" />}
    </div>
    {!validId || status === 404 ? <p role="status">Estado diario no encontrado.</p> : <>
      {query.isPending && <div role="status" aria-label="Cargando estado diario"><Skeleton className="h-32 w-full" /></div>}
      {query.isError && <div role="alert" className="rounded-xl border p-4 text-sm"><p>{apiErrorMessage(query.error) ?? 'La sesión ya no está disponible.'}</p><Button variant="outline" onClick={() => void query.refetch()}>Reintentar</Button></div>}
      {item && !query.isError && <>
        <Card className="shadow-lg"><CardHeader><CardTitle>Estado diario</CardTitle></CardHeader><CardContent><dl className="grid gap-4 sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Pochi</dt><dd><Link className="text-primary underline" to={`/app/pochis/${item.pochiId}`}>{item.pochiIdentifier}</Link></dd></div>
          <div><dt className="text-muted-foreground">Fecha</dt><dd>{item.statusDate}</dd></div>
          <div><dt className="text-muted-foreground">Estado</dt><dd><DailyStatusBadge status={item.status} /></dd></div>
          <div className="sm:col-span-2"><dt className="text-muted-foreground">Comentario</dt><dd className="whitespace-pre-wrap break-words">{item.comment || 'Sin comentario'}</dd></div>
        </dl></CardContent></Card>
        <Card className="shadow-lg"><CardHeader><CardTitle>Información del registro</CardTitle></CardHeader><CardContent><dl className="grid gap-4 sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Creado por</dt><dd>Usuario #{item.createdBy}</dd></div>
          <div><dt className="text-muted-foreground">Creación</dt><dd>{item.createdAt}</dd></div>
          <div><dt className="text-muted-foreground">Actualizado por</dt><dd>{item.updatedBy === null ? 'No disponible' : `Usuario #${item.updatedBy}`}</dd></div>
          <div><dt className="text-muted-foreground">Última actualización</dt><dd>{item.updatedAt ?? 'No disponible'}</dd></div>
        </dl></CardContent></Card>
      </>}
    </>}
  </section>
}
