export const driverKeys = {
  all: ['drivers'] as const,
  lists: () => [...driverKeys.all, 'list'] as const,
  list: () => [...driverKeys.lists()] as const,
  details: () => [...driverKeys.all, 'detail'] as const,
  detail: (id: number) => [...driverKeys.details(), id] as const,
  deleted: () => [...driverKeys.all, 'deleted'] as const,
  mutation: (id: number) => [...driverKeys.all, 'mutation', id] as const,
}
