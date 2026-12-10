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
import { useDeleteAssignment } from '../hooks/useAssignmentMutations'
import type { AssignmentResponse } from '../types/assignment.types'
import { assignmentShiftLabel } from '../utils/assignmentLabels'
import { assignmentKeys } from '../utils/queryKeys'
import { assignmentErrorMessage } from './assignmentDisplay'

export function AssignmentActions({ assignment, mode = 'menu' }: Readonly<{
  assignment: AssignmentResponse
  mode?: 'menu' | 'detail'
}>) {
  const [open, setOpen] = useState(false)
  const deleting = useRef(false)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const remove = useDeleteAssignment(assignment.id)
  const pending = useIsMutating({ mutationKey: assignmentKeys.mutation(assignment.id), exact: true }) > 0

  async function deleteAssignment() {
    if (deleting.current || pending) return
    deleting.current = true
    const session = queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
    try {
      await remove.mutateAsync()
      if (session !== queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      setOpen(false)
      toast.success('Asignación eliminada.')
      if (mode === 'detail') void navigate('/app/assignments', { replace: true })
    } catch (error: unknown) {
      if (session !== queryClient.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      const message = assignmentErrorMessage(error)
      if (message) toast.error(message)
    } finally {
      deleting.current = false
    }
  }

  return (
    <>
      {mode === 'menu' ? (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" size="sm" disabled={pending} aria-label={`Acciones para asignación ${assignment.id}`} />}>Acciones</DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem render={<Link to={`/app/assignments/${assignment.id}`} />}>Ver</DropdownMenuItem>
            <DropdownMenuItem render={<Link to={`/app/assignments/${assignment.id}/edit`} />}>Editar</DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={() => setOpen(true)}>Eliminar</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button nativeButton={false} role="link" render={<Link to={`/app/assignments/${assignment.id}/edit`} />}>Editar</Button>
          <Button variant="destructive" disabled={pending} onClick={() => setOpen(true)}>Eliminar</Button>
        </div>
      )}
      <Dialog open={open} onOpenChange={(value) => { if (!pending) setOpen(value) }}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Eliminar asignación</DialogTitle>
            <DialogDescription>
              Se eliminará permanentemente la asignación del Pochi {assignment.pochiIdentifier}, conductor {assignment.driverName}, fecha {assignment.assignmentDate}, turno {assignmentShiftLabel(assignment.shift)}. Esta acción es irreversible.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" disabled={pending} />}>Cancelar</DialogClose>
            <Button variant="destructive" disabled={pending} onClick={() => void deleteAssignment()}>{pending ? 'Eliminando...' : 'Confirmar eliminación'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
