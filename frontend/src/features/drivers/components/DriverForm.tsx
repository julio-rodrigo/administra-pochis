import { zodResolver } from '@hookform/resolvers/zod'
import { isAxiosError } from 'axios'
import { useEffect, useRef } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Link, useBlocker, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/button'
import { Card, CardContent } from '../../../components/ui/card'
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle,
} from '../../../components/ui/dialog'
import { Input } from '../../../components/ui/input'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '../../../components/ui/select'
import { useQueryClient } from '@tanstack/react-query'
import { getDriver } from '../api/drivers.api'
import { useCreateDriver, useUpdateDriver } from '../hooks/useDriverMutations'
import {
  createDriverSchema, updateDriverSchema,
} from '../schemas/driver.schema'
import type {
  CreateDriverFormInput,
  CreateDriverFormOutput,
} from '../schemas/driver.schema'
import type {
  DriverResponse,
} from '../types/driver.types'
import { bloodTypes } from '../types/driver.types'
import { bloodTypeLabels, driverStatusLabel } from '../utils/driverLabels'
import { driverKeys } from '../utils/queryKeys'

const fieldMessages = {
  firstName: 'Revisa el nombre.',
  firstLastName: 'Revisa el primer apellido.',
  secondLastName: 'Revisa el segundo apellido.',
  curp: 'Revisa la CURP.',
  bloodType: 'Selecciona un tipo de sangre.',
  employmentStatus: 'Revisa el estado laboral.',
} as const

const bloodTypeOptions = bloodTypes.map((value) => ({ value, label: bloodTypeLabels[value] }))

export function DriverForm({ driver }: Readonly<{ driver?: DriverResponse }>) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const create = useCreateDriver()
  const update = useUpdateDriver(driver?.id ?? Number.NaN)
  const submitting = useRef(false)
  const allowNavigation = useRef(false)
  const initialEmploymentStatus = useRef(driver?.employmentStatus).current
  const form = useForm<CreateDriverFormInput, unknown, CreateDriverFormOutput>({
    resolver: zodResolver(createDriverSchema),
    defaultValues: {
      firstName: driver?.firstName ?? '',
      firstLastName: driver?.firstLastName ?? '',
      secondLastName: driver?.secondLastName ?? '',
      curp: driver?.curp ?? '',
      bloodType: driver?.bloodType,
    },
  })
  const { errors, isDirty } = form.formState
  const isPending = form.formState.isSubmitting || create.isPending || update.isPending
  const blocker = useBlocker(({ currentLocation, nextLocation }) => (
    !allowNavigation.current && isDirty && currentLocation.pathname !== nextLocation.pathname
  ))

  useEffect(() => {
    if (!isDirty) return
    const preventUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', preventUnload)
    return () => window.removeEventListener('beforeunload', preventUnload)
  }, [isDirty])

  async function onSubmit(values: CreateDriverFormOutput) {
    if (submitting.current) return
    submitting.current = true
    form.clearErrors('root')
    try {
      let result: DriverResponse
      if (driver) {
        const latest = await queryClient.fetchQuery({
          queryKey: driverKeys.detail(driver.id),
          queryFn: () => getDriver(driver.id),
          staleTime: 0,
        })
        if (latest.employmentStatus !== initialEmploymentStatus) {
          form.setError('root', {
            message: 'El estado laboral cambió desde que abriste el formulario. Se detuvo el guardado; revisa el estado actualizado antes de volver a intentarlo.',
          })
          return
        }
        const request = updateDriverSchema.parse({
          firstName: values.firstName,
          firstLastName: values.firstLastName,
          secondLastName: values.secondLastName,
          bloodType: values.bloodType,
          employmentStatus: initialEmploymentStatus,
        })
        result = await update.mutateAsync(request)
      } else {
        result = await create.mutateAsync(values)
      }
      form.reset({
        firstName: result.firstName,
        firstLastName: result.firstLastName,
        secondLastName: result.secondLastName ?? '',
        curp: result.curp,
        bloodType: result.bloodType,
      })
      toast.success(driver ? 'Conductor actualizado.' : 'Conductor creado.')
      allowNavigation.current = true
      void navigate(`/app/drivers/${result.id}`, { replace: true })
    } catch (error: unknown) {
      const status = isAxiosError(error) ? error.response?.status : undefined
      if (status === 401) return
      if (status === 400 && isAxiosError(error)) {
        const data: unknown = error.response?.data
        const backendErrors = typeof data === 'object' && data !== null && 'errors' in data
          && typeof data.errors === 'object' && data.errors !== null ? data.errors : null
        let mapped = 0
        for (const field of Object.keys(fieldMessages) as (keyof typeof fieldMessages)[]) {
          if (backendErrors && field in backendErrors) {
            form.setError(field === 'employmentStatus' ? 'root' : field, { message: fieldMessages[field] })
            mapped++
          }
        }
        if (backendErrors && mapped > 0 && mapped === Object.keys(backendErrors).length) return
      }
      const message = status === 409
        ? driver
          ? 'El conductor ya no está disponible o cambió mientras editabas. Actualiza la información.'
          : 'La CURP ya está registrada, incluso si el conductor fue eliminado.'
        : status === 404
          ? 'No se encontró el conductor. Actualiza la información.'
          : status === 403
            ? 'No fue posible guardar por permisos o seguridad de la sesión.'
            : 'No fue posible guardar el conductor. Intenta nuevamente.'
      form.setError('root', { message })
      toast.error(message)
    } finally {
      submitting.current = false
    }
  }

  return (
    <>
      <Card className='shadow-lg'>
        <CardContent>
          <form className="grid gap-4" onSubmit={(event) => void form.handleSubmit(onSubmit)(event)} noValidate>
            <div className="grid gap-1.5">
              <label htmlFor="driver-first-name" className="text-sm font-medium">Nombre <span aria-hidden="true">*</span></label>
              <Input id="driver-first-name" maxLength={40} aria-required="true" aria-invalid={Boolean(errors.firstName)} aria-describedby={errors.firstName ? 'driver-first-name-error' : undefined} {...form.register('firstName')} />
              {errors.firstName && <p id="driver-first-name-error" role="alert" className="text-sm text-destructive">{errors.firstName.message}</p>}
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="driver-first-last-name" className="text-sm font-medium">Primer apellido <span aria-hidden="true">*</span></label>
              <Input id="driver-first-last-name" maxLength={40} aria-required="true" aria-invalid={Boolean(errors.firstLastName)} aria-describedby={errors.firstLastName ? 'driver-first-last-name-error' : undefined} {...form.register('firstLastName')} />
              {errors.firstLastName && <p id="driver-first-last-name-error" role="alert" className="text-sm text-destructive">{errors.firstLastName.message}</p>}
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="driver-second-last-name" className="text-sm font-medium">Segundo apellido</label>
              <Input id="driver-second-last-name" maxLength={40} aria-invalid={Boolean(errors.secondLastName)} aria-describedby={errors.secondLastName ? 'driver-second-last-name-error' : undefined} {...form.register('secondLastName')} />
              {errors.secondLastName && <p id="driver-second-last-name-error" role="alert" className="text-sm text-destructive">{errors.secondLastName.message}</p>}
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="driver-curp" className="text-sm font-medium">CURP <span aria-hidden="true">*</span></label>
              <Input id="driver-curp" aria-required="true" readOnly={Boolean(driver)} aria-invalid={Boolean(errors.curp)} aria-describedby={errors.curp ? 'driver-curp-error' : undefined} {...form.register('curp')} />
              {driver && <p className="text-sm text-muted-foreground">La CURP no se puede modificar.</p>}
              {errors.curp && <p id="driver-curp-error" role="alert" className="text-sm text-destructive">{errors.curp.message}</p>}
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="driver-blood-type" className="text-sm font-medium">Tipo de sangre <span aria-hidden="true">*</span></label>
              <Controller
                control={form.control}
                name="bloodType"
                render={({ field }) => (
                  <Select items={bloodTypeOptions} value={field.value ?? null} onValueChange={field.onChange}>
                    <SelectTrigger id="driver-blood-type" ref={field.ref} onBlur={field.onBlur} aria-required="true" aria-invalid={Boolean(errors.bloodType)} aria-describedby={errors.bloodType ? 'driver-blood-type-error' : undefined} className="h-9 w-full sm:max-w-sm">
                      <SelectValue placeholder="Selecciona un tipo de sangre" />
                    </SelectTrigger>
                    <SelectContent>
                      {bloodTypeOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.bloodType && <p id="driver-blood-type-error" role="alert" className="text-sm text-destructive">{errors.bloodType.message}</p>}
            </div>
            {driver && (
              <div className="grid gap-1.5">
                <label htmlFor="driver-employment-status" className="text-sm font-medium">Estado laboral</label>
                <Input id="driver-employment-status" value={driverStatusLabel(driver.employmentStatus)} readOnly />
                <p className="text-sm text-muted-foreground">El estado no se puede cambiar desde el formulario de edición.</p>
                <p className="text-sm text-muted-foreground">La comprobación previa reduce el riesgo de sobrescribir cambios concurrentes, pero el backend no garantiza una comparación atómica.</p>
              </div>
            )}
            {errors.root && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{errors.root.message}</p>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={isPending}>{isPending ? 'Guardando...' : 'Guardar'}</Button>
              <Button nativeButton={false} role="link" variant="outline" render={<Link to={driver ? `/app/drivers/${driver.id}` : '/app/drivers'} />}>Cancelar</Button>
            </div>
          </form>
        </CardContent>
      </Card>
      <Dialog open={blocker.state === 'blocked'} onOpenChange={(open) => { if (!open && blocker.state === 'blocked') blocker.reset() }}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Descartar cambios</DialogTitle>
            <DialogDescription>Hay cambios sin guardar. ¿Quieres salir y descartarlos?</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" disabled={isPending} />}>Seguir editando</DialogClose>
            <Button variant="destructive" disabled={isPending} onClick={() => blocker.state === 'blocked' && blocker.proceed()}>
              Descartar cambios
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
