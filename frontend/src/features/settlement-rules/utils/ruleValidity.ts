import { useEffect, useState } from 'react'

export function localDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function ruleValidity(validFrom: string, validTo: string | null, today: string) {
  if (today < validFrom) return 'Futura'
  if (validTo !== null && today > validTo) return 'Finalizada'
  return 'Vigente'
}

export function useLocalToday() {
  const [today, setToday] = useState(() => localDate(new Date()))

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    function scheduleNextDay() {
      clearTimeout(timer)
      const now = new Date()
      setToday(localDate(now))
      const nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      timer = setTimeout(scheduleNextDay, nextDay.getTime() - now.getTime() + 50)
    }
    scheduleNextDay()
    window.addEventListener('focus', scheduleNextDay)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', scheduleNextDay)
    }
  }, [])

  return today
}
