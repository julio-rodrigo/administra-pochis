import { useState, type KeyboardEvent, type MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card'
import { Input } from '../../../components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../components/ui/select'
import { Skeleton } from '../../../components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../../components/ui/table'
import { apiErrorMessage } from '../../../services/apiError'
import { useCurrentUser } from '../../auth/hooks/useCurrentUser'
import { usePochiOwnerOptions } from '../../pochis/hooks/usePochiOwnerOptions'
import { ClosingStatus } from '../components/ClosingStatus'
import { CreateClosingDialog } from '../components/CreateClosingDialog'
import { useWeeklyClosings } from '../hooks/useWeeklyClosings'
import type { ClosingFilters, WeeklyClosingStatus } from '../types/weeklyClosing.types'
import { isoWeek } from '../utils/isoWeek'

const statuses = [
  { value: '', label: 'Todos' }, { value: 'OPEN', label: 'Abierto' },
  { value: 'ADMIN_CLOSED', label: 'Cerrado por administración' }, { value: 'OWNER_CLOSED', label: 'Cerrado definitivamente' },
]

export function WeeklyClosingsPage() {
  const navigate = useNavigate()
  const { data: user } = useCurrentUser()
  const owners = usePochiOwnerOptions(user?.role ?? 'OWNER')
  const [owner, setOwner] = useState('')
  const [date, setDate] = useState('')
  const [status, setStatus] = useState('')
  const [filters, setFilters] = useState<ClosingFilters>({})
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const query = useWeeklyClosings(filters)
  const week = isoWeek(date)
  const ownerOptions = [{ value: '', label: 'Todos' }, ...(owners.data ?? []).map((item) => ({ value: String(item.id), label: `${item.name}${item.active ? '' : ' (inactivo)'}` }))]
  const interactiveClass = 'cursor-pointer transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-primary'

  function clickClosing(event: MouseEvent<HTMLElement>, id: number) {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    const control = event.target instanceof Element && event.target.closest('a, button, input, select, textarea, label, summary, [contenteditable]:not([contenteditable="false"]), [tabindex], [role="button"], [role="link"], [role="checkbox"], [role="radio"], [role="switch"], [role="combobox"], [role="textbox"], [role="menuitem"], [role="option"], [role="slider"], [role="spinbutton"], [role="tab"]')
    if (control && control !== event.currentTarget && event.currentTarget.contains(control)) return
    navigate(`/app/weekly-closings/${id}`)
  }

  function keyDownClosing(event: KeyboardEvent<HTMLElement>, id: number) {
    if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
    event.preventDefault()
    navigate(`/app/weekly-closings/${id}`)
  }

  function apply(event: React.ChangeEvent) {
    event.preventDefault()
    if (date && !week) { setError('Selecciona una fecha válida.'); return }
    setError('')
    setFilters({
      ...(user?.role === 'ADMIN' && owner && { ownerId: Number(owner) }),
      ...(week && { weekYear: week.weekYear, weekNumber: week.weekNumber }),
      ...(status && { status: status as WeeklyClosingStatus }),
    })
  }

  if (!user) return null
  return <section className="space-y-6">
    <div className="rounded-xl border p-3 shadow-lg">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-semibold">Cierres semanales</h1><p className="text-sm text-muted-foreground">Consulta cierres por propietario y semana ISO.</p></div>
        {user.role === 'ADMIN' && <Button disabled={owners.isPending || owners.isError} onClick={() => setCreating(true)}>Crear cierre</Button>}
      </div>
      <form className="mt-4 space-y-4" onSubmit={apply}><div className="grid gap-4 sm:grid-cols-3">
        {user.role === 'ADMIN' && <div className="grid gap-2"><label htmlFor="closing-filter-owner">Propietario</label>
          <Select items={ownerOptions} value={owner} onValueChange={(value) => setOwner(value ?? '')}>
            <SelectTrigger id="closing-filter-owner" disabled={owners.isPending || owners.isError}><SelectValue /></SelectTrigger>
            <SelectContent className="p-2 w-full">{ownerOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>}
        <div className="grid gap-2"><label htmlFor="closing-filter-date">Fecha de la semana</label><Input id="closing-filter-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          {week && <span className="text-sm">Semana {week.weekNumber}: {week.weekStart} al {week.weekEnd}</span>}
        </div>
        <div className="grid gap-2"><label htmlFor="closing-filter-status">Estado</label><Select items={statuses} value={status} onValueChange={(value) => setStatus(value ?? '')}>
          <SelectTrigger id="closing-filter-status"><SelectValue /></SelectTrigger><SelectContent className="w-full">{statuses.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
        </Select></div>
      </div>
        {error && <p role="alert" className="text-destructive">{error}</p>}
        {user.role === 'ADMIN' && owners.isPending && <p role="status">Cargando propietarios...</p>}
        {user.role === 'ADMIN' && owners.isError && <p role="alert">No fue posible cargar propietarios. <Button type="button" variant="outline" onClick={() => void owners.refetch()}>Reintentar propietarios</Button></p>}
        <div className="flex gap-2"><Button type="submit">Aplicar filtros</Button><Button type="button" variant="outline" onClick={() => { setOwner(''); setDate(''); setStatus(''); setFilters({}); setError('') }}>Limpiar filtros</Button></div></form>
    </div>
    {query.isPending && <div role="status" aria-label="Cargando cierres"><Skeleton className="h-24 w-full" /></div>}
    {query.isError && <div role="alert"><p>{apiErrorMessage(query.error) ?? 'La sesión ya no está disponible.'}</p><Button variant="outline" onClick={() => void query.refetch()}>Reintentar</Button></div>}
    {query.data && !query.isError && (query.data.length === 0 ? <p role="status">No hay cierres que mostrar.</p> : <>
      <div className="space-y-3 xl:hidden">{query.data.map((closing) => <Card key={closing.id} role="group" tabIndex={0}
        aria-label={`Cierre #${closing.id}, semana ${closing.weekNumber}/${closing.weekYear}, ${closing.ownerName ?? `propietario #${closing.ownerId}`}. Presiona Enter o espacio para ver el detalle`}
        className={interactiveClass} onClick={(event) => clickClosing(event, closing.id)} onKeyDown={(event) => keyDownClosing(event, closing.id)}>
        <CardHeader><CardTitle><Link to={`/app/weekly-closings/${closing.id}`}>Semana {closing.weekNumber}/{closing.weekYear}</Link></CardTitle></CardHeader><CardContent className="space-y-2"><p>{closing.ownerName ?? `Propietario #${closing.ownerId}`}</p><p>{closing.weekStart} al {closing.weekEnd}</p><ClosingStatus status={closing.status} /><p><Link className="text-primary underline" to={`/app/weekly-closings/${closing.id}`}>Ver detalles</Link></p></CardContent></Card>)}</div>
      <div className="hidden overflow-x-auto rounded-xl border xl:block shadow-lg bg-white"><Table><TableHeader><TableRow><TableHead>Semana</TableHead><TableHead>Propietario</TableHead><TableHead>Período</TableHead><TableHead>Estado</TableHead><TableHead>Detalle</TableHead></TableRow></TableHeader><TableBody>{query.data.map((closing) => <TableRow key={closing.id} tabIndex={0}
        aria-label={`Cierre #${closing.id}, semana ${closing.weekNumber}/${closing.weekYear}, ${closing.ownerName ?? `propietario #${closing.ownerId}`}. Presiona Enter o espacio para ver el detalle`}
        className={interactiveClass} onClick={(event) => clickClosing(event, closing.id)} onKeyDown={(event) => keyDownClosing(event, closing.id)}>
        <TableCell>{closing.weekNumber}</TableCell><TableCell>{closing.ownerName ?? `Propietario #${closing.ownerId}`}</TableCell><TableCell>{closing.weekStart} al {closing.weekEnd}</TableCell><TableCell><ClosingStatus status={closing.status} /></TableCell><TableCell><Link className="text-primary underline" to={`/app/weekly-closings/${closing.id}`}>Ver detalles</Link></TableCell></TableRow>)}</TableBody></Table></div>
    </>)}
    {creating && owners.data && <CreateClosingDialog owners={owners.data} onClose={() => setCreating(false)} />}
  </section>
}
