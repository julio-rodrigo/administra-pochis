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
import { DriverActions } from '../components/DriverActions'
import { useDrivers } from '../hooks/useDrivers'
import type { DriverResponse, DriverStatus } from '../types/driver.types'
import { bloodTypeLabels, driverStatusLabel } from '../utils/driverLabels'

type StatusFilter = 'all' | 'active' | 'inactive'

const statusOptions: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'active', label: 'Activos' },
  { value: 'inactive', label: 'Inactivos' },
]

function DriverStatusBadge({ status }: Readonly<{ status: DriverStatus }>) {
  const active = status === 'ACTIVE'
  return (
    <Badge variant={active ? 'default' : 'secondary'} className={active ? 'bg-emerald-700 text-white hover:bg-emerald-700' : undefined}>
      {driverStatusLabel(status)}
    </Badge>
  )
}

function DriverList({ drivers, isAdmin }: Readonly<{ drivers: DriverResponse[]; isAdmin: boolean }>) {
  return (
    <>
      <div className="space-y-3 xl:hidden">
        {drivers.map((driver) => (
          <Card key={driver.id} className="shadow-lg">
            <CardHeader>
              <CardTitle className="break-words text-lg">
                <Link className="text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring" to={`/app/drivers/${driver.id}`}>
                  {driver.fullName}
                </Link>
              </CardTitle>
              <DriverStatusBadge status={driver.employmentStatus} />
            </CardHeader>
            <CardContent>
              <dl className="grid gap-2">
                <div><dt className="text-muted-foreground">CURP</dt><dd className="break-all">{driver.curp}</dd></div>
                <div><dt className="text-muted-foreground">Tipo de sangre</dt><dd>{bloodTypeLabels[driver.bloodType]}</dd></div>
              </dl>
              <div className="mt-4">
                {isAdmin
                  ? <DriverActions driver={driver} />
                  : <Button nativeButton={false} role="link" variant="outline" render={<Link to={`/app/drivers/${driver.id}`} />}>Ver detalles</Button>}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="hidden overflow-x-auto rounded-xl border bg-card shadow-lg xl:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre completo</TableHead>
              <TableHead>CURP</TableHead>
              <TableHead>Tipo de sangre</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {drivers.map((driver) => (
              <TableRow key={driver.id}>
                <TableCell className="ps-10"><Link className="text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring" to={`/app/drivers/${driver.id}`}>{driver.fullName}</Link></TableCell>
                <TableCell>{driver.curp}</TableCell>
                <TableCell>{bloodTypeLabels[driver.bloodType]}</TableCell>
                <TableCell><DriverStatusBadge status={driver.employmentStatus} /></TableCell>
                <TableCell>
                  {isAdmin
                    ? <DriverActions driver={driver} />
                    : <Button nativeButton={false} role="link" variant="outline" size="sm" render={<Link to={`/app/drivers/${driver.id}`} />}>Ver detalles</Button>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  )
}

export function DriversPage() {
  const { data: user } = useCurrentUser()
  const driversQuery = useDrivers()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const term = search.trim().toLocaleUpperCase('es')
  const drivers = driversQuery.data?.filter((driver) => (
    (driver.fullName.toLocaleUpperCase('es').includes(term) || driver.curp.toLocaleUpperCase('es').includes(term))
    && (status === 'all' || driver.employmentStatus === (status === 'active' ? 'ACTIVE' : 'INACTIVE'))
  ))

  if (!user) return null

  return (
    <section className="space-y-6">
      <div className="rounded-xl p-3 shadow-lg border">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Conductores</h1>
            <p className="mt-2 text-sm text-muted-foreground">Consulta los conductores visibles para tu cuenta.</p>
          </div>
          {user.role === 'ADMIN' && (
            <div className="flex flex-wrap gap-2">
              <Button nativeButton={false} role="link" render={<Link to="/app/drivers/new" />}>Nuevo conductor</Button>
              <Button nativeButton={false} role="link" variant="outline" render={<Link to="/app/drivers/deleted" />}>Ver eliminados</Button>
            </div>
          )}
        </div>
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="grid gap-2 sm:max-w-sm sm:flex-1">
            <label htmlFor="driver-search" className="text-sm font-medium">Buscar</label>
            <Input id="driver-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nombre completo o CURP" />
          </div>
          <div className="grid gap-2">
            <label htmlFor="driver-status" className="text-sm font-medium">Estado</label>
            <Select
              items={statusOptions}
              value={status}
              onValueChange={(value) => {
                if (value === 'all' || value === 'active' || value === 'inactive') setStatus(value)
              }}
            >
              <SelectTrigger id="driver-status" className="h-9 w-full sm:w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                {statusOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {driversQuery.isPending && (
        <div role="status" aria-label="Cargando conductores" className="space-y-3">
          <span className="sr-only">Cargando conductores...</span>
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      )}
      {driversQuery.isError && (
        <div role="alert" className="rounded-xl border bg-card p-4 text-sm">
          <p>No fue posible cargar los conductores. Intenta nuevamente.</p>
          <Button variant="outline" className="mt-3" onClick={() => void driversQuery.refetch()}>Reintentar</Button>
        </div>
      )}
      {driversQuery.data && drivers && !driversQuery.isError && (
        driversQuery.data.length === 0 ? (
          <p role="status" className="shadow-lg rounded-xl border bg-card p-4 text-sm">No hay conductores registrados.</p>
        ) : drivers.length === 0 ? (
          <p role="status" className="shadow-lg rounded-xl border bg-card p-4 text-sm">No hay conductores que coincidan con los filtros.</p>
        ) : (
          <DriverList drivers={drivers} isAdmin={user.role === 'ADMIN'} />
        )
      )}
    </section>
  )
}
