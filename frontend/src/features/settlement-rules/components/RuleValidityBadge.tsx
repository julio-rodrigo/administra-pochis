import { Badge } from '../../../components/ui/badge'
import { ruleValidity } from '../utils/ruleValidity'

export function RuleValidityBadge({ validFrom, validTo, today }: Readonly<{
  validFrom: string
  validTo: string | null
  today: string
}>) {
  const status = ruleValidity(validFrom, validTo, today)
  const color = status === 'Vigente' ? 'border-green-200 bg-green-100 text-green-950'
    : status === 'Futura' ? 'border-blue-200 bg-blue-100 text-blue-950'
      : 'border-slate-200 bg-slate-100 text-slate-950'
  return <Badge variant="outline" className={color}>{status}</Badge>
}
