export function isoWeek(date: string): { weekYear: number; weekNumber: number; weekStart: string; weekEnd: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const parsed = new Date(`${date}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date || date.startsWith('0000')) return null
  const monday = new Date(parsed)
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7))
  const thursday = new Date(monday)
  thursday.setUTCDate(thursday.getUTCDate() + 3)
  const year = thursday.getUTCFullYear()
  if (year < 1 || year > 9999) return null
  const jan4 = new Date(thursday)
  jan4.setUTCFullYear(year, 0, 4)
  const firstMonday = new Date(jan4)
  firstMonday.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() + 6) % 7))
  const sunday = new Date(monday)
  sunday.setUTCDate(sunday.getUTCDate() + 6)
  if (monday.getUTCFullYear() < 1 || sunday.getUTCFullYear() > 9999) return null
  return {
    weekYear: year,
    weekNumber: 1 + Math.round((monday.getTime() - firstMonday.getTime()) / 604800000),
    weekStart: monday.toISOString().slice(0, 10),
    weekEnd: sunday.toISOString().slice(0, 10),
  }
}
