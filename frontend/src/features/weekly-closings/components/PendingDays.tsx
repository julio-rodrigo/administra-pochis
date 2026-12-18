import { Link } from 'react-router-dom'
import { Button } from '../../../components/ui/button'
import type { UnresolvedDay } from '../types/weeklyClosing.types'

export function PendingDays({ days, names, closingId, canResolve = false }: Readonly<{
  days: UnresolvedDay[]
  names: Map<number, string>
  closingId?: number
  canResolve?: boolean
}>) {
  const grouped = new Map<number, UnresolvedDay[]>()
  for (const day of days) grouped.set(day.pochiId, [...(grouped.get(day.pochiId) ?? []), day])
  if (!days.length) return <p role="status">No hay días pendientes.</p>
  return <div className="space-y-4">{Array.from(grouped, ([id, entries]) => <section key={id}>
    <h3 className="font-medium text-lg bg-orange-200 text-orange-900 rounded-lg ps-4">{names.get(id) ?? `Pochi #${id}`}</h3>
    <ul className="list-disc space-y-3 p-3">{entries.map((day, index) => {
      const returnTo = closingId ? `/app/weekly-closings/${closingId}` : ''
      const params = (dateField: string) => new URLSearchParams({ pochiId: String(day.pochiId), [dateField]: day.date, returnTo })
      return <li className='flex flex-wrap gap-2 items-center' key={`${day.date}-${day.reason}-${index}`}>
        <span>{day.date} — {day.reason === 'MISSING_ACTIVITY' ? 'Sin asignación ni estado diario' : 'Asignación sin liquidación'}</span>
        {canResolve && closingId && <div className="mt-2 flex flex-wrap gap-2">
          {
            day.reason === 'MISSING_ACTIVITY' ?
              <>
                <Button
                  nativeButton={false}
                  role="link" variant="default"
                  size="xs"
                  render={
                    <Link to={`/app/daily-statuses/new?${params('statusDate')}`} />
                  }>Registrar estado
                </Button>
                <Button
                  nativeButton={false}
                  role="link" variant="default" size="xs"
                  render={
                    <Link to={`/app/assignments/new?${params('assignmentDate')}`} />
                  }>Crear asignación
                </Button>
              </> : day.reason === 'MISSING_SETTLEMENT' &&
              <Button
                nativeButton={false}
                role="link"
                variant="default"
                size="xs"
                render={
                  <Link to={`/app/settlements/new?${params('workDate')}`} />}>Registrar liquidación
              </Button>
          }
        </div>}
      </li>
    })}</ul>
  </section>)}</div>
}
