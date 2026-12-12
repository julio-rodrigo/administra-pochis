import { isAxiosError } from 'axios'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card'
import { Skeleton } from '../../../components/ui/skeleton'
import { apiErrorMessage } from '../../../services/apiError'
import { parseSettlementId } from '../../settlements/utils/parseSettlementId'
import { formatAmount } from '../../settlements/utils/settlementMoney'
import { RuleValidityBadge } from '../components/RuleValidityBadge'
import { RuleValidToDialog } from '../components/RuleValidToDialog'
import { useSettlementRule } from '../hooks/useSettlementRule'
import { useLocalToday } from '../utils/ruleValidity'

function AuditDate({ value }: Readonly<{ value: string }>) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? <>No disponible</>
    : <time dateTime={value}>{new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(date)}</time>
}

export function SettlementRuleDetailPage() {
  const { id: idParam } = useParams()
  const id = parseSettlementId(idParam)
  const query = useSettlementRule(id)
  const today = useLocalToday()
  const status = isAxiosError(query.error) ? query.error.response?.status : undefined
  const rule = query.data
  const [closing, setClosing] = useState(false)

  return <section className="space-y-6">
    <Link to="/app/rules/settlement-rules" className="inline-block text-sm text-primary underline-offset-4 hover:underline">Volver a reglas de liquidación</Link>
    <h1 className="rounded-lg border p-3 text-2xl font-semibold tracking-tight shadow-lg md:text-3xl">Detalle de regla de liquidación</h1>
    {!Number.isFinite(id) || status === 404 ? <p role="status" className="rounded-xl border bg-card p-4 text-sm">Regla de liquidación no encontrada.</p> : <>
      {query.isPending && <div role="status" aria-label="Cargando regla de liquidación"><Skeleton className="h-32 w-full" /></div>}
      {query.isError && <div role="alert" className="rounded-xl border bg-card p-4 text-sm">
        <p>{apiErrorMessage(query.error) ?? 'La sesión ya no está disponible.'}</p>
        <Button variant="outline" className="mt-3" onClick={() => void query.refetch()}>Reintentar</Button>
      </div>}
      {rule && !query.isError && <div className="grid gap-4">
        <div className="flex flex-wrap gap-2"><Button nativeButton={false} role="link" variant="outline" render={<Link to={`/app/rules/settlement-rules/${rule.id}/edit`} />}>Editar</Button>
          <Button variant="outline" onClick={() => setClosing(true)}>{rule.validTo ? 'Ajustar vigencia' : 'Cerrar vigencia'}</Button></div>
        <Card className="shadow-lg"><CardHeader><CardTitle>Regla #{rule.id}</CardTitle></CardHeader><CardContent>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div><dt className="text-muted-foreground">Tipo</dt><dd>{rule.pochiId === null ? 'General' : 'Específica'}</dd></div>
            <div><dt className="text-muted-foreground">Pochi</dt><dd>{rule.pochiId === null ? 'General' : rule.pochiEconomicNumber ?? `Pochi #${rule.pochiId}`}</dd></div>
            <div><dt className="text-muted-foreground">Turnos</dt><dd>{rule.shiftCount}</dd></div>
            <div><dt className="text-muted-foreground">Importe</dt><dd>{formatAmount(rule.amount)}</dd></div>
            <div><dt className="text-muted-foreground">Inicio</dt><dd>{rule.validFrom}</dd></div>
            <div><dt className="text-muted-foreground">Fin</dt><dd>{rule.validTo ?? 'Sin fecha final'}</dd></div>
            <div><dt className="text-muted-foreground">Vigencia</dt><dd><RuleValidityBadge validFrom={rule.validFrom} validTo={rule.validTo} today={today} /></dd></div>
          </dl>
        </CardContent></Card>
        <Card className="shadow-lg"><CardHeader><CardTitle>Información del registro</CardTitle></CardHeader><CardContent>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div><dt className="text-muted-foreground">Creación</dt><dd><AuditDate value={rule.createdAt} /></dd></div>
            <div><dt className="text-muted-foreground">Última actualización</dt><dd><AuditDate value={rule.updatedAt} /></dd></div>
          </dl>
        </CardContent></Card>
      </div>}
      {closing && rule && <RuleValidToDialog rule={rule} onClose={() => setClosing(false)} />}
    </>}
  </section>
}
