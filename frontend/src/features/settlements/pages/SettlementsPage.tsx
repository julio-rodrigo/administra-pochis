import { isAxiosError } from 'axios'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Badge } from '../../../components/ui/badge'
import { Button } from '../../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card'
import { Input } from '../../../components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../components/ui/select'
import { Skeleton } from '../../../components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../../components/ui/table'
import { useCurrentUser } from '../../auth/hooks/useCurrentUser'
import { useDrivers } from '../../drivers/hooks/useDrivers'
import { usePochis } from '../../pochis/hooks/usePochis'
import { assignmentShiftLabel } from '../../assignments/utils/assignmentLabels'
import { SettlementActions } from '../components/SettlementActions'
import { useSettlements } from '../hooks/useSettlements'
import { settlementFiltersSchema } from '../schemas/settlement.schema'
import type { SettlementFilters, SettlementResponse } from '../types/settlement.types'
import { amountToMinorUnits, formatAmount, formatMinorUnits } from '../utils/settlementMoney'
import { apiErrorMessage } from '../../../services/apiError'

interface DraftFilters {
  workDate: string
  workDateFrom: string
  workDateTo: string
  pochiId: string
  driverId: string
  sort: string
}

const emptyDraft: DraftFilters = {
  workDate: '',
  workDateFrom: '',
  workDateTo: '',
  pochiId: '',
  driverId: '',
  sort: 'workDate,desc',
}
const defaultFilters: SettlementFilters = { page: 0, size: 20, sort: 'workDate,desc' }
const sortOptions = [
  { value: 'workDate,desc', label: 'Fecha: más reciente' },
  { value: 'workDate,asc', label: 'Fecha: más antigua' },
]

function readUrlFilters(searchParams: URLSearchParams): DraftFilters {
  const workDate = searchParams.get('workDate') ?? ''
  const workDateFrom = searchParams.get('workDateFrom') ?? ''
  const workDateTo = searchParams.get('workDateTo') ?? ''
  const pochiId = searchParams.get('pochiId') ?? ''
  const driverId = searchParams.get('driverId') ?? ''
  const validIds = (!pochiId || /^[1-9]\d*$/.test(pochiId)) && (!driverId || /^[1-9]\d*$/.test(driverId))
  const parsed = settlementFiltersSchema.safeParse({
    ...(workDate && { workDate }),
    ...(workDateFrom && { workDateFrom }),
    ...(workDateTo && { workDateTo }),
    ...(pochiId && { pochiId: Number(pochiId) }),
    ...(driverId && { driverId: Number(driverId) }),
  })

  return validIds && parsed.success
    ? { workDate, workDateFrom, workDateTo, pochiId, driverId, sort: 'workDate,desc' }
    : emptyDraft
}

function settlementDifference(settlement: SettlementResponse): bigint {
  return amountToMinorUnits(settlement.acceptedAmount) - amountToMinorUnits(settlement.expectedAmount)
}

function shiftSummary(settlement: SettlementResponse): string {
  return settlement.pochiAssignments.map((assignment) => assignmentShiftLabel(assignment.shift)).join(' + ') || 'No disponible'
}

function SettlementList({ items, isAdmin }: Readonly<{ items: SettlementResponse[]; isAdmin: boolean }>) {
  return <>
    <div className="space-y-3 xl:hidden">
      {items.map((item) => {
        const difference = settlementDifference(item)
        return <Card key={item.id} className="shadow-lg">
          <CardHeader><CardTitle><Link className="text-primary underline-offset-4 hover:underline" to={`/app/settlements/${item.id}`}>Liquidación #{item.id}</Link></CardTitle></CardHeader>
          <CardContent><dl className="grid gap-2">
            <div><dt className="text-muted-foreground">Fecha</dt><dd>{item.workDate}</dd></div>
            <div><dt className="text-muted-foreground">Pochi</dt><dd>{item.pochiIdentifier}</dd></div>
            <div><dt className="text-muted-foreground">Conductor</dt><dd>{item.driverName}</dd></div>
            <div><dt className="text-muted-foreground">Turnos</dt><dd>{shiftSummary(item)}</dd></div>
            <div><dt className="text-muted-foreground">Esperado</dt><dd>{formatAmount(item.expectedAmount)}</dd></div>
            <div><dt className="text-muted-foreground">Aceptado</dt><dd>{formatAmount(item.acceptedAmount)}</dd></div>
            <div><dt className="text-muted-foreground">Diferencia</dt><dd className={difference ? 'font-medium text-primary' : ''}>{formatMinorUnits(difference)}</dd></div>
          </dl><div className="mt-4">{isAdmin ? <SettlementActions settlement={item} /> : <Button nativeButton={false} role="link" variant="outline" render={<Link to={`/app/settlements/${item.id}`} />}>Ver detalles</Button>}</div></CardContent>
        </Card>
      })}
    </div>
    <div className="hidden overflow-x-auto rounded-xl border bg-card shadow-lg xl:block">
      <Table><TableHeader><TableRow>
        <TableHead>Fecha</TableHead><TableHead>Pochi</TableHead><TableHead>Conductor</TableHead><TableHead>Turnos</TableHead>
        <TableHead>Esperado</TableHead><TableHead>Aceptado</TableHead><TableHead>Diferencia</TableHead><TableHead>Acciones</TableHead>
      </TableRow></TableHeader>
        <TableBody>{items.map((item) => {
          const difference = settlementDifference(item)
          return <TableRow key={item.id}>
            <TableCell><Link className="text-primary underline-offset-4 hover:underline" to={`/app/settlements/${item.id}`}>{item.workDate}</Link></TableCell>
            <TableCell>{item.pochiIdentifier}</TableCell><TableCell>{item.driverName}</TableCell><TableCell>{shiftSummary(item)}</TableCell>
            <TableCell>{formatAmount(item.expectedAmount)}</TableCell><TableCell>{formatAmount(item.acceptedAmount)}</TableCell>
            <TableCell><Badge variant="outline" className={difference ? 'border-orange-200 bg-orange-100 text-orange-950' : ''}>{formatMinorUnits(difference)}</Badge></TableCell>
            <TableCell>{isAdmin ? <SettlementActions settlement={item} /> : <Button nativeButton={false} role="link" variant="outline" size="sm" render={<Link to={`/app/settlements/${item.id}`} />}>Ver detalles</Button>}</TableCell>
          </TableRow>
        })}</TableBody>
      </Table>
    </div>
  </>
}

export function SettlementsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: user } = useCurrentUser()
  const pochis = usePochis()
  const drivers = useDrivers()
  const [draft, setDraft] = useState<DraftFilters>(() => readUrlFilters(searchParams))
  const [filters, setFilters] = useState<SettlementFilters>(() => {
    const initial = readUrlFilters(searchParams)
    return {
      ...defaultFilters,
      ...(initial.workDate && { workDate: initial.workDate }),
      ...(initial.workDateFrom && { workDateFrom: initial.workDateFrom }),
      ...(initial.workDateTo && { workDateTo: initial.workDateTo }),
      ...(initial.pochiId && { pochiId: Number(initial.pochiId) }),
      ...(initial.driverId && { driverId: Number(initial.driverId) }),
    }
  })
  const [filterError, setFilterError] = useState('')
  const query = useSettlements(filters)
  const pochiOptions = [{ value: '', label: 'Todos' }, ...(pochis.data ?? []).map((p) => ({ value: String(p.id), label: p.economicNumber }))]
  const driverOptions = [{ value: '', label: 'Todos' }, ...(drivers.data ?? []).map((d) => ({ value: String(d.id), label: d.fullName }))]
  const hasFilters = Boolean(filters.workDate || filters.workDateFrom || filters.workDateTo || filters.pochiId || filters.driverId)

  function applyFilters(event: React.FormEvent) {
    event.preventDefault()
    const candidate: SettlementFilters = {
      page: 0,
      size: 20,
      sort: draft.sort,
      ...(draft.workDate && { workDate: draft.workDate }),
      ...(draft.workDateFrom && { workDateFrom: draft.workDateFrom }),
      ...(draft.workDateTo && { workDateTo: draft.workDateTo }),
      ...(draft.pochiId && { pochiId: Number(draft.pochiId) }),
      ...(draft.driverId && { driverId: Number(draft.driverId) }),
    }
    const parsed = settlementFiltersSchema.safeParse(candidate)
    if (!parsed.success) {
      setFilterError(parsed.error.issues[0]?.message ?? 'Revisa los filtros seleccionados.')
      return
    }
    setFilterError('')
    setFilters(parsed.data)
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(candidate)) {
      if (key !== 'page' && key !== 'size' && value !== undefined) params.set(key, String(value))
    }
    setSearchParams(params, { replace: true })
  }

  function clearFilters() {
    setDraft(emptyDraft)
    setFilters(defaultFilters)
    setFilterError('')
    setSearchParams({}, { replace: true })
  }

  function previousPage() {
    if (!query.data || query.isFetching) return
    setFilters({ ...filters, page: query.data.number - 1 })
  }

  function nextPage() {
    if (!query.data || query.isFetching) return
    setFilters({ ...filters, page: query.data.number + 1 })
  }

  if (!user) return null
  const status = isAxiosError(query.error) ? query.error.response?.status : undefined
  return <section className="space-y-6">
    <div className="rounded-xl border p-3 shadow-lg">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div><h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Liquidaciones</h1><p className="mt-2 text-sm text-muted-foreground">Consulta las liquidaciones registradas y sus importes aceptados.</p></div>
        {user.role === 'ADMIN' && <Button nativeButton={false} role="link" render={<Link to="/app/settlements/new" />}>Nueva liquidación</Button>}
      </div>
      <form className="mt-4 space-y-4" onSubmit={(event) => applyFilters(event)}>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="grid gap-2"><label htmlFor="settlement-filter-date" className="text-sm font-medium">Fecha exacta</label><Input id="settlement-filter-date" type="date" value={draft.workDate} onChange={(event) => setDraft({ ...draft, workDate: event.target.value })} /></div>
          <div className="grid gap-2"><label htmlFor="settlement-filter-from" className="text-sm font-medium">Desde</label><Input id="settlement-filter-from" type="date" value={draft.workDateFrom} onChange={(event) => setDraft({ ...draft, workDateFrom: event.target.value })} /></div>
          <div className="grid gap-2"><label htmlFor="settlement-filter-to" className="text-sm font-medium">Hasta</label><Input id="settlement-filter-to" type="date" value={draft.workDateTo} onChange={(event) => setDraft({ ...draft, workDateTo: event.target.value })} /></div>
          <div className="grid gap-2"><label htmlFor="settlement-filter-pochi" className="text-sm font-medium">Pochi</label>
            <Select items={pochiOptions} value={draft.pochiId} onValueChange={(value) => setDraft({ ...draft, pochiId: value ?? '' })}>
              <SelectTrigger id="settlement-filter-pochi" className="w-full" disabled={pochis.isPending || pochis.isError}><SelectValue /></SelectTrigger>
              <SelectContent>{pochiOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid gap-2"><label htmlFor="settlement-filter-driver" className="text-sm font-medium">Conductor</label>
            <Select items={driverOptions} value={draft.driverId} onValueChange={(value) => setDraft({ ...draft, driverId: value ?? '' })}>
              <SelectTrigger id="settlement-filter-driver" className="w-full" disabled={drivers.isPending || drivers.isError}><SelectValue /></SelectTrigger>
              <SelectContent>{driverOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid gap-2"><label htmlFor="settlement-filter-sort" className="text-sm font-medium">Ordenar</label>
            <Select items={sortOptions} value={draft.sort} onValueChange={(value) => value && setDraft({ ...draft, sort: value })}>
              <SelectTrigger id="settlement-filter-sort" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{sortOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        {filterError && <p role="alert" className="text-sm text-destructive">{filterError}</p>}
        {(pochis.isPending || drivers.isPending) && <p role="status" className="text-sm text-muted-foreground">Cargando opciones de filtros...</p>}
        {pochis.isError && <p role="alert" className="text-sm">No fue posible cargar los Pochis para el filtro. <Button type="button" variant="outline" size="sm" onClick={() => void pochis.refetch()}>Reintentar</Button></p>}
        {drivers.isError && <p role="alert" className="text-sm">No fue posible cargar los conductores para el filtro. <Button type="button" variant="outline" size="sm" onClick={() => void drivers.refetch()}>Reintentar</Button></p>}
        <div className="flex flex-wrap gap-2"><Button type="submit">Aplicar filtros</Button><Button type="button" variant="outline" onClick={clearFilters}>Limpiar filtros</Button></div>
      </form>
    </div>
    {query.isPending && <div role="status" aria-label="Cargando liquidaciones" className="space-y-3"><Skeleton className="h-20 w-full" /><Skeleton className="h-20 w-full" /></div>}
    {query.isError && <div role="alert" className="rounded-xl border bg-card p-4 text-sm">
      <p>{status === 403 ? 'No tienes permiso para consultar las liquidaciones.' : apiErrorMessage(query.error) ?? 'La sesión ya no está disponible.'}</p>
      <Button variant="outline" className="mt-3" onClick={() => void query.refetch()}>Reintentar</Button>
    </div>}
    {query.data && !query.isError && <>
      {query.data.content.length ? <SettlementList items={query.data.content} isAdmin={user.role === 'ADMIN'} /> : <div role="status" className="rounded-xl border bg-card p-4 text-sm shadow-lg">
        <p>{query.data.number > 0 ? 'No hay registros en esta página.' : hasFilters ? 'No hay liquidaciones que coincidan con los filtros.' : 'No hay liquidaciones registradas.'}</p>
        {user.role === 'ADMIN' && <Button nativeButton={false} role="link" className="mt-3" render={<Link to="/app/settlements/new" />}>Crear primera liquidación</Button>}
      </div>}
      <div className="flex flex-wrap items-center gap-3" aria-label="Paginación">
        <Button variant="outline" disabled={query.data.number <= 0 || query.isFetching} onClick={previousPage}>Anterior</Button>
        <span role="status" className="text-sm">Página {query.data.number + 1} de {Math.max(query.data.totalPages, 1)} · {query.data.totalElements} {query.data.totalElements === 1 ? 'liquidación' : 'liquidaciones'}</span>
        <Button variant="outline" disabled={query.data.number + 1 >= query.data.totalPages || query.isFetching} onClick={nextPage}>Siguiente</Button>
        {query.isFetching && <span role="status" className="text-sm">Actualizando...</span>}
      </div>
    </>}
  </section>
}
