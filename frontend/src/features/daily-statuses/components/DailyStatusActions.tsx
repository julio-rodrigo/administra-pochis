import { useIsMutating, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../../../components/ui/dropdown-menu'
import { withReturnTo } from '../../../lib/navigationContext'
import { apiErrorMessage } from '../../../services/apiError'
import { authKeys } from '../../auth/utils/queryKeys'
import { useDeleteDailyStatus } from '../hooks/useDailyStatusMutations'
import type { DailyStatusResponse } from '../types/dailyStatus.types'
import { dailyStatusLabels } from '../utils/dailyStatusLabels'
import { dailyStatusKeys } from '../utils/queryKeys'

export function DailyStatusActions({ item, returnTo, mode = 'menu' }: Readonly<{
  item: DailyStatusResponse
  returnTo: string | null
  mode?: 'menu' | 'detail'
}>) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const submitting = useRef(false)
  const client = useQueryClient()
  const navigate = useNavigate()
  const remove = useDeleteDailyStatus(item.id)
  const pending = useIsMutating({ mutationKey: dailyStatusKeys.mutation(item.id), exact: true }) > 0
  const detailPath = withReturnTo(`/app/daily-statuses/${item.id}`, returnTo)
  const editPath = withReturnTo(`/app/daily-statuses/${item.id}/edit`, returnTo)

  async function confirm() {
    if (submitting.current || pending) return
    submitting.current = true
    setError('')
    const session = client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
    try {
      await remove.mutateAsync()
      if (session !== client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      setOpen(false)
      toast.success('Estado diario eliminado.')
      if (mode === 'detail') void navigate(returnTo ?? '/app/daily-statuses', { replace: true })
    } catch (failure) {
      if (session !== client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      const message = apiErrorMessage(failure)
      if (message) { setError(message); toast.error(message) }
    } finally { submitting.current = false }
  }

  return <>
    {mode === 'menu' ? <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" size="sm" disabled={pending} aria-label={`Acciones para estado diario ${item.id}`} />}>Acciones</DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem render={<Link to={detailPath} />}>Ver</DropdownMenuItem>
        <DropdownMenuItem render={<Link to={editPath} />}>Editar</DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={() => { setError(''); setOpen(true) }}>Eliminar</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu> : <div className="flex flex-wrap gap-2">
      <Button nativeButton={false} role="link" render={<Link to={editPath} />}>Editar</Button>
      <Button variant="destructive" disabled={pending} onClick={() => { setError(''); setOpen(true) }}>Eliminar</Button>
    </div>}
    <Dialog open={open} onOpenChange={(value) => { if (!pending) setOpen(value) }}>
      <DialogContent showCloseButton={false}>
        <DialogHeader><DialogTitle>Eliminar estado diario</DialogTitle><DialogDescription>
          Se eliminará permanentemente {dailyStatusLabels[item.status]} del Pochi {item.pochiIdentifier}, fecha {item.statusDate}. Esta acción es irreversible.
        </DialogDescription></DialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" disabled={pending} />}>Cancelar</DialogClose>
          <Button variant="destructive" disabled={pending} onClick={() => void confirm()}>{pending ? 'Eliminando...' : 'Confirmar eliminación'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>
}
