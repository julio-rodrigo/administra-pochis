import { isAxiosError } from 'axios'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Button } from '../../../components/ui/button'
import { Skeleton } from '../../../components/ui/skeleton'
import { readCreationContext, withReturnTo } from '../../../lib/navigationContext'
import { apiErrorMessage } from '../../../services/apiError'
import { usePochis } from '../../pochis/hooks/usePochis'
import { DailyStatusForm } from '../components/DailyStatusForm'
import { useDailyStatus } from '../hooks/useDailyStatuses'

export function DailyStatusFormPage() {
  const { id: param } = useParams()
  const editing = param !== undefined
  const id = param && /^[1-9]\d*$/.test(param) ? Number(param) : NaN
  const [params] = useSearchParams()
  const context = readCreationContext(params, 'statusDate')
  const detail = useDailyStatus(id)
  const pochis = usePochis()
  const status = isAxiosError(detail.error) ? detail.error.response?.status : undefined
  const notFound = editing && (!Number.isSafeInteger(id) || status === 404)
  const loading = editing ? detail.isPending && !notFound : pochis.isPending
  const error = editing ? detail.isError && !notFound : pochis.isError
  const unavailablePochi = !editing && pochis.data && context.pochiId > 0 && !pochis.data.some((p) => p.id === context.pochiId)
  const backTo = editing && Number.isSafeInteger(id) ? withReturnTo(`/app/daily-statuses/${id}`, context.returnTo) : context.returnTo ?? '/app/daily-statuses'
  return <section className="space-y-6">
    <Link className="inline-block text-sm text-primary underline-offset-4 hover:underline" to={backTo}>{!editing && context.returnTo?.startsWith('/app/weekly-closings/') ? 'Volver al cierre' : editing ? 'Volver al detalle' : 'Volver al listado'}</Link>
    <h1 className="rounded-xl border p-3 text-2xl font-semibold shadow-lg md:text-3xl">{editing ? 'Editar estado diario' : 'Nuevo estado diario'}</h1>
    {context.error && <p role="alert" className="text-sm text-destructive">{context.error}</p>}
    {unavailablePochi && <p role="alert" className="text-sm text-destructive">El Pochi indicado no está disponible. Selecciona un Pochi del catálogo.</p>}
    {notFound ? <p role="status">Estado diario no encontrado.</p> : <>
      {loading && <div role="status" aria-label="Cargando formulario"><Skeleton className="h-32 w-full" /></div>}
      {error && <div role="alert"><p>{apiErrorMessage(editing ? detail.error : pochis.error) ?? 'La sesión ya no está disponible.'}</p><Button variant="outline" onClick={() => void (editing ? detail.refetch() : pochis.refetch())}>Reintentar</Button></div>}
      {!loading && !error && (!editing || detail.data) && <DailyStatusForm key={editing ? id : params.toString()} item={editing ? detail.data : undefined} pochis={pochis.data ?? []} initialPochiId={unavailablePochi ? 0 : context.pochiId} initialDate={context.date} returnTo={context.returnTo} />}
    </>}
  </section>
}
