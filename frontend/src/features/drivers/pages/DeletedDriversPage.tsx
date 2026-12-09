import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '../../../components/ui/badge'
import { Button } from '../../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card'
import { Input } from '../../../components/ui/input'
import { Skeleton } from '../../../components/ui/skeleton'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '../../../components/ui/table'
import { RestoreDriverAction } from '../components/RestoreDriverAction'
import { useDeletedDrivers } from '../hooks/useDeletedDrivers'
import { bloodTypeLabels } from '../utils/driverLabels'

export function DeletedDriversPage() {
  const query = useDeletedDrivers()
  const [search, setSearch] = useState('')
  const term = search.trim().toLocaleUpperCase('es')
  const drivers = query.data?.filter((driver) => (
    driver.fullName.toLocaleUpperCase('es').includes(term) || driver.curp.toLocaleUpperCase('es').includes(term)
  ))

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <Link to="/app/drivers" className="inline-block text-sm text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">Volver a conductores</Link>
        <div className='p-3 shadow-lg rounded-xl border w-full'>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight md:text-3xl">Conductores eliminados</h1>
          <p className="mt-2 text-sm text-muted-foreground">Restaurar un conductor no lo activa automáticamente.</p>
        </div>
      </div>
      <div className="shadow-lg p-3 border p-3 rounded-xl grid gap-2 sm:max-w-sm">
        <label htmlFor="deleted-driver-search" className="text-sm font-medium">Buscar</label>
        <Input id="deleted-driver-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nombre completo o CURP" />
      </div>
      {query.isPending && (
        <div role="status" aria-label="Cargando conductores eliminados" className="space-y-3">
          <span className="sr-only">Cargando conductores eliminados...</span>
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      )}
      {query.isError && (
        <div role="alert" className="shadow-lg rounded-xl border bg-card p-4 text-sm">
          <p>No fue posible cargar los conductores eliminados. Intenta nuevamente.</p>
          <Button variant="outline" className="mt-3" onClick={() => void query.refetch()}>Reintentar</Button>
        </div>
      )}
      {query.isSuccess && drivers && (
        drivers.length === 0 ? (
          <p role="status" className="shadow-lg rounded-xl border bg-card p-4 text-sm">
            {query.data?.length ? 'No hay conductores eliminados que coincidan con la búsqueda.' : 'No hay conductores eliminados.'}
          </p>
        ) : (
          <>
            <div className="space-y-3 xl:hidden">
              {drivers.map((driver) => (
                <Card key={driver.id} className="shadow-lg">
                  <CardHeader>
                    <CardTitle className="break-words text-lg">{driver.fullName}</CardTitle>
                    <Badge variant="secondary">Inactivo</Badge>
                  </CardHeader>
                  <CardContent className="grid gap-3">
                    <div><p className="text-muted-foreground">CURP</p><p className="break-all">{driver.curp}</p></div>
                    <div><p className="text-muted-foreground">Tipo de sangre</p><p>{bloodTypeLabels[driver.bloodType]}</p></div>
                    <RestoreDriverAction driver={driver} />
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
                      <TableCell className="ps-10">{driver.fullName}</TableCell>
                      <TableCell>{driver.curp}</TableCell>
                      <TableCell>{bloodTypeLabels[driver.bloodType]}</TableCell>
                      <TableCell><Badge variant="secondary">Inactivo</Badge></TableCell>
                      <TableCell><RestoreDriverAction driver={driver} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )
      )}
    </section>
  )
}
