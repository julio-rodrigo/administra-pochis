import { Badge } from '../../../components/ui/badge'
import type { DailyStatusType } from '../types/dailyStatus.types'
import { dailyStatusLabels } from '../utils/dailyStatusLabels'

const colors: Record<DailyStatusType, string> = {
  DAY_OFF: 'border-green-200 bg-green-100 text-green-950',
  UNION_REST: 'border-orange-200 bg-orange-100 text-orange-950',
  NOT_WORKED: 'border-gray-200 bg-gray-100 text-gray-950',
}

export function DailyStatusBadge({ status }: Readonly<{ status: DailyStatusType }>) {
  return <Badge variant="outline" className={colors[status]}>{dailyStatusLabels[status]}</Badge>
}
