import { isAxiosError } from 'axios'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card'
import { Skeleton } from '../../../components/ui/skeleton'
import { useCurrentUser } from '../../auth/hooks/useCurrentUser'
import { chargeSelectionSchema } from '../../administration-charges/schemas'
import { assignmentShiftLabel } from '../../assignments/utils/assignmentLabels'
import { SettlementActions } from '../components/SettlementActions'
import { useSettlement } from '../hooks/useSettlement'
import { amountToMinorUnits, formatAmount, formatMinorUnits } from '../utils/settlementMoney'
import { parseSettlementId } from '../utils/parseSettlementId'
import type { SettlementResponse } from '../types/settlement.types'

function AuditDate({ value }: Readonly<{ value: string | null }>) {
  if (!value) return <>No disponible</>
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? <>No disponible</> : <time dateTime={value}>{new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(date)}</time>
}

function chargeCreationPath(settlement: SettlementResponse) {
  const selection = chargeSelectionSchema.safeParse({
    pochiId: String(settlement.pochiId),
    chargeDate: settlement.workDate,
  })
  if (!selection.success || !settlement.pochiAssignments.every((assignment) =>
    assignment.pochiId === selection.data.pochiId && assignment.assignmentDate === selection.data.chargeDate)) {
    return '/app/charges/new'
  }
  const params = new URLSearchParams({
    pochiId: String(selection.data.pochiId),
    chargeDate: selection.data.chargeDate,
  })
  return `/app/charges/new?${params}`
}

export function SettlementDetailPage() {
  const { id: idParam } = useParams()
  const id = parseSettlementId(idParam)
  const query = useSettlement(id)
  const { data: user } = useCurrentUser()
  const status = isAxiosError(query.error) ? query.error.response?.status : undefined
  const settlement = query.data
  if (!user) return null
  const difference = settlement
    ? amountToMinorUnits(settlement.acceptedAmount) - amountToMinorUnits(settlement.expectedAmount)
    : 0n

  return <section className="space-y-6">
    <Link to="/app/settlements" className="inline-block text-sm text-primary underline-offset-4 hover:underline">Volver a liquidaciones</Link>
    <div className="flex flex-col gap-4 rounded-lg border p-3 shadow-lg sm:flex-row sm:items-start sm:justify-between">
      <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Detalle de liquidación</h1>
      {settlement && !query.isError && user.role === 'ADMIN' && <div className="flex flex-wrap gap-2">
        <Button nativeButton={false} role="link" variant="secondary" render={<Link to={chargeCreationPath(settlement)} />}>Crear cobro administrativo</Button>
        <SettlementActions settlement={settlement} mode="detail" />
      </div>}
    </div>
    {!Number.isFinite(id) || status === 404 ? <p role="status" className="rounded-xl border bg-card p-4 text-sm">Liquidación no encontrada.</p> : <>
      {query.isPending && <div role="status" aria-label="Cargando liquidación"><Skeleton className="h-32 w-full" /></div>}
      {query.isError && <div role="alert" className="rounded-xl border bg-card p-4 text-sm">
        <p>{status === 403 ? 'No tienes permiso para consultar esta liquidación.' : 'No fue posible cargar la liquidación.'}</p>
        <Button variant="outline" className="mt-3" onClick={() => void query.refetch()}>Reintentar</Button>
      </div>}
      {settlement && !query.isError && <div className="grid gap-4">
        <Card className="shadow-lg"><CardHeader><CardTitle>Liquidación</CardTitle></CardHeader><CardContent>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div><dt className="text-muted-foreground">Fecha de trabajo</dt><dd>{settlement.workDate}</dd></div>
            <div><dt className="text-muted-foreground">Pochi</dt><dd>{settlement.pochiIdentifier}</dd></div>
            <div><dt className="text-muted-foreground">Conductor</dt><dd>{settlement.driverName}</dd></div>
            <div><dt className="text-muted-foreground">Turnos</dt><dd>{settlement.pochiAssignments.map((assignment) => assignmentShiftLabel(assignment.shift)).join(' + ') || 'No disponible'}</dd></div>
            <div><dt className="text-muted-foreground">Importe esperado</dt><dd>{formatAmount(settlement.expectedAmount)}</dd></div>
            <div><dt className="text-muted-foreground">Importe aceptado</dt><dd>{formatAmount(settlement.acceptedAmount)}</dd></div>
            {
              !!difference &&
              <div><dt className="text-muted-foreground">Diferencia informativa</dt><dd>{formatMinorUnits(difference)}</dd></div>
            }
            {difference < 0n && user.role === 'ADMIN' && <div className="sm:col-span-2">
              <Button nativeButton={false} role="link" variant="outline" render={<Link to={`/app/debts/new?settlementId=${settlement.id}`} />}>Sugerir deuda por diferencia</Button>
              <p className="mt-2 text-sm text-muted-foreground">La creación es manual y el importe sugerido puede modificarse.</p>
            </div>}
            {settlement.adjustmentReason &&
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Motivo del ajuste</dt>
                <dd className="whitespace-pre-wrap break-words">{settlement.adjustmentReason}</dd>
              </div>
            }
            {settlement.notes &&
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Notas</dt>
                <dd className="whitespace-pre-wrap break-words">{settlement.notes}</dd>
              </div>
            }

          </dl>
        </CardContent></Card>
        <Card className="shadow-lg"><CardHeader><CardTitle>Asignaciones asociadas</CardTitle></CardHeader><CardContent>
          <ul className="grid gap-3 sm:grid-cols-2">
            {settlement.pochiAssignments.map((assignment) => <li key={assignment.id} className="rounded-lg border p-3 border-2 border-orange-400">
              <Link className="font-medium text-primary underline-offset-4 hover:underline" to={`/app/assignments/${assignment.id}`}>Asignación #{assignment.id}</Link>
              <p className="mt-1 text-sm text-muted-foreground">{assignmentShiftLabel(assignment.shift)} · {assignment.assignmentDate}</p>
            </li>)}
          </ul>
        </CardContent></Card>
        <Card className="shadow-lg"><CardHeader><CardTitle>Información del registro</CardTitle></CardHeader><CardContent>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div><dt className="text-muted-foreground">Creación</dt><dd><AuditDate value={settlement.createdAt} /></dd></div>
            <div><dt className="text-muted-foreground">Creado por</dt><dd>{settlement.createdByName ?? 'No disponible'}</dd></div>
            <div><dt className="text-muted-foreground">Última actualización</dt><dd><AuditDate value={settlement.updatedAt} /></dd></div>
            <div><dt className="text-muted-foreground">Actualizado por</dt><dd>{settlement.modifiedByName ?? 'No disponible'}</dd></div>
          </dl>
        </CardContent></Card>
      </div>}
    </>}
  </section>
}
