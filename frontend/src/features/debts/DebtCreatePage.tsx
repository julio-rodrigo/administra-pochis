import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { Skeleton } from '../../components/ui/skeleton'
import { useCurrentUser } from '../auth/hooks/useCurrentUser'
import { authKeys } from '../auth/utils/queryKeys'
import { useDrivers } from '../drivers/hooks/useDrivers'
import { usePochiOwnerOptions } from '../pochis/hooks/usePochiOwnerOptions'
import { getSettlements } from '../settlements/api/settlements.api'
import { useSettlement } from '../settlements/hooks/useSettlement'
import type { SettlementResponse } from '../settlements/types/settlement.types'
import { amountToMinorUnits } from '../settlements/utils/settlementMoney'
import { debtError } from './display'
import { useCreateDebt } from './hooks'
import { debtSchema, type DebtFormValues } from './schemas'

const selectClass = 'h-9 w-full rounded-md border bg-background px-3 text-sm'

function DebtForm({ initial }: Readonly<{ initial?: SettlementResponse }>) {
  const { data: user } = useCurrentUser()
  const drivers = useDrivers()
  const owners = usePochiOwnerOptions(user?.role ?? 'OWNER')
  const client = useQueryClient()
  const navigate = useNavigate()
  const mutation = useCreateDebt()
  const submitting = useRef(false)
  const [failure, setFailure] = useState('')
  const [settlementPage, setSettlementPage] = useState(0)
  const difference = initial ? amountToMinorUnits(initial.expectedAmount) - amountToMinorUnits(initial.acceptedAmount) : 0n
  const form = useForm<DebtFormValues>({
    resolver: zodResolver(debtSchema),
    defaultValues: {
      driverId: initial ? String(initial.driverId) : '', ownerId: '', settlementId: initial ? String(initial.id) : '',
      amount: difference > 0n ? (Number(difference) / 100).toFixed(2) : '', description: '', debtDate: '',
    },
  })
  const driverId = useWatch({ control: form.control, name: 'driverId' })
  const selectedSettlement = useWatch({ control: form.control, name: 'settlementId' })
  const settlements = useQuery({
    queryKey: ['debts', 'settlement-options', driverId, settlementPage],
    queryFn: () => getSettlements({ driverId: Number(driverId), page: settlementPage, size: 20, sort: 'workDate,desc' }),
    enabled: /^[1-9]\d*$/.test(driverId),
  })
  const options = settlements.data?.content ?? []
  const initialOption = initial && driverId === String(initial.driverId) && !options.some((s) => s.id === initial.id) ? initial : undefined
  const session = () => client.getQueryCache().find({ queryKey: authKeys.currentUser(), exact: true })

  async function submit(values: DebtFormValues) {
    if (submitting.current || mutation.isPending) return
    submitting.current = true
    setFailure('')
    const current = session()
    try {
      const debt = await mutation.mutateAsync({
        driverId: Number(values.driverId), ownerId: Number(values.ownerId),
        ...(values.settlementId && { settlementId: Number(values.settlementId) }),
        amount: Number(values.amount), description: values.description.trim(), debtDate: values.debtDate,
      })
      if (current === session()) navigate(`/app/debts/${debt.id}`)
    } catch (error) {
      if (current === session()) setFailure(debtError(error))
    } finally { submitting.current = false }
  }

  return <form onSubmit={(event) => void form.handleSubmit(submit)(event)} className="space-y-5 rounded-xl border p-4 shadow-lg">
    {initial && difference > 0n && <p className="rounded-md border p-3 text-sm">Importe sugerido por la diferencia de la liquidación. Es editable y no se creará ninguna deuda sin confirmar.</p>}
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="grid gap-2 text-sm">Conductor
        <select className={selectClass} {...form.register('driverId', { onChange: () => { form.setValue('settlementId', ''); setSettlementPage(0) } })} disabled={drivers.isPending || drivers.isError || mutation.isPending}>
          <option value="">Selecciona un conductor</option>
          {initial && !drivers.data?.some((d) => d.id === initial.driverId) && <option value={initial.driverId}>{initial.driverName}</option>}
          {drivers.data?.map((driver) => <option key={driver.id} value={driver.id}>{driver.fullName}</option>)}
        </select>{form.formState.errors.driverId && <span role="alert" className="text-destructive">{form.formState.errors.driverId.message}</span>}
      </label>
      <label className="grid gap-2 text-sm">Socio
        <select className={selectClass} {...form.register('ownerId')} disabled={owners.isPending || owners.isError || mutation.isPending}>
          <option value="">Selecciona un socio</option>
          {owners.data?.filter((owner) => owner.role === 'OWNER').map((owner) => <option key={owner.id} value={owner.id}>{owner.name}{owner.active ? '' : ' (inactivo)'}</option>)}
        </select>{form.formState.errors.ownerId && <span role="alert" className="text-destructive">{form.formState.errors.ownerId.message}</span>}
      </label>
      <label className="grid gap-2 text-sm">Liquidación opcional
        <select className={selectClass} {...form.register('settlementId')} disabled={!driverId || settlements.isError || mutation.isPending}>
          <option value="">Sin liquidación</option>
          {initialOption && <option value={initialOption.id}>#{initialOption.id} · {initialOption.workDate} · {initialOption.pochiIdentifier}</option>}
          {selectedSettlement && !initialOption && !options.some((s) => String(s.id) === selectedSettlement) && <option value={selectedSettlement}>Liquidación #{selectedSettlement}</option>}
          {options.map((settlement) => <option key={settlement.id} value={settlement.id}>#{settlement.id} · {settlement.workDate} · {settlement.pochiIdentifier}</option>)}
        </select>
      </label>
      <div className="flex items-end gap-2"><Button type="button" variant="outline" disabled={!settlements.data || settlementPage === 0 || settlements.isFetching} onClick={() => setSettlementPage(settlementPage - 1)}>Liquidaciones anteriores</Button><Button type="button" variant="outline" disabled={!settlements.data || settlements.data.last || settlements.isFetching} onClick={() => setSettlementPage(settlementPage + 1)}>Más liquidaciones</Button></div>
      <label className="grid gap-2 text-sm">Importe<Input inputMode="decimal" {...form.register('amount')} disabled={mutation.isPending} />{form.formState.errors.amount && <span role="alert" className="text-destructive">{form.formState.errors.amount.message}</span>}</label>
      <label className="grid gap-2 text-sm">Fecha de deuda<Input type="date" {...form.register('debtDate')} disabled={mutation.isPending} />{form.formState.errors.debtDate && <span role="alert" className="text-destructive">{form.formState.errors.debtDate.message}</span>}</label>
      <label className="grid gap-2 text-sm sm:col-span-2">Descripción<textarea className="min-h-24 rounded-md border bg-background p-2" maxLength={500} {...form.register('description')} disabled={mutation.isPending} />{form.formState.errors.description && <span role="alert" className="text-destructive">{form.formState.errors.description.message}</span>}</label>
    </div>
    {settlements.isFetching && driverId && <p role="status">Cargando liquidaciones...</p>}
    {settlements.isError && <p role="alert">No se pudieron cargar las liquidaciones. <Button type="button" variant="outline" onClick={() => void settlements.refetch()}>Reintentar</Button></p>}
    {drivers.isError && <p role="alert">No se pudieron cargar conductores. <Button type="button" variant="outline" onClick={() => void drivers.refetch()}>Reintentar</Button></p>}
    {owners.isError && <p role="alert">No se pudieron cargar propietarios. <Button type="button" variant="outline" onClick={() => void owners.refetch()}>Reintentar</Button></p>}
    <p className="text-sm text-muted-foreground">El socio histórico debe corresponder a la liquidación. El servidor verificará esta relación y la semana de la deuda.</p>
    {failure && <p role="alert" className="text-destructive">{failure}</p>}
    <Button type="submit" disabled={mutation.isPending || drivers.isPending || owners.isPending || drivers.isError || owners.isError}>{mutation.isPending ? 'Guardando...' : 'Crear deuda'}</Button>
  </form>
}

export function DebtCreatePage() {
  const [params] = useSearchParams()
  const rawId = params.get('settlementId')
  const id = rawId && /^[1-9]\d*$/.test(rawId) && Number.isSafeInteger(Number(rawId)) ? Number(rawId) : NaN
  const settlement = useSettlement(id)
  return <section className="space-y-4">
    <Link className="text-primary underline" to={Number.isFinite(id) ? `/app/settlements/${id}` : '/app/debts'}>Volver</Link>
    <h1 className="text-2xl font-semibold">Nueva deuda</h1>
    {rawId && !Number.isFinite(id) ? <p role="alert">La liquidación indicada no es válida.</p>
      : rawId && settlement.isPending ? <div role="status"><Skeleton className="h-24 w-full" /></div>
        : rawId && settlement.isError ? <div role="alert"><p>{debtError(settlement.error)}</p><Button variant="outline" onClick={() => void settlement.refetch()}>Reintentar</Button></div>
          : <DebtForm key={rawId ?? 'new'} initial={rawId ? settlement.data : undefined} />}
  </section>
}
