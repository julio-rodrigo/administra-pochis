# AdministraPochi frontend

## Desarrollo

Copia `.env.example` a `.env` y ajusta `VITE_API_BASE_URL` para el backend local. Las variables `VITE_*` se exponen al navegador y no deben contener secretos.

```bash
npm run dev
```

La ruta `/` redirige a `/app`, protegida por sesión. `/dashboard` redirige a `/app` para mantener compatibilidad. El shell filtra la navegación por rol y las rutas de escritura utilizan `RequireRole`; el backend sigue siendo la autoridad de permisos. Las secciones aún no implementadas muestran placeholders.

El cliente HTTP envía credenciales y utiliza el flujo existente de sesión y CSRF. El shell reutiliza el logout existente. Los componentes shadcn/ui instalados para el shell usan Base UI y el preset Nova; `input`, `skeleton`, `tooltip` y `use-mobile` son dependencias del componente generado `sidebar`. La navegación fija utiliza sus piezas de composición sin activar el proveedor de colapso ni su cookie. No se añadieron variables de entorno ni dependencias de paquetes.

Los tokens light usan naranja oscuro para mantener contraste con texto blanco. Existe una estructura de tokens `.dark`, pero no hay selector de tema. Aunque `vite-plugin-pwa` figura en las dependencias, la configuración actual de Vite no registra un service worker ni genera un manifest: la instalación PWA requiere un incremento posterior. No se añadió caché de respuestas privadas.

## Estados diarios y resolución de pendientes

`/app/daily-statuses` ofrece listado paginado con filtros en URL y detalle para ADMIN/OWNER. Solo ADMIN accede a creación, edición y eliminación. El formulario permite Pochis inactivos disponibles en el catálogo, mantiene el Pochi fijo al editar y exige comentario para `NOT_WORKED`. `DAY_OFF` afecta todo el Pochi y no valida días trabajados; el backend conserva las restricciones financieras y de semanas cerradas.

En Detalle de cierre semanal, las acciones de cada día pendiente precargan Pochi y fecha sin guardar: `statusDate` para estados diarios, `assignmentDate` para asignaciones y `workDate` para liquidaciones. La liquidación requiere selección explícita de turnos. El parámetro `returnTo` solo acepta destinos internos conocidos; el formulario protege cambios sin guardar. Las mutaciones relevantes invalidan la completitud del cierre, que se vuelve a consultar al regresar.

## Deudas y pagos

`/app/debts` ofrece listado paginado con filtros en URL y detalle para ADMIN y OWNER.
Solo ADMIN crea deudas, registra pagos y cancela deudas pendientes o parcialmente pagadas.
El listado y el detalle muestran el nombre del OWNER; las filas y tarjetas permiten abrir
el detalle con clic, Enter o espacio.
Las respuestas de deuda incluyen `ownerId` y el nuevo campo `ownerName`.
El OWNER histórico es obligatorio; la liquidación es opcional y el servidor verifica su
correspondencia. Las cancelaciones conservan el historial de pagos y el detalle distingue
saldo restante matemático de saldo cobrable. La opción de sugerir deuda desde una liquidación
con faltante precarga un importe editable, pero nunca guarda automáticamente.

El backend verifica los cierres semanales y puede rechazar una operación por conflicto. La
cancelación también requiere la zona horaria financiera configurada en el backend.

## Validación

```bash
npm run build
npm run lint
npm test
```
