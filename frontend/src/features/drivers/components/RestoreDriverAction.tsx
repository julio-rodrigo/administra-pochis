import { useIsMutating, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/button'
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle,
} from '../../../components/ui/dialog'
import { authKeys } from '../../auth/utils/queryKeys'
import { useRestoreDriver } from '../hooks/useDriverMutations'
import type { DriverResponse } from '../types/driver.types'
import { driverKeys } from '../utils/queryKeys'

export function RestoreDriverAction({ driver }: Readonly<{ driver: DriverResponse }>) {
  const [open, setOpen] = useState(false)
  const queryClient = useQueryClient()
  const mutationKey = driverKeys.mutation(driver.id)
  const pending = useIsMutating({ mutationKey, exact: true }) > 0
  const restore = useRestoreDriver(driver.id)

  async function confirmRestore() {
    if (queryClient.isMutating({ mutationKey, exact: true }) > 0) return
    const sessionQuery = queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
    try {
      await restore.mutateAsync()
      if (sessionQuery !== queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      setOpen(false)
      toast.success('Conductor restaurado. Permanece inactivo.')
    } catch (error: unknown) {
      if (sessionQuery !== queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      const status = isAxiosError(error) ? error.response?.status : undefined
      if (status === 401) return
      const message = status === 403
        ? 'No tienes permiso para restaurar este conductor.'
        : status === 404 || status === 409
          ? 'El conductor ya no está disponible para restaurar. Actualiza la información.'
          : 'No fue posible restaurar el conductor. Intenta nuevamente.'
      toast.error(message)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!pending) setOpen(nextOpen) }}>
      <Button variant="outline" disabled={pending} onClick={() => setOpen(true)}>Restaurar</Button>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Restaurar conductor</DialogTitle>
          <DialogDescription>
            ¿Restaurar a {driver.fullName}? El conductor permanecerá inactivo; podrás activarlo después.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" disabled={pending} />}>Cancelar</DialogClose>
          <Button disabled={pending} onClick={() => void confirmRestore()}>
            {pending ? 'Restaurando...' : 'Confirmar restauración'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
