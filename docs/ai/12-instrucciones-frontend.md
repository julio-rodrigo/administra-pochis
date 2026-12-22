# Prompt para Copilot — Frontend Incremento 12

Trabaja en el repositorio frontend de AdministraPochi. Lee `12-administrative-management-manifest.md`, `12-charges-administrative-rules-frontend-inspection.md` y el contrato real backend. **Autorización:** implementar ambos módulos frontend; no modificar backend ni inventar contratos.

1. Confirma DTOs reales en código backend o documentación fiable antes de tipar requests/responses. Implementa API/types/schema/hooks específicos de AdministrationCharge y AdministrationFeeRule, reutilizando infraestructura HTTP/CSRF/errores existente.
2. Sustituye placeholder `/app/charges` por listado paginado, filtros Pochi/fechas/adjusted, cards/tabla responsive, estados de carga/vacío/error y detalle `/app/charges/:id` para ADMIN y OWNER.
3. Implementa alta `/app/charges/new` solo ADMIN: Pochi/fecha, amount/note opcionales, ajuste justificado, confirmación, POST y navegación al detalle. No calcules ni prometas importe definitivo a partir de GET applicable: backend determina turnos y Settlements. No crear acciones de editar/cancelar.
4. Agrega `Reglas de cobros administrativos` a `Reglas y catálogos` solo ADMIN, con listado (API devuelve lista, no Page), filtros, detalle, creación, edición, consulta de regla aplicable y desactivación. Dos importes por regla; vigencia inclusiva; ámbito no editable tras alta. Distingue desactivar de cerrar vigencia. No añadas campo active a POST si el DTO no lo acepta; PUT permite reactivación con validación B2.
5. Mantén OWNER solo lectura de cobros propios, sin acceso a reglas. Reutiliza patrones visuales de Settlements, Settlement Rules y Debts, no sus tipos ni semánticas. Presenta 400/404/409 útiles, incluidos conflictos por cierre, Daily Status y traslapes; conserva 401/403 existentes.
6. Implementa pruebas acotadas de API, schemas, roles/rutas, formularios y errores; ejecuta las suites pertinentes y build/typecheck disponibles. No nuevas dependencias ni refactors generales.
7. Entrega lista de archivos modificados, rutas, flujos terminados, pruebas con resultados y pendientes. No afirmar que fue validado contra backend real si no hubo integración.

Usa siempre Pochi/pochi. Implementa las dos funcionalidades en un mismo incremento sin dividir artificialmente el trabajo.
