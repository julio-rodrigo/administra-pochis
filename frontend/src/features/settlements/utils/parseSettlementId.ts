export function parseSettlementId(value: string | undefined) {
  const id = value && /^\d+$/.test(value) ? Number(value) : NaN
  return Number.isSafeInteger(id) && id > 0 && id <= 2_147_483_647 ? id : NaN
}
