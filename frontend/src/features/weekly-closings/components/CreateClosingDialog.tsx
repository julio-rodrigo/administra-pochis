import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../../../components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog'
import { Input } from '../../../components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../components/ui/select'
import { apiErrorMessage } from '../../../services/apiError'
import { authKeys } from '../../auth/utils/queryKeys'
import type { PochiOwnerOption } from '../../pochis/types/pochi.types'
import { useCreateClosing } from '../hooks/useWeeklyClosings'
import { isoWeek } from '../utils/isoWeek'

export function CreateClosingDialog({ owners, onClose }: Readonly<{ owners: PochiOwnerOption[]; onClose: () => void }>) {
  const [ownerId, setOwnerId] = useState('')
  const [date, setDate] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  const pendingRef = useRef(false)
  const mutation = useCreateClosing()
  const client = useQueryClient()
  const navigate = useNavigate()
  const week = isoWeek(date)
  const options = owners.map((owner) => ({ value: String(owner.id), label: `${owner.name}${owner.active ? '' : ' (inactivo)'}` }))

  async function create() {
    if (pendingRef.current || !week || !owners.some((owner) => String(owner.id) === ownerId)) return
    pendingRef.current = true
    setError('')
    const session = client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })
    try {
      const result = await mutation.mutateAsync({ ownerId: Number(ownerId), weekYear: week.weekYear, weekNumber: week.weekNumber })
      if (session !== client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) return
      onClose()
      void navigate(`/app/weekly-closings/${result.id}`)
    } catch (failure) {
      if (session === client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })) {
        setError(apiErrorMessage(failure) ?? 'La sesión ya no está disponible.')
      }
    } finally { pendingRef.current = false }
  }

  return <Dialog open onOpenChange={(open) => { if (!open && !mutation.isPending) onClose() }}>
    <DialogContent showCloseButton={false}>
      <DialogHeader><DialogTitle>Crear cierre semanal</DialogTitle><DialogDescription>Se creará un cierre abierto con los Pochis actuales del propietario; todavía no estará cerrado.</DialogDescription></DialogHeader>
      <div className="space-y-3">
        <div className="grid gap-2"><label htmlFor="create-owner">Propietario</label>
          <Select items={options} value={ownerId} onValueChange={(value) => { setOwnerId(value ?? ''); setConfirm(false) }}>
            <SelectTrigger id="create-owner" disabled={mutation.isPending}><SelectValue placeholder="Selecciona un propietario" /></SelectTrigger>
            <SelectContent className="p-2 w-full">{options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="grid gap-2"><label htmlFor="create-date">Fecha de la semana</label>
          <Input id="create-date" type="date" value={date} disabled={mutation.isPending} onChange={(event) => { setDate(event.target.value); setConfirm(false) }} />
        </div>
        {week && <p className='text-lg'>Semana {week.weekNumber}:: {week.weekStart} al {week.weekEnd}</p>}
        {date && !week && <p role="alert">Selecciona una fecha válida.</p>}
        {error && <p role="alert" className="text-destructive">{error}</p>}
        {confirm && <p>Confirma la creación del cierre abierto para {owners.find((owner) => String(owner.id) === ownerId)?.name}, semana {week?.weekNumber}/{week?.weekYear}.</p>}
      </div>
      <DialogFooter><DialogClose render={<Button variant="outline" disabled={mutation.isPending} />}>Cancelar</DialogClose>
        {confirm
          ? <Button disabled={mutation.isPending} onClick={() => void create()}>{mutation.isPending ? 'Creando...' : 'Confirmar creación'}</Button>
          : <Button disabled={!week || !ownerId} onClick={() => setConfirm(true)}>Revisar creación</Button>}
      </DialogFooter>
    </DialogContent>
  </Dialog>
}
