const amountFormatter = new Intl.NumberFormat('es-MX', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function amountToMinorUnits(value: number | string): bigint {
  const normalized = typeof value === 'number' ? value.toFixed(2) : value
  const [whole, fraction = ''] = normalized.split('.')
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0').slice(0, 2) || '0')
}

export function formatAmount(value: number): string {
  return `$${amountFormatter.format(value)}`
}

export function amountInputValue(value: number): string {
  return value.toFixed(2)
}

export function formatMinorUnits(value: bigint): string {
  const amount = Number(value) / 100
  return `${value < 0n ? '-$' : '$'}${amountFormatter.format(Math.abs(amount))}`
}
