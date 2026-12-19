import { useState, type KeyboardEvent, type MouseEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { Input } from '../../components/ui/input'
import { Skeleton } from '../../components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table'
import { useCurrentUser } from '../auth/hooks/useCurrentUser'
import { useDrivers } from '../drivers/hooks/useDrivers'
import { settlementDateSchema } from '../settlements/schemas/settlement.schema'
import { formatAmount } from '../settlements/utils/settlementMoney'
import { debtError, debtStatusLabels } from './display'
import { useDebts } from './hooks'
import type { Debt, DebtFilters, DebtStatus } from './types'

const statuses = Object.keys(debtStatusLabels) as DebtStatus[]
const selectClass = 'h-9 w-full rounded-md border bg-background px-3 text-sm'

function parseFilters(params: URLSearchParams): DebtFilters | null {
  const page = params.get('page') ?? '0'
  const driver = params.get('driverId')
  const settlement = params.get('settlementId')
  const status = params.get('status')
  const from = params.get('debtDateFrom')
  const to = params.get('debtDateTo')
  if (!/^\d+$/.test(page) || !Number.isSafeInteger(Number(page))
    || [driver, settlement].some((id) => id !== null && (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))))
    || (status !== null && !statuses.includes(status as DebtStatus))
    || (from !== null && !settlementDateSchema.safeParse(from).success)
    || (to !== null && !settlementDateSchema.safeParse(to).success)
    || (from !== null && to !== null && from > to)) return null
  return {
    page: Number(page), size: 20, sort: 'debtDate,desc',
    ...(driver && { driverId: Number(driver) }), ...(settlement && { settlementId: Number(settlement) }),
    ...(status && { status: status as DebtStatus }), ...(from && { debtDateFrom: from }), ...(to && { debtDateTo: to }),
  }
}

function DebtRows({ items }: Readonly<{ items: Debt[] }>) {
  const navigate = useNavigate()
  function click(event: MouseEvent<HTMLElement>, id: number) {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    const control = event.target instanceof Element && event.target.closest('a, button, input, select, textarea, label, summary, [contenteditable]:not([contenteditable="false"]), [tabindex], [role="button"], [role="link"], [role="checkbox"], [role="radio"], [role="switch"], [role="combobox"], [role="textbox"], [role="menuitem"], [role="option"], [role="slider"], [role="spinbutton"], [role="tab"]')
    if (control && control !== event.currentTarget && event.currentTarget.contains(control)) return
    navigate(`/app/debts/${id}`)
  }
  function keyDown(event: KeyboardEvent<HTMLElement>, id: number) {
    if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
    event.preventDefault()
    navigate(`/app/debts/${id}`)
  }
  const interactiveClass = 'cursor-pointer transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-primary'
  return <>
    <div className="space-y-3 xl:hidden">{items.map((debt) => <Card key={debt.id} role="group" tabIndex={0}
      aria-label={`Deuda #${debt.id}. Presiona Enter o espacio para ver el detalle`}
      className={interactiveClass} onClick={(event) => click(event, debt.id)} onKeyDown={(event) => keyDown(event, debt.id)}>
      <CardHeader><CardTitle><Link className="text-primary underline" to={`/app/debts/${debt.id}`}>Deuda #{debt.id}</Link></CardTitle></CardHeader>
      <CardContent><dl className="grid gap-2">
        <div><dt>Conductor</dt><dd>{debt.driverName}</dd></div><div><dt>Fecha</dt><dd>{debt.debtDate}</dd></div>
        <div><dt>Socio</dt><dd>{debt.ownerName}</dd></div>
        <div><dt>Estado</dt><dd>{debtStatusLabels[debt.status]}</dd></div>
        <div><dt>Importe</dt><dd>{formatAmount(debt.amount)}</dd></div><div><dt>Saldo cobrable</dt><dd>{formatAmount(debt.collectibleAmount)}</dd></div>
      </dl></CardContent>
    </Card>)}</div>
    <div className="hidden overflow-x-auto rounded-xl border bg-card xl:block"><Table><TableHeader><TableRow>
      <TableHead>Deuda</TableHead><TableHead>Fecha</TableHead><TableHead>Conductor</TableHead><TableHead>Socio</TableHead>
      <TableHead>Estado</TableHead><TableHead>Importe</TableHead><TableHead>Saldo cobrable</TableHead>
    </TableRow></TableHeader><TableBody>{items.map((debt) => <TableRow key={debt.id} tabIndex={0}
      aria-label={`Deuda #${debt.id}. Presiona Enter o espacio para ver el detalle`}
      className={interactiveClass} onClick={(event) => click(event, debt.id)} onKeyDown={(event) => keyDown(event, debt.id)}>
      <TableCell><Link className="text-primary underline" to={`/app/debts/${debt.id}`}>#{debt.id}</Link></TableCell>
      <TableCell>{debt.debtDate}</TableCell><TableCell>{debt.driverName}</TableCell><TableCell>{debt.ownerName}</TableCell>
      <TableCell>{debtStatusLabels[debt.status]}</TableCell><TableCell>{formatAmount(debt.amount)}</TableCell><TableCell>{formatAmount(debt.collectibleAmount)}</TableCell>
    </TableRow>)}</TableBody></Table></div>
  </>
}

export function DebtsPage() {
  const [params, setParams] = useSearchParams()
  const parsed = parseFilters(params)
  const filters = parsed ?? { page: 0, size: 20, sort: 'debtDate,desc' }
  const query = useDebts(filters, parsed !== null)
  const drivers = useDrivers()
  const { data: user } = useCurrentUser()
  const [error, setError] = useState('')

  function apply(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const next = new URLSearchParams()
    for (const key of ['driverId', 'settlementId', 'status', 'debtDateFrom', 'debtDateTo']) {
      const value = String(form.get(key) ?? '').trim()
      if (value) next.set(key, value)
    }
    if (!parseFilters(next)) { setError('Revisa los filtros y el rango de fechas.'); return }
    setError('')
    setParams(next)
  }
  function page(number: number) {
    const next = new URLSearchParams(params)
    next.set('page', String(number))
    setParams(next)
  }
  return <section className="space-y-6">
    <div className="rounded-xl border p-4 shadow-lg">
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between"><div><h1 className="text-2xl font-semibold">Deudas</h1><p className="text-sm text-muted-foreground">Consulta deudas y pagos registrados.</p></div>
        {user?.role === 'ADMIN' && <Button nativeButton={false} role="link" render={<Link to="/app/debts/new" />}>Nueva deuda</Button>}</div>
      <form key={params.toString()} onSubmit={apply} className="mt-4 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <label className="grid gap-2 text-sm">
            Conductor
            <select
              name="driverId"
              defaultValue={params.get('driverId') ?? ''}
              className={selectClass}
              disabled={drivers.isPending || drivers.isError}>
              <option value="">Todos</option>
              {
                drivers.data?.map((driver) =>
                  <option key={driver.id} value={driver.id}>{driver.fullName}</option>)
              }</select></label>
          <label className="grid gap-2 text-sm">
            Liquidación ID
            <Input name="settlementId" inputMode="numeric" defaultValue={params.get('settlementId') ?? ''} />
          </label>
          <label className="grid gap-2 text-sm">
            Estado<select name="status" defaultValue={params.get('status') ?? ''} className={selectClass}>
              <option value="">Todos</option>
              {
                statuses.map((status) =>
                  <option key={status} value={status}>{debtStatusLabels[status]}</option>)
              }
            </select></label>
          <label className="grid gap-2 text-sm">Desde<Input name="debtDateFrom" type="date" defaultValue={params.get('debtDateFrom') ?? ''} /></label>
          <label className="grid gap-2 text-sm">Hasta<Input name="debtDateTo" type="date" defaultValue={params.get('debtDateTo') ?? ''} /></label>
        </div>
        {drivers.isError && <p role="alert">No se pudieron cargar los conductores. <Button type="button" variant="outline" onClick={() => void drivers.refetch()}>Reintentar</Button></p>}
        {(error || !parsed) && <p role="alert" className="text-destructive">{error || 'Los filtros de la URL no son válidos.'}</p>}
        <div className="flex gap-2"><Button type="submit">Aplicar filtros</Button><Button type="button" variant="outline" onClick={() => { setError(''); setParams({}) }}>Limpiar filtros</Button></div>
      </form>
    </div>
    {parsed && query.isPending && <div role="status" aria-label="Cargando deudas"><Skeleton className="h-24 w-full" /></div>}
    {parsed && query.isError && <div role="alert"><p>{debtError(query.error)}</p><Button variant="outline" onClick={() => void query.refetch()}>Reintentar</Button></div>}
    {parsed && query.data && !query.isError && <>
      {
        query.data.content.length ?
          <div className='shadow-lg rounded-xl border'>
            <DebtRows items={query.data.content} />
          </div>
          : <p role="status" className="rounded-xl border p-4 shadow-lg">
            No hay deudas para los filtros seleccionados.
          </p>}
      <div aria-label="Paginación" className="flex flex-wrap items-center gap-3">
        <Button variant="outline" disabled={query.data.number <= 0 || query.isFetching} onClick={() => page(query.data.number - 1)}>Anterior</Button>
        <span>Página {query.data.number + 1} de {Math.max(query.data.totalPages, 1)} · {query.data.totalElements} deudas</span>
        <Button variant="outline" disabled={query.data.number + 1 >= query.data.totalPages || query.isFetching} onClick={() => page(query.data.number + 1)}>Siguiente</Button>
      </div>
    </>}
  </section>
}
