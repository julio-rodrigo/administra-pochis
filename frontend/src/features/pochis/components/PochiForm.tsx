import { zodResolver } from '@hookform/resolvers/zod'
import { isAxiosError } from 'axios'
import { useRef } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '../../../components/ui/button'
import { Card, CardContent } from '../../../components/ui/card'
import { Input } from '../../../components/ui/input'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '../../../components/ui/select'
import { useCreatePochi, useUpdatePochi } from '../hooks/usePochiMutations'
import { createPochiSchema, updatePochiSchema } from '../schemas/pochi.schema'
import type { PochiOwnerOption, PochiResponse } from '../types/pochi.types'

type FormInput = z.input<typeof updatePochiSchema>
type FormOutput = z.output<typeof updatePochiSchema>

const fieldMessages = {
  economicNumber: 'Revisa el número económico.',
  licensePlate: 'Revisa la placa.',
  ownerId: 'Selecciona un propietario válido.',
} as const

export function PochiForm({ pochi, users }: { pochi?: PochiResponse; users: PochiOwnerOption[] }) {
  const navigate = useNavigate()
  const create = useCreatePochi()
  const update = useUpdatePochi(pochi?.id ?? NaN)
  const submitting = useRef(false)
  const form = useForm<FormInput, unknown, FormOutput>({
    resolver: zodResolver(updatePochiSchema),
    defaultValues: {
      economicNumber: pochi?.economicNumber ?? '',
      licensePlate: pochi?.licensePlate ?? '',
      ownerId: pochi?.ownerId ?? 0,
    },
  })
  const { errors } = form.formState
  const isPending = form.formState.isSubmitting || create.isPending || update.isPending
  const activeUsers = users.filter((user) => user.active)
  const currentOwner = pochi && users.find((user) => user.id === pochi.ownerId)
  const preservedOwner = pochi && !currentOwner?.active
    ? { id: pochi.ownerId, name: currentOwner ? `${currentOwner.name} (inactivo)` : `Propietario #${pochi.ownerId} (no disponible)` }
    : undefined

  async function onSubmit(values: FormOutput) {
    if (submitting.current) return
    submitting.current = true
    form.clearErrors('root')
    try {
      if (!activeUsers.some((user) => user.id === values.ownerId) && values.ownerId !== pochi?.ownerId) {
        form.setError('ownerId', { message: 'Selecciona un propietario activo.' })
        return
      }
      const result = pochi
        ? await update.mutateAsync(values)
        : await create.mutateAsync(createPochiSchema.parse({ ...values, unionName: 'UNTRAC' }))
      toast.success(pochi ? 'Pochi actualizado.' : 'Pochi creado.')
      void navigate(`/app/pochis/${result.id}`, { replace: true })
    } catch (error: unknown) {
      const status = isAxiosError(error) ? error.response?.status : undefined
      if (status === 401) return
      if (status === 400 && isAxiosError(error)) {
        const data: unknown = error.response?.data
        const backendErrors = typeof data === 'object' && data !== null && 'errors' in data
          && typeof data.errors === 'object' && data.errors !== null ? data.errors : null
        let mapped = 0
        for (const field of ['economicNumber', 'licensePlate', 'ownerId'] as const) {
          if (backendErrors && field in backendErrors) {
            form.setError(field, { message: fieldMessages[field] })
            mapped++
          }
        }
        if (backendErrors && mapped > 0 && mapped === Object.keys(backendErrors).length) return
      }
      const message = status === 409
        ? 'El número económico o la placa ya están registrados.'
        : status === 404
          ? pochi ? 'No se encontró el Pochi o el propietario. Verifica los datos.' : 'No se encontró el propietario. Selecciona otro.'
          : status === 403
            ? 'No fue posible guardar por permisos o seguridad de la sesión.'
            : 'No fue posible guardar el Pochi. Intenta nuevamente.'
      form.setError('root', { message })
      toast.error(message)
    } finally {
      submitting.current = false
    }
  }

  return (
    <Card className='shadow-lg'>
      <CardContent>
        <form className="grid gap-4" onSubmit={(event) => void form.handleSubmit(onSubmit)(event)} noValidate>
          <div className="grid gap-1.5">
            <label htmlFor="economic-number" className="text-sm font-medium">Número económico <span aria-hidden="true">*</span></label>
            <Input id="economic-number" aria-required="true" aria-invalid={Boolean(errors.economicNumber)} aria-describedby={errors.economicNumber ? 'economic-number-error' : undefined} {...form.register('economicNumber')} />
            {errors.economicNumber && <p id="economic-number-error" role="alert" className="text-sm text-destructive">{errors.economicNumber.message}</p>}
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="license-plate" className="text-sm font-medium">Placa</label>
            <Input id="license-plate" aria-invalid={Boolean(errors.licensePlate)} aria-describedby={errors.licensePlate ? 'license-plate-error' : undefined} {...form.register('licensePlate')} />
            {errors.licensePlate && <p id="license-plate-error" role="alert" className="text-sm text-destructive">{errors.licensePlate.message}</p>}
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="union-name" className="text-sm font-medium">Sindicato</label>
            <Input id="union-name" value={pochi?.unionName ?? 'UNTRAC'} readOnly />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="owner-id" className="text-sm font-medium">Propietario <span aria-hidden="true">*</span></label>
            <Controller
              control={form.control}
              name="ownerId"
              render={({ field }) => {
                const options = [
                  ...(preservedOwner ? [{ value: String(preservedOwner.id), label: preservedOwner.name, disabled: true }] : []),
                  ...activeUsers.map((user) => ({ value: String(user.id), label: user.name, disabled: false })),
                ]
                return (
                  <Select items={options} value={field.value ? String(field.value) : null} onValueChange={(value) => field.onChange(value ? Number(value) : 0)}>
                    <SelectTrigger id="owner-id" ref={field.ref} onBlur={field.onBlur} aria-required="true" aria-invalid={Boolean(errors.ownerId)} aria-describedby={errors.ownerId ? 'owner-id-error' : undefined} className="h-9 w-full">
                      <SelectValue placeholder="Selecciona un propietario" />
                    </SelectTrigger>
                    <SelectContent>
                      {options.map((option) => <SelectItem key={option.value} value={option.value} disabled={option.disabled}>{option.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )
              }}
            />
            {errors.ownerId && <p id="owner-id-error" role="alert" className="text-sm text-destructive">{errors.ownerId.message}</p>}
            {!activeUsers.length && <p className="text-sm text-muted-foreground">No hay propietarios activos disponibles.</p>}
          </div>
          {errors.root && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{errors.root.message}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isPending}>{isPending ? 'Guardando...' : 'Guardar'}</Button>
            <Button nativeButton={false} role="link" variant="outline" render={<Link to={pochi ? `/app/pochis/${pochi.id}` : '/app/pochis'} />}>Cancelar</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
