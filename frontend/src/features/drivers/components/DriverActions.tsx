import { useIsMutating, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/button'
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle,
} from '../../../components/ui/dialog'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '../../../components/ui/dropdown-menu'
import { authKeys } from '../../auth/utils/queryKeys'
import { useActivateDriver, useDeactivateDriver, useDeleteDriver } from '../hooks/useDriverMutations'
import type { DriverResponse } from '../types/driver.types'
import { driverKeys } from '../utils/queryKeys'

interface DriverActionsProps {
  driver: DriverResponse
  mode?: 'menu' | 'detail'
}

function mutationErrorMessage(error: unknown, operation: 'status' | 'delete') {
  const status = isAxiosError(error) ? error.response?.status : undefined
  if (status === 401) return null
  if (status === 403) return 'No tienes permiso para realizar esta acción.'
  if (status === 404) return 'No se encontró el conductor. Actualiza la información.'
  if (status === 409) return 'El conductor ya no está disponible. Actualiza la información.'
  return operation === 'status'
    ? 'No fue posible cambiar el estado del conductor. Intenta nuevamente.'
    : 'No fue posible eliminar el conductor. Intenta nuevamente.'
}

export function DriverActions({ driver, mode = 'menu' }: Readonly<DriverActionsProps>) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const mutationKey = driverKeys.mutation(driver.id)
  const pending = useIsMutating({ mutationKey, exact: true }) > 0
  const activate = useActivateDriver(driver.id)
  const deactivate = useDeactivateDriver(driver.id)
  const remove = useDeleteDriver(driver.id)
  const [deactivateOpen, setDeactivateOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const active = driver.employmentStatus === 'ACTIVE'

  async function changeStatus() {
    if (queryClient.isMutating({ mutationKey, exact: true }) > 0) return
    const sessionQuery = queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
    try {
      await (active ? deactivate.mutateAsync() : activate.mutateAsync())
      if (sessionQuery !== queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      if (active) setDeactivateOpen(false)
      toast.success(active ? 'Conductor desactivado.' : 'Conductor activado.')
    } catch (error: unknown) {
      if (sessionQuery !== queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      const message = mutationErrorMessage(error, 'status')
      if (message) toast.error(message)
    }
  }

  async function deleteRecord() {
    if (queryClient.isMutating({ mutationKey, exact: true }) > 0) return
    const sessionQuery = queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
    try {
      await remove.mutateAsync()
      if (sessionQuery !== queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      setDeleteOpen(false)
      toast.success('Conductor eliminado. Puedes restaurarlo desde Eliminados.')
      if (mode === 'detail') void navigate('/app/drivers', { replace: true })
    } catch (error: unknown) {
      if (sessionQuery !== queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      const message = mutationErrorMessage(error, 'delete')
      if (message) toast.error(message)
    }
  }

  const statusAction = active
    ? <Button variant="outline" disabled={pending} onClick={() => setDeactivateOpen(true)}>Desactivar</Button>
    : <Button variant="outline" disabled={pending} onClick={() => void changeStatus()}>Activar</Button>

  return (
    <>
      {mode === 'menu' ? (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" size="sm" disabled={pending} aria-label={`Acciones para ${driver.fullName}`} />}>
            Acciones
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-40">
            <DropdownMenuItem render={<Link to={`/app/drivers/${driver.id}`} />}>Ver</DropdownMenuItem>
            <DropdownMenuItem render={<Link to={`/app/drivers/${driver.id}/edit`} />}>Editar</DropdownMenuItem>
            <DropdownMenuItem onClick={() => active ? setDeactivateOpen(true) : void changeStatus()}>
              {active ? 'Desactivar' : 'Activar'}
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={() => setDeleteOpen(true)}>Eliminar</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button nativeButton={false} role="link" render={<Link to={`/app/drivers/${driver.id}/edit`} />}>Editar</Button>
          {statusAction}
          <Button variant="destructive" disabled={pending} onClick={() => setDeleteOpen(true)}>Eliminar</Button>
        </div>
      )}

      <Dialog open={deactivateOpen} onOpenChange={(open) => { if (!pending) setDeactivateOpen(open) }}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Desactivar conductor</DialogTitle>
            <DialogDescription>
              ¿Desactivar a {driver.fullName}? No estará disponible para nuevas asignaciones. Las asignaciones existentes no se eliminan automáticamente.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" disabled={pending} />}>Cancelar</DialogClose>
            <Button variant="destructive" disabled={pending} onClick={() => void changeStatus()}>
              {pending ? 'Desactivando...' : 'Confirmar desactivación'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={(open) => { if (!pending) setDeleteOpen(open) }}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Eliminar conductor</DialogTitle>
            <DialogDescription>
              ¿Eliminar a {driver.fullName}? Desaparecerá del listado, quedará inactivo y se conservará su historial. Podrás restaurarlo desde Eliminados.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" disabled={pending} />}>Cancelar</DialogClose>
            <Button variant="destructive" disabled={pending} onClick={() => void deleteRecord()}>
              {pending ? 'Eliminando...' : 'Confirmar eliminación'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
