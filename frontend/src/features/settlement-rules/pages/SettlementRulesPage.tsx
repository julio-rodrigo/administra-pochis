import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card'
import { Input } from '../../../components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../components/ui/select'
import { Skeleton } from '../../../components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../../components/ui/table'
import { apiErrorMessage } from '../../../services/apiError'
import { usePochis } from '../../pochis/hooks/usePochis'
import { formatAmount } from '../../settlements/utils/settlementMoney'
import { RuleValidityBadge } from '../components/RuleValidityBadge'
import { RuleValidToDialog } from '../components/RuleValidToDialog'
import { useSettlementRules } from '../hooks/useSettlementRules'
import { settlementRuleFiltersSchema } from '../schemas/settlementRule.schema'
import type { SettlementRuleFilters, SettlementRuleResponse } from '../types/settlementRule.types'
import { useLocalToday } from '../utils/ruleValidity'

interface DraftFilters {
  pochiId: string
  shiftCount: '' | '1' | '2'
  validOn: string
}

const emptyDraft: DraftFilters = { pochiId: '', shiftCount: '', validOn: '' }
const initialFilters: SettlementRuleFilters = { page: 0, size: 20, sort: 'validFrom,desc' }
const shiftOptions = [
  { value: '', label: 'Todos' },
  { value: '1', label: '1 turno' },
  { value: '2', label: '2 turnos' },
]
const rulePath = '/app/rules/settlement-rules'

function pochiLabel(rule: SettlementRuleResponse) {
  return rule.pochiId === null ? 'General' : rule.pochiEconomicNumber ?? `Pochi #${rule.pochiId}`
}

function RuleList({ rules, today, onCloseRule }: Readonly<{ rules: SettlementRuleResponse[]; today: string; onCloseRule: (rule: SettlementRuleResponse) => void }>) {
  return <>
    <div className="space-y-3 xl:hidden">
      {rules.map((rule) => <Card key={rule.id} className="shadow-lg">
        <CardHeader><CardTitle><Link className="text-primary underline-offset-4 hover:underline" to={`${rulePath}/${rule.id}`}>Regla #{rule.id}</Link></CardTitle></CardHeader>
        <CardContent><dl className="grid gap-2">
          <div><dt className="text-muted-foreground">Tipo</dt><dd>{rule.pochiId === null ? 'General' : 'Específica'}</dd></div>
          <div><dt className="text-muted-foreground">Pochi</dt><dd>{pochiLabel(rule)}</dd></div>
          <div><dt className="text-muted-foreground">Turnos</dt><dd>{rule.shiftCount}</dd></div>
          <div><dt className="text-muted-foreground">Importe</dt><dd>{formatAmount(rule.amount)}</dd></div>
          <div><dt className="text-muted-foreground">Inicio</dt><dd>{rule.validFrom}</dd></div>
          <div><dt className="text-muted-foreground">Fin</dt><dd>{rule.validTo ?? 'Sin fecha final'}</dd></div>
          <div><dt className="text-muted-foreground">Vigencia</dt><dd><RuleValidityBadge validFrom={rule.validFrom} validTo={rule.validTo} today={today} /></dd></div>
        </dl><div className="mt-4 flex flex-wrap gap-2"><Button nativeButton={false} role="link" variant="outline" render={<Link to={`${rulePath}/${rule.id}`} />}>Ver detalles</Button>
          <Button nativeButton={false} role="link" variant="outline" render={<Link to={`${rulePath}/${rule.id}/edit`} />}>Editar</Button>
          <Button variant="outline" onClick={() => onCloseRule(rule)}>{rule.validTo ? 'Ajustar vigencia' : 'Cerrar vigencia'}</Button></div></CardContent>
      </Card>)}
    </div>
    <div className="hidden overflow-x-auto rounded-xl border bg-card shadow-lg xl:block">
      <Table><TableHeader><TableRow><TableHead>Tipo</TableHead><TableHead>Pochi</TableHead><TableHead>Turnos</TableHead><TableHead>Importe</TableHead><TableHead>Inicio</TableHead><TableHead>Fin</TableHead><TableHead>Vigencia</TableHead><TableHead>Acciones</TableHead></TableRow></TableHeader>
        <TableBody>{rules.map((rule) => <TableRow key={rule.id}>
          <TableCell>{rule.pochiId === null ? 'General' : 'Específica'}</TableCell>
          <TableCell>{pochiLabel(rule)}</TableCell><TableCell>{rule.shiftCount}</TableCell><TableCell>{formatAmount(rule.amount)}</TableCell>
          <TableCell>{rule.validFrom}</TableCell><TableCell>{rule.validTo ?? 'Sin fecha final'}</TableCell>
          <TableCell><RuleValidityBadge validFrom={rule.validFrom} validTo={rule.validTo} today={today} /></TableCell>
          <TableCell><div className="flex flex-wrap gap-2"><Button nativeButton={false} role="link" variant="outline" size="sm" render={<Link to={`${rulePath}/${rule.id}`} />}>Ver detalles</Button>
            <Button nativeButton={false} role="link" variant="outline" size="sm" render={<Link to={`${rulePath}/${rule.id}/edit`} />}>Editar</Button>
            <Button variant="outline" size="sm" onClick={() => onCloseRule(rule)}>{rule.validTo ? 'Ajustar vigencia' : 'Cerrar vigencia'}</Button></div></TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </div>
  </>
}

export function SettlementRulesPage() {
  const [closingRule, setClosingRule] = useState<SettlementRuleResponse | null>(null)
  const [draft, setDraft] = useState<DraftFilters>(emptyDraft)
  const [filters, setFilters] = useState<SettlementRuleFilters>(initialFilters)
  const [filterError, setFilterError] = useState('')
  const query = useSettlementRules(filters)
  const pochis = usePochis()
  const today = useLocalToday()
  const options = [{ value: '', label: 'Todos' }, ...(pochis.data ?? []).map((pochi) => ({
    value: String(pochi.id), label: `${pochi.economicNumber}${pochi.active ? '' : ' (inactivo)'}`,
  }))]
  const hasFilters = Boolean(filters.pochiId || filters.shiftCount || filters.validOn)

  function applyFilters(event: React.FormEvent) {
    event.preventDefault()
    const candidate = {
      ...initialFilters,
      ...(draft.pochiId && { pochiId: Number(draft.pochiId) }),
      ...(draft.shiftCount && { shiftCount: Number(draft.shiftCount) }),
      ...(draft.validOn && { validOn: draft.validOn }),
    }
    const result = settlementRuleFiltersSchema.safeParse(candidate)
    if (!result.success) {
      setFilterError(result.error.issues[0]?.message ?? 'Revisa los filtros seleccionados.')
      return
    }
    setFilterError('')
    setFilters(result.data)
  }

  return <section className="space-y-6">
    <Link to="/app/rules" className="inline-block text-sm text-primary underline-offset-4 hover:underline">Volver a reglas y catálogos</Link>
    <div className="rounded-xl border p-3 shadow-lg">
      <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Reglas de liquidación</h1>
      <p className="mt-2 text-sm text-muted-foreground">Consulta los importes esperados por turno y vigencia.</p>
      <Button nativeButton={false} role="link" className="mt-4" render={<Link to={`${rulePath}/new`} />}>Nueva regla</Button>
      <form className="mt-4 space-y-4" onSubmit={applyFilters}>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="grid gap-2"><label htmlFor="rule-filter-pochi" className="text-sm font-medium">Pochi</label>
            <Select items={options} value={draft.pochiId} onValueChange={(value) => setDraft({ ...draft, pochiId: value ?? '' })}>
              <SelectTrigger id="rule-filter-pochi" className="w-full" disabled={pochis.isPending || pochis.isError}><SelectValue /></SelectTrigger>
              <SelectContent>{options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid gap-2"><label htmlFor="rule-filter-shifts" className="text-sm font-medium">Turnos</label>
            <Select items={shiftOptions} value={draft.shiftCount} onValueChange={(value) => {
              if (value === '' || value === '1' || value === '2') setDraft({ ...draft, shiftCount: value })
            }}>
              <SelectTrigger id="rule-filter-shifts" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{shiftOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid gap-2"><label htmlFor="rule-filter-date" className="text-sm font-medium">Vigente en fecha</label>
            <Input id="rule-filter-date" type="date" value={draft.validOn} onChange={(event) => setDraft({ ...draft, validOn: event.target.value })} />
          </div>
        </div>
        {filterError && <p role="alert" className="text-sm text-destructive">{filterError}</p>}
        {pochis.isPending && <p role="status" className="text-sm text-muted-foreground">Cargando Pochis para el filtro...</p>}
        {pochis.isError && <p role="alert" className="text-sm">No fue posible cargar los Pochis para el filtro. <Button type="button" variant="outline" size="sm" onClick={() => void pochis.refetch()}>Reintentar</Button></p>}
        <div className="flex flex-wrap gap-2"><Button type="submit">Aplicar filtros</Button><Button type="button" variant="outline" onClick={() => { setDraft(emptyDraft); setFilters(initialFilters); setFilterError('') }}>Limpiar filtros</Button></div>
      </form>
    </div>
    {query.isPending && <div role="status" aria-label="Cargando reglas de liquidación" className="space-y-3"><Skeleton className="h-20 w-full" /><Skeleton className="h-20 w-full" /></div>}
    {query.isError && <div role="alert" className="rounded-xl border bg-card p-4 text-sm">
      <p>{apiErrorMessage(query.error) ?? 'La sesión ya no está disponible.'}</p>
      <Button variant="outline" className="mt-3" onClick={() => void query.refetch()}>Reintentar</Button>
    </div>}
    {query.data && !query.isError && <>
      {query.data.content.length ? <RuleList rules={query.data.content} today={today} onCloseRule={setClosingRule} /> : <p role="status" className="rounded-xl border bg-card p-4 text-sm shadow-lg">
        {query.data.number > 0 ? 'No hay registros en esta página.' : hasFilters ? 'No hay reglas que coincidan con los filtros.' : 'No hay reglas de liquidación registradas.'}
      </p>}
      <div className="flex flex-wrap items-center gap-3" aria-label="Paginación">
        <Button variant="outline" disabled={query.data.number <= 0 || query.isFetching} onClick={() => setFilters({ ...filters, page: query.data.number - 1 })}>Anterior</Button>
        <span role="status" className="text-sm">Página {query.data.number + 1} de {Math.max(query.data.totalPages, 1)} · {query.data.totalElements} {query.data.totalElements === 1 ? 'regla' : 'reglas'}</span>
        <Button variant="outline" disabled={query.data.number + 1 >= query.data.totalPages || query.isFetching} onClick={() => setFilters({ ...filters, page: query.data.number + 1 })}>Siguiente</Button>
        {query.isFetching && <span role="status" className="text-sm">Actualizando...</span>}
      </div>
    </>}
    {closingRule && <RuleValidToDialog rule={closingRule} onClose={() => setClosingRule(null)} />}
  </section>
}
