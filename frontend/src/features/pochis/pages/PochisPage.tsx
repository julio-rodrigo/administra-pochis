import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '../../../components/ui/badge'
import { Button } from '../../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card'
import { Input } from '../../../components/ui/input'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '../../../components/ui/select'
import { Skeleton } from '../../../components/ui/skeleton'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '../../../components/ui/table'
import { useCurrentUser } from '../../auth/hooks/useCurrentUser'
import type { AuthenticatedUser } from '../../auth/types/auth.types'
import { usePochis } from '../hooks/usePochis'
import { usePochiOwnerOptions } from '../hooks/usePochiOwnerOptions'
import type { PochiOwnerOption, PochiResponse } from '../types/pochi.types'
import { PochiStatusActions } from '../components/PochiStatusActions'
import { ownerLabel, ownerNamesById } from '../utils/ownerLabel'

type StatusFilter = 'all' | 'active' | 'inactive'

const statusOptions: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'active', label: 'Activos' },
  { value: 'inactive', label: 'Inactivos' },
]

const economicNumberOrder = new Intl.Collator('es', { sensitivity: 'base' })

function PochiStatus({ active }: Readonly<{ active: boolean }>) {
  return <Badge variant={active ? 'default' : 'secondary'}>{active ? 'Activo' : 'Inactivo'}</Badge>
}

function PochiList({ pochis, user, users, ownersLoading }: Readonly<{
  pochis: PochiResponse[]
  user: AuthenticatedUser
  users?: PochiOwnerOption[]
  ownersLoading: boolean
}>) {
  const names = ownerNamesById(users)
  const items = pochis.map((pochi) => ({ pochi, owner: ownerLabel(pochi, user, names, ownersLoading) }))
  return (
    <>
      <div className="space-y-3 xl:hidden">
        {items.map(({ pochi, owner }) => (
          <Card key={pochi.id} className='shadow-lg'>
            <CardHeader>
              <CardTitle className="break-words"><Link className="text-primary text-lg underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring" to={`/app/pochis/${pochi.id}`}>{pochi.economicNumber}</Link></CardTitle>
              <PochiStatus active={pochi.active} />
            </CardHeader>
            <CardContent>
              <dl className="grid gap-2">
                <div><dt className="text-muted-foreground">Placa</dt><dd className="break-words">{pochi.licensePlate ?? 'Sin placa'}</dd></div>
                <div><dt className="text-muted-foreground">Sindicato</dt><dd className="break-words">{pochi.unionName}</dd></div>
                <div><dt className="text-muted-foreground">Propietario</dt><dd className="break-words">{owner}</dd></div>
              </dl>
              {user.role === 'ADMIN' && <div className="mt-4"><PochiStatusActions pochi={pochi} /></div>}
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="hidden rounded-xl border bg-card xl:block shadow-lg">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Número económico</TableHead>
              <TableHead>Propietario</TableHead>
              <TableHead>Placa</TableHead>
              <TableHead>Sindicato</TableHead>
              <TableHead>Estado</TableHead>
              {user.role === 'ADMIN' && <TableHead>Acciones</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map(({ pochi, owner }) => (
              <TableRow key={pochi.id}>
                <TableCell className="ps-10"><Link className="text-primary text-lg underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring" to={`/app/pochis/${pochi.id}`}>{pochi.economicNumber}</Link></TableCell>
                <TableCell>{owner}</TableCell>
                <TableCell>{pochi.licensePlate ?? 'Sin placa'}</TableCell>
                <TableCell>{pochi.unionName}</TableCell>
                <TableCell><PochiStatus active={pochi.active} /></TableCell>
                {user.role === 'ADMIN' && <TableCell><PochiStatusActions pochi={pochi} /></TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  )
}

export function PochisPage() {
  const { data: user } = useCurrentUser()
  const pochisQuery = usePochis()
  const ownersQuery = usePochiOwnerOptions(user?.role ?? 'OWNER')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')

  const searchTerm = search.trim().toLocaleUpperCase('es')
  const pochis = pochisQuery.data?.filter((pochi) => (
    (pochi.economicNumber.toLocaleUpperCase('es').includes(searchTerm)
      || (pochi.licensePlate?.toLocaleUpperCase('es').includes(searchTerm) ?? false))
    && (status === 'all' || pochi.active === (status === 'active'))
  )).sort((a, b) => economicNumberOrder.compare(a.economicNumber, b.economicNumber))

  if (!user) return null

  return (
    <section className="space-y-6">
      <div className="shadow-lg p-3 border rounded-xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Pochis</h1>
            <p className="mt-2 text-sm text-muted-foreground">Consulta los Pochis registrados.</p>
          </div>
          {user.role === 'ADMIN' && (
            <Button nativeButton={false} role="link" render={<Link to="/app/pochis/new" />}>Nuevo Pochi</Button>
          )}
        </div>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="grid gap-2 sm:max-w-sm sm:flex-1">
            <label htmlFor="pochi-search" className="text-sm font-medium">Buscar</label>
            <Input id="pochi-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Número económico o placa" />
          </div>
          <div className="grid gap-2">
            <label htmlFor="pochi-status" className="text-sm font-medium">Estado</label>
            <Select
              items={statusOptions}
              value={status}
              onValueChange={(value) => {
                if (value === 'all' || value === 'active' || value === 'inactive') setStatus(value)
              }}
            >
              <SelectTrigger id="pochi-status" className="h-9 w-full sm:w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                {statusOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {user.role === 'ADMIN' && ownersQuery.isError && (
        <div role="alert" className="rounded-xl border bg-card p-4 text-sm">
          <p>No fue posible cargar los nombres de propietarios.</p>
          <Button variant="outline" className="mt-3" onClick={() => void ownersQuery.refetch()}>Reintentar propietarios</Button>
        </div>
      )}
      {pochisQuery.isPending && (
        <div role="status" aria-label="Cargando Pochis" className="space-y-3">
          <span className="sr-only">Cargando Pochis...</span>
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      )}
      {pochisQuery.isError && (
        <div role="alert" className="rounded-xl border bg-card p-4 text-sm">
          <p>No fue posible cargar los Pochis. Intenta nuevamente.</p>
          <Button variant="outline" className="mt-3" onClick={() => void pochisQuery.refetch()}>Reintentar</Button>
        </div>
      )}
      {pochisQuery.data && pochis && (
        pochisQuery.data.length === 0 ? (
          <p role="status" className="rounded-xl border bg-card p-4 text-sm">No hay Pochis registrados.</p>
        ) : pochis.length === 0 ? (
          <p role="status" className="rounded-xl border bg-card p-4 text-sm">No hay Pochis que coincidan con los filtros.</p>
        ) : (
          <PochiList pochis={pochis} user={user} users={user.role === 'ADMIN' && !ownersQuery.isError ? ownersQuery.data : undefined} ownersLoading={ownersQuery.isPending} />
        )
      )}
    </section>
  )
}
