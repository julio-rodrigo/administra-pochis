import { Link, useParams } from 'react-router-dom'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { QueryError } from '../administration-management/ui'
import { parseId } from '../administration-management/utils'
import { formatAmount } from '../settlements/utils/settlementMoney'
import { useCharge } from './hooks'

export function ChargeDetailPage() {
  const { id: rawId } = useParams()
  const id = parseId(rawId)
  const query = useCharge(id)
  const charge = query.data
  return <section className="space-y-5">
    <Link className="text-primary underline" to="/app/charges">Volver a cobros</Link>
    <h1 className="text-2xl font-semibold">Detalle de cobro administrativo</h1>
    {!Number.isFinite(id) && <p role="alert">Identificador de cobro inválido.</p>}
    {Number.isFinite(id) && query.isPending && <p role="status">Cargando cobro...</p>}
    {query.isError && <QueryError error={query.error} retry={() => void query.refetch()} />}
    {charge && !query.isError && <>
      <Card className='shadow-lg'>
        <CardHeader>
          <CardTitle>Cobro #{charge.id}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt>Pochi</dt>
              <dd>{charge.pochiIdentifier} (#{charge.pochiId})</dd>
            </div>
            <div>
              <dt>Fecha</dt>
              <dd>{charge.chargeDate}</dd>
            </div>
            <div>
              <dt>Turnos</dt>
              <dd>{charge.shiftCount}</dd>
            </div>
            <div>
              <dt>Regla</dt>
              <dd>#{charge.administrationFeeRuleId} · {charge.globalRule ? 'Global' : 'Pochi'}</dd>
            </div>
            <div>
              <dt>Importe sugerido</dt>
              <dd>{formatAmount(charge.suggestedAmount)}</dd>
            </div>
            <div>
              <dt>Importe registrado</dt>
              <dd>{formatAmount(charge.amount)}</dd>
            </div>
            <div>
              <dt>Ajustado</dt>
              <dd>{charge.adjusted ? 'Sí' : 'No'}</dd>
            </div>
            <div>
              <dt>Nota</dt>
              <dd className="whitespace-pre-wrap break-words">{charge.note || 'Sin nota'}</dd>
            </div>
            <div>
              <dt>Creado por</dt>
              <dd>{charge.createdByName ?? 'No disponible'}{charge.createdById != null ? ` (#${charge.createdById})` : ''}</dd>
            </div>
            <div>
              <dt>Creación</dt>
              <dd>
                <time dateTime={charge.createdAt}>{charge.createdAt}</time>
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>
      <Card className='shadow-lg'>
        <CardHeader>
          <CardTitle>Liquidaciones asociadas</CardTitle>
        </CardHeader><CardContent>
          {
            charge.settlements.length === 0 ?
              <p>No hay liquidaciones asociadas.</p> :
              <ul className="grid gap-3 sm:grid-cols-2">
                {
                  charge.settlements.map((settlement) => <li key={settlement.settlementId} className="rounded-lg border p-3">
                    <Link
                      className="text-primary underline"
                      to={`/app/settlements/${settlement.settlementId}`}>
                      Liquidación #{settlement.settlementId}
                    </Link>
                    <p>Turnos: {settlement.shifts}</p>
                    <p>Asignaciones: {settlement.pochiAssignmentIds.join(', ')}</p>
                    <p>Esperado: {formatAmount(settlement.expectedAmount)} · Aceptado: {formatAmount(settlement.acceptedAmount)}</p>
                    <p>Registrada: {settlement.settledAt}</p>
                  </li>)
                }</ul>}
        </CardContent>
      </Card>
    </>}
  </section>
}
