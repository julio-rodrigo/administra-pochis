export const pochiKeys = {
  all: ['pochis'] as const,
  lists: () => [...pochiKeys.all, 'list'] as const,
  list: () => [...pochiKeys.lists()] as const,
  details: () => [...pochiKeys.all, 'detail'] as const,
  detail: (id: number) => [...pochiKeys.details(), id] as const,
  statusMutation: (id: number) => [...pochiKeys.all, 'status', id] as const,
  ownerOptions: () => [...pochiKeys.all, 'owner-options'] as const,
}
