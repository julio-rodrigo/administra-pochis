import { isAxiosError } from 'axios'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../../../components/ui/button'
import { Skeleton } from '../../../components/ui/skeleton'
import { apiErrorMessage } from '../../../services/apiError'
import { usePochis } from '../../pochis/hooks/usePochis'
import { parseSettlementId } from '../../settlements/utils/parseSettlementId'
import { SettlementRuleForm } from '../components/SettlementRuleForm'
import { useSettlementRule } from '../hooks/useSettlementRule'

export function SettlementRuleFormPage() {
  const { id: idParam } = useParams()
  const editing = idParam !== undefined
  const id = parseSettlementId(idParam)
  const detail = useSettlementRule(id)
  const pochis = usePochis()
  const status = isAxiosError(detail.error) ? detail.error.response?.status : undefined
  const unavailable = editing && (!Number.isFinite(id) || status === 404)
  const loading = !unavailable && editing && ((!pochis.data && pochis.isPending) || (!detail.data && detail.isPending))
  const failed = !unavailable && editing && ((!pochis.data && pochis.isError) || (!detail.data && detail.isError))

  return <section className="space-y-6">
    <Link to={editing && Number.isFinite(id) ? `/app/rules/settlement-rules/${id}` : '/app/rules/settlement-rules'} className="inline-block text-sm text-primary underline-offset-4 hover:underline">Volver</Link>
    <h1 className="rounded-lg border p-3 text-2xl font-semibold tracking-tight shadow-lg md:text-3xl">{editing ? 'Editar regla de liquidación' : 'Nueva regla de liquidación'}</h1>
    {unavailable && <p role="status" className="rounded-xl border bg-card p-4 text-sm">Regla de liquidación no encontrada.</p>}
    {loading && <div role="status" aria-label="Cargando formulario"><Skeleton className="h-32 w-full" /></div>}
    {failed && <div role="alert" className="rounded-xl border bg-card p-4 text-sm">
      <p>{apiErrorMessage(pochis.isError ? pochis.error : detail.error) ?? 'La sesión ya no está disponible.'}</p>
      <Button variant="outline" className="mt-3" onClick={() => { if (pochis.isError) void pochis.refetch(); if (editing && detail.isError) void detail.refetch() }}>Reintentar</Button>
    </div>}
    {!editing && pochis.isError && <p role="alert" className="rounded-xl border bg-card p-4 text-sm">
      No fue posible cargar los Pochis. {apiErrorMessage(pochis.error) ?? 'La sesión ya no está disponible.'}{' '}
      Puedes crear una regla general o reintentar para seleccionar un Pochi.{' '}
      <Button variant="outline" size="sm" onClick={() => void pochis.refetch()}>Reintentar</Button>
    </p>}
    {!editing && pochis.isPending && <p role="status" className="text-sm text-muted-foreground">Cargando Pochis...</p>}
    {!unavailable && !loading && !failed && (!editing || (pochis.data && detail.data))
      && <SettlementRuleForm key={idParam ?? 'new'} pochis={pochis.data ?? []} pochiLoading={pochis.isPending} rule={editing ? detail.data : undefined} />}
  </section>
}
