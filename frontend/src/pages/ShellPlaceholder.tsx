export function ShellPlaceholder({ title, home = false }: { title: string; home?: boolean }) {
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {home
          ? 'Bienvenido a AdministraPochi. El panel de inicio estará disponible en un próximo incremento.'
          : 'Esta sección aún no está implementada.'}
      </p>
    </section>
  )
}
