import { z } from 'zod'

export function safeReturnTo(value: string | null): string | null {
  if (!value || !value.startsWith('/app/') || /[\\\s]/.test(value)) return null
  const url = new URL(value, 'https://administrapochi.invalid')
  if (url.origin !== 'https://administrapochi.invalid'
    || !/^\/app\/(?:daily-statuses(?:\/[1-9]\d*)?|weekly-closings\/[1-9]\d*)$/.test(url.pathname)) return null
  return url.pathname + url.search
}

export function withReturnTo(path: string, returnTo: string | null): string {
  const target = safeReturnTo(returnTo)
  if (!target) return path
  const [pathname, search] = path.split('?')
  const params = new URLSearchParams(search)
  params.set('returnTo', target)
  return `${pathname}?${params}`
}

export function readCreationContext(params: URLSearchParams, dateField: string) {
  const rawId = params.get('pochiId')
  const rawDate = params.get(dateField)
  const id = rawId && /^[1-9]\d*$/.test(rawId) && Number.isSafeInteger(Number(rawId)) ? Number(rawId) : 0
  const date = rawDate && z.iso.date().safeParse(rawDate).success ? rawDate : ''
  const rawReturn = params.get('returnTo')
  const returnTo = safeReturnTo(rawReturn)
  const invalid = (rawId !== null && !id) || (rawDate !== null && !date) || (rawReturn !== null && !returnTo)
  return { pochiId: id, date, returnTo, error: invalid ? 'El contexto de navegación contiene valores inválidos. Revisa Pochi y fecha antes de guardar.' : null }
}
