import type { DailyStatusType } from '../types/dailyStatus.types'

export const dailyStatusLabels: Record<DailyStatusType, string> = {
  DAY_OFF: 'Día libre',
  UNION_REST: 'Descanso sindical',
  NOT_WORKED: 'No trabajado',
}
