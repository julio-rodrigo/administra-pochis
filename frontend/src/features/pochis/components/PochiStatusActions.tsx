import { useIsMutating, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/button'
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DialogTrigger,
} from '../../../components/ui/dialog'
import { authKeys } from '../../auth/utils/queryKeys'
import { useActivatePochi, useDeactivatePochi } from '../hooks/usePochiMutations'
import type { PochiResponse } from '../types/pochi.types'
import { pochiKeys } from '../utils/queryKeys'

export function PochiStatusActions({ pochi }: { pochi: PochiResponse }) {
  const [open, setOpen] = useState(false)
  const queryClient = useQueryClient()
  const mutationKey = pochiKeys.statusMutation(pochi.id)
  const pending = useIsMutating({ mutationKey, exact: true }) > 0
  const activate = useActivatePochi(pochi.id)
  const deactivate = useDeactivatePochi(pochi.id)

  async function changeStatus() {
    if (queryClient.isMutating({ mutationKey, exact: true }) > 0) return
    const sessionQuery = queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
    try {
      await (pochi.active ? deactivate.mutateAsync() : activate.mutateAsync())
      if (sessionQuery !== queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      if (pochi.active) setOpen(false)
      toast.success(pochi.active ? 'Pochi desactivado.' : 'Pochi activado.')
    } catch (error: unknown) {
      if (sessionQuery !== queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      const status = isAxiosError(error) ? error.response?.status : undefined
      if (status === 401) return
      const message = status === 403
        ? 'No fue posible cambiar el estado por permisos o seguridad de la sesión.'
        : status === 404
          ? 'Pochi no encontrado. Actualiza la información.'
          : 'No fue posible cambiar el estado del Pochi. Intenta nuevamente.'
      toast.error(message)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!pending) setOpen(nextOpen) }}>
      {pochi.active ? (
        <DialogTrigger render={<Button variant="outline" disabled={pending} aria-label={`Desactivar Pochi ${pochi.economicNumber}`} />}>
          Desactivar
        </DialogTrigger>
      ) : (
        <Button variant="outline" disabled={pending} aria-label={`Activar Pochi ${pochi.economicNumber}`} onClick={() => void changeStatus()}>
          Activar
        </Button>
      )}
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Desactivar Pochi</DialogTitle>
          <DialogDescription>
            ¿Desactivar el Pochi {pochi.economicNumber}? Esta operación no elimina físicamente el Pochi.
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
  )
}
