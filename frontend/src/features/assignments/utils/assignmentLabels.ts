export function assignmentShiftLabel(shift: string) {
  switch (shift) {
    case 'MORNING': return 'Mañana'
    case 'AFTERNOON': return 'Tarde'
    case 'FULL_DAY': return 'Día completo'
    default: return shift
  }
}
