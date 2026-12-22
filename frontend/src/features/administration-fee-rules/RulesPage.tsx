import { useState, type FormEvent, type KeyboardEvent, type MouseEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table'
import { PochiSelect, QueryError } from '../administration-management/ui'
import { selectClass } from '../administration-management/utils'
import { usePochis } from '../pochis/hooks/usePochis'
import { formatAmount } from '../settlements/utils/settlementMoney'
import { useApplicableRule, useRules } from './hooks'
import { ruleFiltersSchema } from './schemas'
import type { AdministrationFeeRule } from './types'

function parseFilters(params: URLSearchParams) {
  const rawId = params.get('pochiId')
  const global = params.get('global')
  const active = params.get('active')
  if ([global, active].some((value) => value !== null && value !== 'true' && value !== 'false')) return null
  const result = ruleFiltersSchema.safeParse({
    pochiId: rawId === null ? undefined : /^\d+$/.test(rawId) ? Number(rawId) : NaN,
    global: global === null ? undefined : global === 'true',
    active: active === null ? undefined : active === 'true',
    validOn: params.get('validOn') ?? undefined,
  })
  return result.success ? result.data : null
}

function RuleSummary({ rule }: Readonly<{ rule: AdministrationFeeRule }>) {
  return <><Link className="text-primary underline" to={`/app/rules/administrative/${rule.id}`}>Regla #{rule.id}</Link>
    <p>{rule.global ? 'Global' : `Pochi ${rule.pochiIdentifier ?? rule.pochiId}`}</p>
    <p>Un turno: {formatAmount(rule.oneShiftAmount)} · Dos turnos: {formatAmount(rule.twoShiftsAmount)}</p>
    <p>{rule.validFrom} a {rule.validTo ?? 'sin fin'} · {rule.active ? 'Activa' : 'Inactiva'}</p></>
}

export function AdministrativeRulesPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const filters = parseFilters(params)
  const query = useRules(filters ?? {}, !!filters)
  const pochis = usePochis()
  const [error, setError] = useState('')
  const [applicable, setApplicable] = useState<{ pochiId: number; date: string } | null>(null)
  const [applicableError, setApplicableError] = useState('')
  const applicableQuery = useApplicableRule(applicable?.pochiId ?? NaN, applicable?.date ?? '')

  function openRule(event: MouseEvent<HTMLElement>, id: number) {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    const control = event.target instanceof Element && event.target.closest('a, button, input, select, textarea, label, summary, [contenteditable]:not([contenteditable="false"]), [tabindex], [role="button"], [role="link"]')
    if (control && control !== event.currentTarget && event.currentTarget.contains(control)) return
    navigate(`/app/rules/administrative/${id}`)
  }
  function openRuleByKeyboard(event: KeyboardEvent<HTMLElement>, id: number) {
    if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
    event.preventDefault()
    navigate(`/app/rules/administrative/${id}`)
  }
  const interactiveClass = 'cursor-pointer transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-primary'

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const next = new URLSearchParams()
    for (const key of ['pochiId', 'global', 'active', 'validOn']) {
      const value = String(form.get(key) ?? '').trim()
      if (value) next.set(key, value)
    }
    if (!parseFilters(next)) { setError('Revisa los filtros: no combines un Pochi con el ámbito global.'); return }
    setError('')
    setParams(next)
  }
  function searchApplicable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const id = String(form.get('pochiId') ?? '')
    const date = String(form.get('date') ?? '')
    if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)) || !z.iso.date().safeParse(date).success) {
      setApplicableError('Selecciona un Pochi y una fecha válidos.'); setApplicable(null); return
    }
    setApplicableError('')
    setApplicable({ pochiId: Number(id), date })
  }
  return <section className="space-y-6">
    <Link className="text-primary underline" to="/app/rules">Volver a reglas y catálogos</Link>
    <div className="rounded-xl border p-4 shadow-lg"><div className="flex flex-wrap justify-between gap-3"><h1 className="text-2xl font-semibold">Reglas de cobros administrativos</h1>
      <Button nativeButton={false} render={<Link to="/app/rules/administrative/new" />}>Nueva regla</Button></div>
      <form key={params.toString()} onSubmit={apply} className="mt-4 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <label className="grid gap-2 text-sm">
            Pochi
            <PochiSelect name="pochiId"
              defaultValue={params.get('pochiId') ?? ''} />
          </label>
          <label className="grid gap-2 text-sm">
            Ámbito
            <select
              name="global"
              className={selectClass}
              defaultValue={params.get('global') ?? ''}>
              <option value="">Todos</option>
              <option value="true">Global</option>
              <option value="false">Por Pochi</option>
            </select>
          </label>
          <label className="grid gap-2 text-sm">
            Estado
            <select
              name="active"
              className={selectClass}
              defaultValue={params.get('active') ?? ''}>
              <option value="">Todos</option>
              <option value="true">Activas</option>
              <option value="false">Inactivas</option>
            </select>
          </label>
          <label className="grid gap-2 text-sm">Vigente en<Input name="validOn" type="date" defaultValue={params.get('validOn') ?? ''} /></label>
        </div>
        {(error || !filters) && <p role="alert" className="text-destructive">{error || 'Los filtros de la URL no son válidos.'}</p>}
        <div className="flex gap-2"><Button type="submit" disabled={pochis.isPending || pochis.isError}>Aplicar filtros</Button><Button type="button" variant="outline" onClick={() => { setError(''); setParams({}) }}>Limpiar</Button></div></form>
    </div>
    <div className="rounded-xl border p-4 shadow-lg"><h2 className="font-semibold">Consultar regla aplicable</h2>
      <p className="text-sm text-muted-foreground">La regla específica tiene prioridad sobre la global. Esta consulta no calcula el cobro definitivo.</p>
      <form onSubmit={searchApplicable} className="mt-3 grid items-end gap-3 sm:grid-cols-3">
        <label className="grid gap-2 text-sm">Pochi<PochiSelect name="pochiId" required emptyLabel="Selecciona un Pochi" /></label>
        <label className="grid gap-2 text-sm">Fecha<Input name="date" type="date" required /></label><Button type="submit">Consultar</Button>
      </form>
      {applicableError && <p role="alert" className="text-destructive">{applicableError}</p>}
      {applicable && applicableQuery.isPending && <p role="status">Consultando regla...</p>}
      {applicable && applicableQuery.isError && <QueryError error={applicableQuery.error} retry={() => void applicableQuery.refetch()} />}
      {applicable && applicableQuery.data && !applicableQuery.isError && <div className="mt-3"><RuleSummary rule={applicableQuery.data} /></div>}
    </div>
    {filters && query.isPending && <p role="status">Cargando reglas...</p>}
    {
      filters && query.isError && <QueryError error={query.error} retry={() => void query.refetch()} />
    }
    {
      filters && query.data && !query.isError &&
      (query.data.length === 0 ?
        <p role="status">No hay reglas para los filtros seleccionados.</p> : <>
          <div className="space-y-3 md:hidden">{query.data.map((rule) => <div key={rule.id} role="group" tabIndex={0}
            aria-label={`Regla #${rule.id}. Presiona Enter o espacio para ver el detalle`}
            className={`rounded-xl border p-4 ${interactiveClass}`}
            onClick={(event) => openRule(event, rule.id)} onKeyDown={(event) => openRuleByKeyboard(event, rule.id)}><RuleSummary rule={rule} /></div>)}</div>
          <div className="hidden overflow-x-auto rounded-xl border md:block shadow-lg">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Regla</TableHead>
                  <TableHead>Ámbito</TableHead>
                  <TableHead>Un turno</TableHead>
                  <TableHead>Dos turnos</TableHead>
                  <TableHead>Vigencia inclusiva</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.data.map((rule) => <TableRow key={rule.id} tabIndex={0}
                  aria-label={`Regla #${rule.id}. Presiona Enter o espacio para ver el detalle`}
                  className={interactiveClass} onClick={(event) => openRule(event, rule.id)} onKeyDown={(event) => openRuleByKeyboard(event, rule.id)}>
                  <TableCell><Link className="text-primary underline" to={`/app/rules/administrative/${rule.id}`}>#{rule.id}</Link></TableCell><TableCell>{rule.global ? 'Global' : `Pochi ${rule.pochiIdentifier ?? rule.pochiId}`}</TableCell><TableCell>{formatAmount(rule.oneShiftAmount)}</TableCell><TableCell>{formatAmount(rule.twoShiftsAmount)}</TableCell><TableCell>{rule.validFrom} a {rule.validTo ?? 'sin fin'}</TableCell><TableCell>{rule.active ? 'Activa' : 'Inactiva'}</TableCell></TableRow>)}
              </TableBody>
            </Table>
          </div>
        </>)}
  </section>
}
