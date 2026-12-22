import { Link } from 'react-router-dom'
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card'

export function RulesCatalogPage() {
  return <section className="space-y-6">
    <div><h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Reglas y catálogos</h1>
      <p className="mt-2 text-sm text-muted-foreground">Consulta las reglas de la operación.</p>
    </div>
    <Card className="shadow-lg"><CardHeader><CardTitle>
      <Link to="/app/rules/settlement-rules" className="text-primary underline-offset-4 hover:underline">Reglas de liquidación</Link>
    </CardTitle></CardHeader><CardContent>
      <p className="text-sm text-muted-foreground">Consulta los importes esperados y sus vigencias.</p>
    </CardContent></Card>
    <Card className="shadow-lg"><CardHeader><CardTitle>
      <Link to="/app/rules/administrative" className="text-primary underline-offset-4 hover:underline">Reglas de cobros administrativos</Link>
    </CardTitle></CardHeader><CardContent>
      <p className="text-sm text-muted-foreground">Administra importes y vigencias de cobros administrativos.</p>
    </CardContent></Card>
  </section>
}
