
import { usePochis } from '@/features/pochis/hooks/usePochis';
import { errorMessage, selectClass } from './utils'
import { Button } from '@/components/ui/button';

export function QueryError({ error, retry }: Readonly<{ error: unknown; retry: () => void }>) {
  const message = errorMessage(error)
  if (!message) return null
  return <div role="alert" className="rounded-xl border p-4 text-sm"><p>{message}</p><Button type="button" variant="outline" className="mt-2" onClick={retry}>Reintentar</Button></div>
}

export function PochiSelect({ name, defaultValue = '', required = false, disabled = false, emptyLabel = 'Todos' }: Readonly<{
  name: string; defaultValue?: string; required?: boolean; disabled?: boolean; emptyLabel?: string
}>) {
  const pochis = usePochis()
  return <div className="space-y-2">
    {pochis.isPending && <span role="status">Cargando Pochis...</span>}
    {pochis.isError && <QueryError error={pochis.error} retry={() => void pochis.refetch()} />}
    {pochis.data && !pochis.isError && <select name={name} defaultValue={defaultValue} required={required} disabled={disabled} className={selectClass}>
      <option value="">{emptyLabel}</option>
      {defaultValue && !pochis.data.some((pochi) => String(pochi.id) === defaultValue) && <option value={defaultValue}>Pochi #{defaultValue}</option>}
      {pochis.data?.map((pochi) => <option key={pochi.id} value={pochi.id}>{pochi.economicNumber}{pochi.active ? '' : ' (inactivo)'}</option>)}
    </select>}
  </div>
}
