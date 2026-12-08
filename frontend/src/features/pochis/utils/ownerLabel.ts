import type { AuthenticatedUser } from '../../auth/types/auth.types'
import type { PochiOwnerOption, PochiResponse } from '../types/pochi.types'

export function ownerNamesById(users?: PochiOwnerOption[]) {
  return new Map(users?.map((candidate) => [candidate.id, candidate.name]))
}

export function ownerLabel(pochi: PochiResponse, user: AuthenticatedUser, names: ReadonlyMap<number, string>, loading = false) {
  if (pochi.ownerId === user.id) return user.name
  if (user.role === 'ADMIN') {
    const owner = names.get(pochi.ownerId)
    if (owner) return owner
    if (loading) return 'Cargando propietario...'
  }
  return `Propietario #${pochi.ownerId}`
}
