import type { UnresolvedDay } from '../types/weeklyClosing.types'

export function PendingDays({ days, names }: Readonly<{ days: UnresolvedDay[]; names: Map<number, string> }>) {
  const grouped = new Map<number, UnresolvedDay[]>()
  for (const day of days) grouped.set(day.pochiId, [...(grouped.get(day.pochiId) ?? []), day])
  if (!days.length) return <p role="status">No hay días pendientes.</p>
  return <div className="space-y-4">{Array.from(grouped, ([id, entries]) => <section key={id}>
    <h3 className="font-medium">{names.get(id) ?? `Pochi #${id}`}</h3>
    <ul className="list-disc space-y-1 pl-5">{entries.map((day, index) => <li key={`${day.date}-${day.reason}-${index}`}>
      {day.date} — {day.reason === 'MISSING_ACTIVITY' ? 'Sin asignación ni estado diario' : 'Asignación sin liquidación'}
    </li>)}</ul>
  </section>)}</div>
}
