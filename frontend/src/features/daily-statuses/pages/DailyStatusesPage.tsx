import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button } from '../../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card'
import { Input } from '../../../components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../components/ui/select'
import { Skeleton } from '../../../components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../../components/ui/table'
import { withReturnTo } from '../../../lib/navigationContext'
import { apiErrorMessage } from '../../../services/apiError'
import { useCurrentUser } from '../../auth/hooks/useCurrentUser'
import { usePochis } from '../../pochis/hooks/usePochis'
import { DailyStatusActions } from '../components/DailyStatusActions'
import { DailyStatusBadge } from '../components/DailyStatusBadge'
import { useDailyStatuses } from '../hooks/useDailyStatuses'
import { dailyStatusFiltersSchema } from '../schemas/dailyStatus.schema'
import { dailyStatusTypes, type DailyStatusFilters, type DailyStatusResponse } from '../types/dailyStatus.types'
import { dailyStatusLabels } from '../utils/dailyStatusLabels'

const statusOptions = [{ value: '', label: 'Todos' }, ...dailyStatusTypes.map((value) => ({ value, label: dailyStatusLabels[value] }))]

function draftFrom(params: URLSearchParams) {
  return {
    pochiId: params.get('pochiId') ?? '', status: params.get('status') ?? '',
    statusDate: params.get('statusDate') ?? '', dateFrom: params.get('dateFrom') ?? '', dateTo: params.get('dateTo') ?? '',
  }
}

function parseFilters(params: URLSearchParams) {
  const candidate: Record<string, unknown> = { page: 0, size: 20 }
  for (const key of ['pochiId', 'status', 'statusDate', 'dateFrom', 'dateTo', 'page', 'size', 'sort']) {
    const value = params.get(key)
    if (value === null) continue
    candidate[key] = ['pochiId', 'page', 'size'].includes(key) ? (/^\d+$/.test(value) ? Number(value) : NaN) : value
  }
  return dailyStatusFiltersSchema.safeParse(candidate)
}

function DailyStatusList({ items, isAdmin, returnTo }: Readonly<{ items: DailyStatusResponse[]; isAdmin: boolean; returnTo: string }>) {
  return <>
    <div className="space-y-3 xl:hidden">{items.map((item) => <Card key={item.id} className="shadow-lg">
      <CardHeader><CardTitle><Link className="text-primary underline-offset-4 hover:underline" to={withReturnTo(`/app/daily-statuses/${item.id}`, returnTo)}>Pochi {item.pochiIdentifier}</Link></CardTitle></CardHeader>
      <CardContent><dl className="grid gap-2">
        <div><dt className="text-muted-foreground">Fecha</dt><dd>{item.statusDate}</dd></div>
        <div><dt className="text-muted-foreground">Estado</dt><dd><DailyStatusBadge status={item.status} /></dd></div>
        <div><dt className="text-muted-foreground">Comentario</dt><dd className="whitespace-pre-wrap break-words">{item.comment || 'Sin comentario'}</dd></div>
      </dl><div className="mt-4">{isAdmin ? <DailyStatusActions item={item} returnTo={returnTo} /> : <Link className="text-primary underline" to={withReturnTo(`/app/daily-statuses/${item.id}`, returnTo)}>Ver detalles</Link>}</div></CardContent>
    </Card>)}</div>
    <div className="hidden overflow-x-auto rounded-xl border bg-card shadow-lg xl:block">
      <Table><TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Pochi</TableHead><TableHead>Estado</TableHead><TableHead>Comentario</TableHead><TableHead>Acciones</TableHead></TableRow></TableHeader>
        <TableBody>{items.map((item) => <TableRow key={item.id}>
          <TableCell><Link className="text-primary underline-offset-4 hover:underline" to={withReturnTo(`/app/daily-statuses/${item.id}`, returnTo)}>{item.statusDate}</Link></TableCell>
          <TableCell>{item.pochiIdentifier}</TableCell><TableCell><DailyStatusBadge status={item.status} /></TableCell><TableCell className="max-w-sm whitespace-pre-wrap break-words">{item.comment || 'Sin comentario'}</TableCell>
          <TableCell>{isAdmin ? <DailyStatusActions item={item} returnTo={returnTo} /> : <Link className="text-primary underline" to={withReturnTo(`/app/daily-statuses/${item.id}`, returnTo)}>Ver detalles</Link>}</TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </div>
  </>
}

function DailyStatusesContent({ params, setParams }: Readonly<{
  params: URLSearchParams
  setParams: (params: URLSearchParams) => void
}>) {
  const { data: user } = useCurrentUser()
  const pochis = usePochis()
  const [draft, setDraft] = useState(() => draftFrom(params))
  const [error, setError] = useState('')
  const parsed = parseFilters(params)
  const filters: DailyStatusFilters = parsed.success ? parsed.data : { page: 0, size: 20 }
  const query = useDailyStatuses(filters, parsed.success)
  const returnTo = `/app/daily-statuses${params.size ? `?${params}` : ''}`
  const pochiOptions = [{ value: '', label: 'Todos' }, ...(pochis.data ?? []).map((p) => ({ value: String(p.id), label: `${p.economicNumber}${p.active ? '' : ' (inactivo)'}` }))]
  const hasFilters = Boolean(filters.pochiId || filters.status || filters.statusDate || filters.dateFrom || filters.dateTo)

  function apply(event: React.FormEvent) {
    event.preventDefault()
    const next = new URLSearchParams()
    for (const [key, value] of Object.entries(draft)) if (value) next.set(key, value)
    next.set('page', '0')
    next.set('size', '20')
    const validation = parseFilters(next)
    if (!validation.success) { setError(validation.error.issues[0]?.message ?? 'Revisa los filtros.'); return }
    setError('')
    setParams(next)
  }

  function changePage(page: number) {
    const next = new URLSearchParams(params)
    next.set('page', String(page))
    setParams(next)
  }

  if (!user) return null
  return <section className="space-y-6">
    <div className="rounded-xl border p-3 shadow-lg">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div><h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Estados diarios</h1><p className="mt-2 text-sm text-muted-foreground">Consulta las condiciones diarias de cada Pochi.</p></div>
        {user.role === 'ADMIN' && <Button nativeButton={false} role="link" render={<Link to={withReturnTo('/app/daily-statuses/new', returnTo)} />}>Nuevo estado diario</Button>}
      </div>
      <form className="mt-4 space-y-4" onSubmit={apply}>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <div className="grid gap-2"><label htmlFor="daily-filter-pochi" className="text-sm font-medium">Pochi</label>
            <Select items={pochiOptions} value={draft.pochiId} onValueChange={(value) => setDraft({ ...draft, pochiId: value ?? '' })}>
              <SelectTrigger id="daily-filter-pochi" className="w-full" disabled={pochis.isPending || pochis.isError}><SelectValue /></SelectTrigger>
              <SelectContent>{pochiOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid gap-2"><label htmlFor="daily-filter-status" className="text-sm font-medium">Estado</label>
            <Select items={statusOptions} value={draft.status} onValueChange={(value) => setDraft({ ...draft, status: value ?? '' })}>
              <SelectTrigger id="daily-filter-status" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{statusOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid gap-2"><label htmlFor="daily-filter-date" className="text-sm font-medium">Fecha exacta</label><Input id="daily-filter-date" type="date" value={draft.statusDate} onChange={(e) => setDraft({ ...draft, statusDate: e.target.value })} /></div>
          <div className="grid gap-2"><label htmlFor="daily-filter-from" className="text-sm font-medium">Desde</label><Input id="daily-filter-from" type="date" value={draft.dateFrom} onChange={(e) => setDraft({ ...draft, dateFrom: e.target.value })} /></div>
          <div className="grid gap-2"><label htmlFor="daily-filter-to" className="text-sm font-medium">Hasta</label><Input id="daily-filter-to" type="date" value={draft.dateTo} onChange={(e) => setDraft({ ...draft, dateTo: e.target.value })} /></div>
        </div>
        {(error || !parsed.success) && <p role="alert" className="text-sm text-destructive">{error || 'Los filtros de la URL no son válidos. Corrígelos o limpia los filtros.'}</p>}
        {pochis.isPending && <p role="status" className="text-sm">Cargando Pochis...</p>}
        {pochis.isError && <p role="alert" className="text-sm">No fue posible cargar los Pochis. <Button type="button" variant="outline" onClick={() => void pochis.refetch()}>Reintentar Pochis</Button></p>}
        <div className="flex flex-wrap gap-2"><Button type="submit">Aplicar filtros</Button><Button type="button" variant="outline" onClick={() => { setDraft(draftFrom(new URLSearchParams())); setError(''); setParams(new URLSearchParams()) }}>Limpiar filtros</Button></div>
      </form>
    </div>
    {parsed.success && query.isPending && <div role="status" aria-label="Cargando estados diarios" className="space-y-3"><Skeleton className="h-20 w-full" /><Skeleton className="h-20 w-full" /></div>}
    {query.isError && <div role="alert" className="rounded-xl border bg-card p-4 text-sm"><p>{apiErrorMessage(query.error) ?? 'La sesión ya no está disponible.'}</p><Button variant="outline" className="mt-3" onClick={() => void query.refetch()}>Reintentar</Button></div>}
    {parsed.success && query.data && !query.isError && <>
      {query.data.content.length ? <DailyStatusList items={query.data.content} isAdmin={user.role === 'ADMIN'} returnTo={returnTo} /> : <p role="status" className="rounded-xl border bg-card p-4 text-sm shadow-lg">{query.data.number > 0 ? 'No hay registros en esta página.' : hasFilters ? 'No hay estados diarios que coincidan con los filtros.' : 'No hay estados diarios registrados.'}</p>}
      <div className="flex flex-wrap items-center gap-3" aria-label="Paginación">
        <Button variant="outline" disabled={query.data.number <= 0 || query.isFetching} onClick={() => changePage(query.data.number - 1)}>Anterior</Button>
        <span role="status" className="text-sm">Página {query.data.number + 1} de {Math.max(query.data.totalPages, 1)} · {query.data.totalElements} estados diarios</span>
        <Button variant="outline" disabled={query.data.number + 1 >= query.data.totalPages || query.isFetching} onClick={() => changePage(query.data.number + 1)}>Siguiente</Button>
        {query.isFetching && <span role="status" className="text-sm">Actualizando...</span>}
      </div>
    </>}
  </section>
}

export function DailyStatusesPage() {
  const [params, setParams] = useSearchParams()
  return <DailyStatusesContent key={params.toString()} params={params} setParams={(next) => setParams(next)} />
}
