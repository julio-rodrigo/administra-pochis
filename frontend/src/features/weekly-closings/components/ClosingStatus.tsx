import { Badge } from '../../../components/ui/badge'
import type { WeeklyClosingStatus } from '../types/weeklyClosing.types'

const labels: Record<WeeklyClosingStatus, string> = {
  OPEN: 'Abierto',
  ADMIN_CLOSED: 'Cerrado por administración',
  OWNER_CLOSED: 'Cerrado definitivamente',
}

export function ClosingStatus({ status }: Readonly<{ status: WeeklyClosingStatus }>) {
  return <Badge className='bg-orange-200 text-orange-900'>{labels[status] ?? status}</Badge>
}
