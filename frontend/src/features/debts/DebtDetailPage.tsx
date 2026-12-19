import { zodResolver } from '@hookform/resolvers/zod'
import { useIsMutating, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/dialog'
import { Input } from '../../components/ui/input'
import { Skeleton } from '../../components/ui/skeleton'
import { useCurrentUser } from '../auth/hooks/useCurrentUser'
import { authKeys } from '../auth/utils/queryKeys'
import { formatAmount } from '../settlements/utils/settlementMoney'
import { debtError, debtStatusLabels } from './display'
import { useCancelDebt, useCreateDebtPayment, useDebt, useDebtPayments } from './hooks'
import { cancelSchema, paymentSchema } from './schemas'
import type { Debt } from './types'

function Actions({ debt }: Readonly<{ debt: Debt }>) {
  const [action, setAction] = useState<'pay' | 'cancel' | null>(null)
  const [failure, setFailure] = useState('')
  const submitting = useRef(false)
  const client = useQueryClient()
  const payment = useCreateDebtPayment(debt.id)
  const cancel = useCancelDebt(debt.id)
  const pending = useIsMutating({ mutationKey: ['debts', 'mutation', debt.id], exact: true }) > 0
  const paymentForm = useForm({ resolver: zodResolver(paymentSchema(debt.collectibleAmount)), defaultValues: { amount: '', paymentDate: '', notes: '' } })
  const cancelForm = useForm({ resolver: zodResolver(cancelSchema), defaultValues: { cancellationReason: '' } })
  const session = () => client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })

  function open(next: 'pay' | 'cancel') {
    setFailure('')
    paymentForm.reset()
    cancelForm.reset()
    setAction(next)
  }
  async function run(operation: () => Promise<unknown>) {
    if (submitting.current || pending) return
    submitting.current = true
    setFailure('')
    const current = session()
    try {
      await operation()
      if (current === session()) setAction(null)
    } catch (error) {
      if (current === session()) setFailure(debtError(error))
    } finally { submitting.current = false }
  }
  if (debt.status !== 'PENDING' && debt.status !== 'PARTIALLY_PAID') return null
  return <>
    <div className="flex flex-wrap gap-2">
      <Button disabled={pending || debt.collectibleAmount <= 0} onClick={() => open('pay')}>Registrar pago</Button>
      <Button variant="outline" disabled={pending} onClick={() => open('cancel')}>Cancelar deuda</Button>
    </div>
    <Dialog open={action !== null} onOpenChange={(open) => { if (!open && !pending) setAction(null) }}>
      {action === 'pay' && <DialogContent showCloseButton={false}>
        <DialogHeader><DialogTitle>Registrar pago</DialogTitle><DialogDescription>El pago quedará registrado sin opción de reversión. Saldo cobrable: {formatAmount(debt.collectibleAmount)}.</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={(event) => void paymentForm.handleSubmit((values) => run(() => payment.mutateAsync({ amount: Number(values.amount), paymentDate: values.paymentDate, notes: values.notes.trim() || null })))(event)}>
          <label className="grid gap-2">Importe<Input inputMode="decimal" {...paymentForm.register('amount')} disabled={pending} />{paymentForm.formState.errors.amount && <span role="alert" className="text-destructive">{paymentForm.formState.errors.amount.message}</span>}</label>
          <label className="grid gap-2">Fecha de pago<Input type="date" {...paymentForm.register('paymentDate')} disabled={pending} />{paymentForm.formState.errors.paymentDate && <span role="alert" className="text-destructive">{paymentForm.formState.errors.paymentDate.message}</span>}</label>
          <label className="grid gap-2">Notas<textarea className="min-h-20 rounded-md border bg-background p-2" maxLength={500} {...paymentForm.register('notes')} disabled={pending} /></label>
          {failure && <p role="alert" className="text-destructive">{failure}</p>}
          <DialogFooter><DialogClose render={<Button type="button" variant="outline" disabled={pending} />}>Volver</DialogClose><Button type="submit" disabled={pending}>{pending ? 'Registrando...' : 'Confirmar pago'}</Button></DialogFooter>
        </form>
      </DialogContent>}
      {action === 'cancel' && <DialogContent showCloseButton={false}>
        <DialogHeader><DialogTitle>Cancelar deuda</DialogTitle><DialogDescription>Los pagos anteriores se conservan; no se podrán registrar pagos posteriores.</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={(event) => void cancelForm.handleSubmit((values) => run(() => cancel.mutateAsync(values.cancellationReason.trim())))(event)}>
          <label className="grid gap-2">Motivo de cancelación<textarea className="min-h-24 rounded-md border bg-background p-2" maxLength={500} {...cancelForm.register('cancellationReason')} disabled={pending} />{cancelForm.formState.errors.cancellationReason && <span role="alert" className="text-destructive">{cancelForm.formState.errors.cancellationReason.message}</span>}</label>
          {failure && <p role="alert" className="text-destructive">{failure}</p>}
          <DialogFooter><DialogClose render={<Button type="button" variant="outline" disabled={pending} />}>Volver</DialogClose><Button type="submit" disabled={pending}>{pending ? 'Cancelando...' : 'Confirmar cancelación'}</Button></DialogFooter>
        </form>
      </DialogContent>}
    </Dialog>
  </>
}

export function DebtDetailPage() {
  const { id: rawId } = useParams()
  const id = rawId && /^[1-9]\d*$/.test(rawId) && Number.isSafeInteger(Number(rawId)) ? Number(rawId) : NaN
  const query = useDebt(id)
  const payments = useDebtPayments(id)
  const { data: user } = useCurrentUser()
  const status = isAxiosError(query.error) ? query.error.response?.status : undefined
  const debt = query.data
  return <section className="space-y-5">
    <Link className="text-primary underline" to="/app/debts">Volver a deudas</Link>
    <div className="flex flex-col gap-3 sm:flex-row sm:justify-between"><h1 className="text-2xl font-semibold">Detalle de deuda</h1>{debt && !query.isError && user?.role === 'ADMIN' && <Actions debt={debt} />}</div>
    {!Number.isFinite(id) || status === 404 ? <p role="status">Deuda no encontrada.</p> : <>
      {query.isPending && <div role="status" aria-label="Cargando deuda"><Skeleton className="h-24 w-full" /></div>}
      {query.isError && status !== 404 && <div role="alert"><p>{debtError(query.error)}</p><Button variant="outline" onClick={() => void query.refetch()}>Reintentar</Button></div>}
      {debt && !query.isError && <>
        <Card className='shadow-lg'><CardHeader><CardTitle>Deuda #{debt.id} · {debtStatusLabels[debt.status]}</CardTitle></CardHeader><CardContent><dl className="grid gap-4 sm:grid-cols-2">
          <div><dt>Conductor</dt><dd>{debt.driverName} (#{debt.driverId})</dd></div>
          <div><dt>OWNER histórico</dt><dd>{debt.ownerName} (#{debt.ownerId})</dd></div>
          <div><dt>Liquidación</dt><dd>{debt.settlementId ? <Link className="text-primary underline" to={`/app/settlements/${debt.settlementId}`}>#{debt.settlementId}</Link> : 'Sin liquidación'}</dd></div>
          <div><dt>Fecha</dt><dd>{debt.debtDate}</dd></div><div><dt>Importe original</dt><dd>{formatAmount(debt.amount)}</dd></div>
          <div><dt>Total pagado</dt><dd>{formatAmount(debt.paidAmount)}</dd></div>
          <div><dt>Saldo restante</dt><dd>{formatAmount(debt.remainingAmount)}</dd></div>
          <div><dt>Saldo cobrable</dt><dd>{formatAmount(debt.collectibleAmount)}</dd></div>
          <div className="sm:col-span-2"><dt>Descripción</dt><dd className="whitespace-pre-wrap break-words">{debt.description}</dd></div>
          {debt.status === 'CANCELLED' && <><div><dt>Motivo de cancelación</dt><dd>{debt.cancellationReason}</dd></div><div><dt>Cancelada por</dt><dd>{debt.cancelledByName ?? 'No disponible'} · {debt.cancelledAt ?? 'Fecha no disponible'}</dd></div></>}
          <div><dt>Creada por</dt><dd>{debt.createdByName ?? 'No disponible'} · {debt.createdAt}</dd></div>
        </dl></CardContent></Card>
        <Card className='shadow-lg'><CardHeader><CardTitle>Historial de pagos</CardTitle></CardHeader><CardContent>
          {payments.isPending && <div role="status">Cargando pagos...</div>}
          {payments.isError && <div role="alert"><p>{debtError(payments.error)}</p><Button variant="outline" onClick={() => void payments.refetch()}>Reintentar pagos</Button></div>}
          {payments.data && !payments.isError && (payments.data.length ? <ul className="space-y-3">{payments.data.map((payment) => <li key={payment.id} className="rounded-lg border p-3">
            <p className="font-medium">{formatAmount(payment.amount)} · {payment.paymentDate}</p><p className="text-sm">Registrado por {payment.createdByName ?? 'No disponible'}</p>{payment.notes && <p className="whitespace-pre-wrap break-words text-sm">{payment.notes}</p>}
          </li>)}</ul> : <p role="status">No hay pagos registrados.</p>)}
        </CardContent></Card>
      </>}
    </>}
  </section>
}
