import { isAxiosError } from 'axios'
import { useState } from 'react'
import { Link } from 'react-router-dom'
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
import { AssignmentActions } from '../components/AssignmentActions'
import { useAssignments } from '../hooks/useAssignments'
import type { AssignmentFilters, AssignmentResponse, AssignmentShift } from '../types/assignment.types'
import { assignmentShifts } from '../types/assignment.types'
import { assignmentShiftLabel } from '../utils/assignmentLabels'

interface DraftFilters {
  startDate: string
  endDate: string
  pochiId: string
  driverId: string
  shift: '' | AssignmentShift
}

const emptyDraft: DraftFilters = { startDate: '', endDate: '', pochiId: '', driverId: '', shift: '' }
const initialFilters: AssignmentFilters = { page: 0, size: 20 }
const shiftOptions = [{ value: '', label: 'Todos' }, ...assignmentShifts.map((value) => ({ value, label: assignmentShiftLabel(value) }))]

function ShiftBadge({ shift }: Readonly<{ shift: string }>) {
  if (shift === 'FULL_DAY') return <span role="alert">Turno no válido</span>
  if (shift !== 'MORNING' && shift !== 'AFTERNOON') return <>{assignmentShiftLabel(shift)}</>

  return <Badge variant="outline" className={shift === 'MORNING'
    ? 'border-amber-200 bg-amber-100 text-amber-950'
    : 'border-blue-200 bg-blue-100 text-blue-950'}>{assignmentShiftLabel(shift)}</Badge>
}

function AssignmentList({ assignments, isAdmin }: Readonly<{ assignments: AssignmentResponse[]; isAdmin: boolean }>) {
  return <>
    <div className="space-y-3 xl:hidden">
      {assignments.map((item) => <Card key={item.id} className="shadow-lg">
        <CardHeader><CardTitle><Link className="text-primary underline-offset-4 hover:underline" to={`/app/assignments/${item.id}`}>Pochi {item.pochiIdentifier ?? 'No disponible'}</Link></CardTitle></CardHeader>
        <CardContent><dl className="grid gap-2">
          <div><dt className="text-muted-foreground">Fecha</dt><dd>{item.assignmentDate}</dd></div>
          <div><dt className="text-muted-foreground">Turno</dt><dd><ShiftBadge shift={item.shift} /></dd></div>
          <div><dt className="text-muted-foreground">Conductor</dt><dd>{item.driverName ?? 'No disponible'}</dd></div>
        </dl><div className="mt-4">{isAdmin ? <AssignmentActions assignment={item} /> : <Button nativeButton={false} role="link" variant="outline" render={<Link to={`/app/assignments/${item.id}`} />}>Ver detalles</Button>}</div></CardContent>
      </Card>)}
    </div>
    <div className="hidden overflow-x-auto rounded-xl border bg-card shadow-lg xl:block">
      <Table><TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Turno</TableHead><TableHead>Pochi</TableHead><TableHead>Conductor</TableHead><TableHead>Acciones</TableHead></TableRow></TableHeader>
        <TableBody>{assignments.map((item) => <TableRow key={item.id}>
          <TableCell><Link className="text-primary underline-offset-4 hover:underline" to={`/app/assignments/${item.id}`}>{item.assignmentDate}</Link></TableCell>
          <TableCell><ShiftBadge shift={item.shift} /></TableCell><TableCell>{item.pochiIdentifier ?? 'No disponible'}</TableCell><TableCell>{item.driverName ?? 'No disponible'}</TableCell>
          <TableCell>{isAdmin ? <AssignmentActions assignment={item} /> : <Button nativeButton={false} role="link" variant="outline" size="sm" render={<Link to={`/app/assignments/${item.id}`} />}>Ver detalles</Button>}</TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </div>
  </>
}

export function AssignmentsPage() {
  const { data: user } = useCurrentUser()
  const pochis = usePochis()
  const drivers = useDrivers()
  const [draft, setDraft] = useState<DraftFilters>(emptyDraft)
  const [filters, setFilters] = useState<AssignmentFilters>(initialFilters)
  const [filterError, setFilterError] = useState('')
  const query = useAssignments(filters)
  const pochiOptions = [{ value: '', label: 'Todos' }, ...(pochis.data ?? []).map((p) => ({ value: String(p.id), label: p.economicNumber }))]
  const driverOptions = [{ value: '', label: 'Todos' }, ...(drivers.data ?? []).map((d) => ({ value: String(d.id), label: d.fullName }))]
  const hasFilters = Boolean(filters.startDate || filters.endDate || filters.pochiId || filters.driverId || filters.shift)

  function applyFilters(event: React.FormEvent) {
    event.preventDefault()
    if (draft.startDate && draft.endDate && draft.endDate < draft.startDate) {
      setFilterError('La fecha final no puede ser anterior a la fecha inicial.')
      return
    }
    setFilterError('')
    setFilters({
      page: 0, size: 20,
      ...(draft.startDate && { startDate: draft.startDate }),
      ...(draft.endDate && { endDate: draft.endDate }),
      ...(draft.pochiId && { pochiId: Number(draft.pochiId) }),
      ...(draft.driverId && { driverId: Number(draft.driverId) }),
      ...(draft.shift && { shift: draft.shift }),
    })
  }

  if (!user) return null
  return <section className="space-y-6">
    <div className="rounded-xl border p-3 shadow-lg">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div><h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Asignaciones</h1><p className="mt-2 text-sm text-muted-foreground">Consulta el historial de asignaciones.</p></div>
        {user.role === 'ADMIN' && <Button nativeButton={false} role="link" render={<Link to="/app/assignments/new" />}>Nueva asignación</Button>}
      </div>
      <form className="mt-4 space-y-4" onSubmit={applyFilters}>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <div className="grid gap-2"><label htmlFor="filter-start" className="text-sm font-medium">Desde</label><Input id="filter-start" type="date" value={draft.startDate} onChange={(e) => setDraft({ ...draft, startDate: e.target.value })} /></div>
          <div className="grid gap-2"><label htmlFor="filter-end" className="text-sm font-medium">Hasta</label><Input id="filter-end" type="date" value={draft.endDate} onChange={(e) => setDraft({ ...draft, endDate: e.target.value })} aria-invalid={Boolean(filterError)} aria-describedby={filterError ? 'filter-error' : undefined} /></div>
          <div className="grid gap-2"><label htmlFor="filter-pochi" className="text-sm font-medium">Pochi</label>
            <Select items={pochiOptions} value={draft.pochiId} onValueChange={(value) => setDraft({ ...draft, pochiId: value ?? '' })}>
              <SelectTrigger id="filter-pochi" className="w-full" disabled={pochis.isPending || pochis.isError}><SelectValue /></SelectTrigger>
              <SelectContent>{pochiOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid gap-2"><label htmlFor="filter-driver" className="text-sm font-medium">Conductor</label>
            <Select items={driverOptions} value={draft.driverId} onValueChange={(value) => setDraft({ ...draft, driverId: value ?? '' })}>
              <SelectTrigger id="filter-driver" className="w-full" disabled={drivers.isPending || drivers.isError}><SelectValue /></SelectTrigger>
              <SelectContent>{driverOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid gap-2"><label htmlFor="filter-shift" className="text-sm font-medium">Turno</label>
            <Select items={shiftOptions} value={draft.shift} onValueChange={(value) => {
              if (value === '' || value === 'MORNING' || value === 'AFTERNOON') setDraft({ ...draft, shift: value })
            }}>
              <SelectTrigger id="filter-shift" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{shiftOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        {filterError && <p id="filter-error" role="alert" className="text-sm text-destructive">{filterError}</p>}
        {(pochis.isPending || drivers.isPending) && <p role="status" className="text-sm text-muted-foreground">Cargando opciones de filtros...</p>}
        {pochis.isError && <p role="alert" className="text-sm">No fue posible cargar los Pochis para el filtro. <Button type="button" variant="outline" size="sm" onClick={() => void pochis.refetch()}>Reintentar</Button></p>}
        {drivers.isError && <p role="alert" className="text-sm">No fue posible cargar los conductores para el filtro. <Button type="button" variant="outline" size="sm" onClick={() => void drivers.refetch()}>Reintentar</Button></p>}
        <div className="flex flex-wrap gap-2"><Button type="submit">Aplicar filtros</Button><Button type="button" variant="outline" onClick={() => { setDraft(emptyDraft); setFilters(initialFilters); setFilterError('') }}>Limpiar filtros</Button></div>
      </form>
    </div>
    {query.isPending && <div role="status" aria-label={filters.page ? 'Cargando página' : 'Cargando asignaciones'} className="space-y-3"><Skeleton className="h-20 w-full" /><Skeleton className="h-20 w-full" /></div>}
    {query.isError && <div role="alert" className="rounded-xl border bg-card p-4 text-sm"><p>{isAxiosError(query.error) && query.error.response?.status === 403 ? 'No tienes permiso para consultar las asignaciones.' : 'No fue posible cargar las asignaciones. Intenta nuevamente.'}</p><Button variant="outline" className="mt-3" onClick={() => void query.refetch()}>Reintentar</Button></div>}
    {query.data && !query.isError && <>
      {query.data.content.length ? <AssignmentList assignments={query.data.content} isAdmin={user.role === 'ADMIN'} /> : <p role="status" className="shadow-lg rounded-xl border bg-card p-4 text-sm">{query.data.number > 0 ? 'No hay registros en esta página.' : hasFilters ? 'No hay asignaciones que coincidan con los filtros.' : 'No hay asignaciones registradas.'}</p>}
      <div className="flex flex-wrap items-center gap-3" aria-label="Paginación">
        <Button variant="outline" disabled={query.data.number <= 0 || query.isFetching} onClick={() => setFilters({ ...filters, page: query.data.number - 1 })}>Anterior</Button>
        <span role="status" className="text-sm">Página {query.data.number + 1} de {Math.max(query.data.totalPages, 1)} · {query.data.totalElements} {query.data.totalElements === 1 ? 'asignación' : 'asignaciones'}</span>
        <Button variant="outline" disabled={query.data.number + 1 >= query.data.totalPages || query.isFetching} onClick={() => setFilters({ ...filters, page: query.data.number + 1 })}>Siguiente</Button>
        {query.isFetching && <span role="status" className="text-sm">Actualizando...</span>}
      </div>
    </>}
  </section>
}
