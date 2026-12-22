import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table'
import { useCurrentUser } from '../auth/hooks/useCurrentUser'
import { usePochis } from '../pochis/hooks/usePochis'
import { PochiSelect, QueryError } from '../administration-management/ui'
import { selectClass } from '../administration-management/utils'
import { formatAmount } from '../settlements/utils/settlementMoney'
import { useCharges } from './hooks'
import { chargeFiltersSchema } from './schemas'

function parseFilters(params: URLSearchParams) {
  const number = (key: string) => {
    const value = params.get(key)
    return value === null ? undefined : /^\d+$/.test(value) ? Number(value) : NaN
  }
  const adjusted = params.get('adjusted')
  if (adjusted !== null && adjusted !== 'true' && adjusted !== 'false') return null
  const parsed = chargeFiltersSchema.safeParse({
    pochiId: number('pochiId'), createdById: number('createdById'),
    chargeDate: params.get('chargeDate') ?? undefined, chargeDateFrom: params.get('chargeDateFrom') ?? undefined,
    chargeDateTo: params.get('chargeDateTo') ?? undefined, adjusted: adjusted === null ? undefined : adjusted === 'true',
    page: number('page') ?? 0, size: 20, sort: 'chargeDate,desc',
  })
  return parsed.success ? parsed.data : null
}

export function ChargesPage() {
  const [params, setParams] = useSearchParams()
  const filters = parseFilters(params)
  const query = useCharges(filters ?? {}, !!filters)
  const { data: user } = useCurrentUser()
  const pochis = usePochis()
  const [error, setError] = useState('')

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const next = new URLSearchParams()
    for (const key of ['pochiId', 'createdById', 'chargeDate', 'chargeDateFrom', 'chargeDateTo', 'adjusted']) {
      const value = String(form.get(key) ?? '').trim()
      if (value) next.set(key, value)
    }
    if (!parseFilters(next)) { setError('Revisa los filtros: no combines fecha exacta con un rango y verifica su orden.'); return }
    setError('')
    setParams(next)
  }
  function page(value: number) {
    const next = new URLSearchParams(params)
    next.set('page', String(value))
    setParams(next)
  }

  return <section className="space-y-6">
    <div className="rounded-xl border p-4 shadow-lg">
      <div className="flex flex-wrap justify-between gap-3"><h1 className="text-2xl font-semibold">Cobros administrativos</h1>
        {user?.role === 'ADMIN' && <Button nativeButton={false} render={<Link to="/app/charges/new" />}>Nuevo cobro</Button>}</div>
      <form key={params.toString()} onSubmit={apply} className="mt-4 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <label className="grid gap-2 text-sm">
            Pochi
            <PochiSelect name="pochiId" defaultValue={params.get('pochiId') ?? ''} />
          </label>
          <label className="grid gap-2 text-sm">
            Fecha exacta
            <Input type="date" name="chargeDate" defaultValue={params.get('chargeDate') ?? ''} />
          </label>
          <label className="grid gap-2 text-sm">
            Desde<Input type="date" name="chargeDateFrom" defaultValue={params.get('chargeDateFrom') ?? ''} />
          </label>
          <label className="grid gap-2 text-sm">
            Hasta<Input type="date" name="chargeDateTo" defaultValue={params.get('chargeDateTo') ?? ''} />
          </label>
          <label className="grid gap-2 text-sm">
            ID del creador<Input name="createdById" inputMode="numeric" defaultValue={params.get('createdById') ?? ''} />
          </label>
          <label className="grid gap-2 text-sm">
            Ajustado
            <select name="adjusted" defaultValue={params.get('adjusted') ?? ''} className={selectClass}>
              <option value="">Todos</option>
              <option value="true">Sí</option>
              <option value="false">No</option>
            </select>
          </label>
        </div>
        {(error || !filters) && <p role="alert" className="text-destructive">{error || 'Los filtros de la URL no son válidos.'}</p>}
        <div className="flex gap-2">
          <Button type="submit" disabled={pochis.isPending || pochis.isError}>Aplicar filtros</Button>
          <Button type="button" variant="outline" onClick={() => { setError(''); setParams({}) }}>Limpiar</Button>
        </div>
      </form>
    </div>
    {filters && query.isPending && <p role="status">Cargando cobros...</p>}
    {filters && query.isError && <QueryError error={query.error} retry={() => void query.refetch()} />}
    {filters && query.data && !query.isError && <>
      {query.data.content.length === 0 ? <p role="status" className="rounded-xl border p-4 shadow-lg">No hay cobros para los filtros seleccionados.</p> : <>
        <div className="space-y-3 md:hidden">{query.data.content.map((charge) => <div key={charge.id} className="rounded-xl border p-4">
          <Link className="text-primary underline" to={`/app/charges/${charge.id}`}>Cobro #{charge.id}</Link>
          <p>Pochi {charge.pochiIdentifier} · {charge.chargeDate}</p><p>{formatAmount(charge.amount)} · {charge.adjusted ? 'Ajustado' : 'Sin ajuste'}</p>
        </div>)}</div>
        <div className="hidden overflow-x-auto rounded-xl border md:block shadow-lg ps-2">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cobro</TableHead>
                <TableHead>Pochi</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead>Importe</TableHead>
                <TableHead>Ajuste</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {
                query.data.content.map((charge) =>
                  <TableRow key={charge.id}>
                    <TableCell>
                      <Link className="text-primary underline" to={`/app/charges/${charge.id}`}>#{charge.id}</Link>
                    </TableCell>
                    <TableCell>{charge.pochiIdentifier}
                    </TableCell>
                    <TableCell>{charge.chargeDate}</TableCell>
                    <TableCell>{formatAmount(charge.amount)}</TableCell>
                    <TableCell>{charge.adjusted ? 'Sí' : 'No'}</TableCell>
                  </TableRow>)
              }
            </TableBody></Table></div>
      </>}
      <div aria-label="Paginación" className="flex flex-wrap items-center gap-3">
        <Button
          variant="outline"
          disabled={query.data.number <= 0 || query.isFetching}
          onClick={() => page(query.data.number - 1)}>Anterior
        </Button>
        <span>Página {query.data.number + 1} de {Math.max(query.data.totalPages, 1)} · {query.data.totalElements} cobros</span>
        <Button
          variant="outline"
          disabled={query.data.number + 1 >= query.data.totalPages || query.isFetching}
          onClick={() => page(query.data.number + 1)}>Siguiente
        </Button>
      </div>
    </>}
  </section>
}
