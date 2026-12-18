import { useIsMutating, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Button } from '../../../components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog'
import { apiErrorMessage } from '../../../services/apiError'
import type { AuthenticatedUser } from '../../auth/types/auth.types'
import { authKeys } from '../../auth/utils/queryKeys'
import { useClosingTransition } from '../hooks/useWeeklyClosings'
import type { UnresolvedDay, WeeklyClosing } from '../types/weeklyClosing.types'
import { unresolvedDaysFromError } from '../utils/closingErrors'
import { PendingDays } from './PendingDays'

type Action = 'admin-close' | 'reopen' | 'owner-close'
const labels: Record<Action, string> = {
  'admin-close': 'Cerrar administrativamente',
  reopen: 'Reabrir semana',
  'owner-close': 'Cerrar definitivamente',
}
const descriptions: Record<Action, string> = {
  'admin-close': 'El cierre administrativo bloquea los movimientos financieros de esta semana. El servidor verificará fechas, secuencia y pendientes.',
  reopen: 'La reapertura vuelve a permitir operaciones conforme a las reglas normales. Indica el motivo obligatorio.',
  'owner-close': 'El cierre definitivo es irreversible. No podrá reabrirse esta semana.',
}

export function ClosingActions({ closing, user, onConflict, names }: Readonly<{
  closing: WeeklyClosing
  user: AuthenticatedUser
  onConflict: (days: UnresolvedDay[] | null) => void
  names: Map<number, string>
}>) {
  const [action, setAction] = useState<Action | null>(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [unresolved, setUnresolved] = useState<UnresolvedDay[] | null>(null)
  const submitting = useRef(false)
  const client = useQueryClient()
  const mutation = useClosingTransition(closing.id)
  const pending = useIsMutating({ mutationKey: ['weekly-closings', 'mutation', closing.id], exact: true }) > 0
  const available: Action[] = user.role === 'ADMIN'
    ? closing.status === 'OPEN' ? ['admin-close'] : closing.status === 'ADMIN_CLOSED' ? ['reopen'] : []
    : user.id === closing.ownerId && closing.status === 'ADMIN_CLOSED' ? ['owner-close'] : []

  function open(next: Action) { setReason(''); setError(''); setUnresolved(null); onConflict(null); setAction(next) }
  async function submit() {
    if (!action || submitting.current || pending || (action === 'reopen' && !reason.trim())) return
    submitting.current = true
    setError('')
    const session = client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
    try {
      await mutation.mutateAsync({ action, ...(action === 'reopen' && { reason: reason.trim() }) })
      if (session !== client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      setAction(null)
      onConflict(null)
    } catch (failure) {
      if (session !== client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      const days = unresolvedDaysFromError(failure)
      setUnresolved(days)
      onConflict(days)
      setError(apiErrorMessage(failure) ?? 'La sesión ya no está disponible.')
    } finally { submitting.current = false }
  }
  return <>
    <div className="flex flex-wrap gap-2">{available.map((item) => <Button key={item} disabled={pending} onClick={() => open(item)}>{labels[item]}</Button>)}</div>
    <Dialog open={action !== null} onOpenChange={(value) => { if (!value && !pending) setAction(null) }}>
      {action && <DialogContent showCloseButton={false}><DialogHeader><DialogTitle>{labels[action]}</DialogTitle><DialogDescription>{descriptions[action]}</DialogDescription></DialogHeader>
        {action === 'reopen' && <div className="grid gap-2"><label htmlFor="reopen-reason">Motivo de reapertura</label><textarea id="reopen-reason" className="min-h-24 rounded-md border bg-background p-2" value={reason} disabled={pending} onChange={(event) => setReason(event.target.value)} required /></div>}
        {error && <p role="alert" className="text-destructive">{error}</p>}
        {unresolved !== null && <div className="max-h-48 overflow-auto"><PendingDays days={unresolved} names={names} /></div>}
        <DialogFooter><DialogClose render={<Button variant="outline" disabled={pending} />}>Cancelar</DialogClose><Button disabled={pending || (action === 'reopen' && !reason.trim())} onClick={() => void submit()}>{pending ? 'Procesando...' : 'Confirmar'}</Button></DialogFooter>
      </DialogContent>}
    </Dialog>
  </>
}
