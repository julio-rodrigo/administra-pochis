import { useIsMutating, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/button'
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '../../../components/ui/dialog'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '../../../components/ui/dropdown-menu'
import { authKeys } from '../../auth/utils/queryKeys'
import { useDeleteSettlement } from '../hooks/useSettlementMutations'
import type { SettlementResponse } from '../types/settlement.types'
import { settlementKeys } from '../utils/queryKeys'
import { apiErrorMessage } from '../../../services/apiError'

export function SettlementActions({ settlement, mode = 'menu' }: Readonly<{
  settlement: SettlementResponse
  mode?: 'menu' | 'detail'
}>) {
  const [open, setOpen] = useState(false)
  const deleting = useRef(false)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const remove = useDeleteSettlement(settlement.id)
  const pending = useIsMutating({ mutationKey: settlementKeys.mutation(settlement.id), exact: true }) > 0

  async function deleteSettlement() {
    if (deleting.current || pending) return
    deleting.current = true
    const session = queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
    try {
      await remove.mutateAsync()
      if (session !== queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      setOpen(false)
      toast.success('Liquidación eliminada.')
      if (mode === 'detail') void navigate('/app/settlements', { replace: true })
    } catch (error: unknown) {
      if (session !== queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      const message = apiErrorMessage(error)
      if (message) toast.error(message)
    } finally {
      deleting.current = false
    }
  }

  return (
    <>
      {mode === 'menu' ? (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" size="sm" disabled={pending} aria-label={`Acciones para liquidación ${settlement.id}`} />}>Acciones</DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem render={<Link to={`/app/settlements/${settlement.id}`} />}>Ver</DropdownMenuItem>
            <DropdownMenuItem render={<Link to={`/app/settlements/${settlement.id}/edit`} />}>Editar</DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={() => setOpen(true)}>Eliminar</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button nativeButton={false} role="link" render={<Link to={`/app/settlements/${settlement.id}/edit`} />}>Editar</Button>
          <Button variant="destructive" disabled={pending} onClick={() => setOpen(true)}>Eliminar</Button>
        </div>
      )}
      <Dialog open={open} onOpenChange={(value) => { if (!pending) setOpen(value) }}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Eliminar liquidación</DialogTitle>
            <DialogDescription>
              Se eliminará la liquidación #{settlement.id} del {settlement.workDate}, Pochi {settlement.pochiIdentifier} y conductor {settlement.driverName}. Las asignaciones volverán a estar disponibles si el backend confirma la eliminación. Esta acción es irreversible.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" disabled={pending} />}>Cancelar</DialogClose>
            <Button variant="destructive" disabled={pending} onClick={() => void deleteSettlement()}>{pending ? 'Eliminando...' : 'Confirmar eliminación'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
