# Inspección frontend — Incremento 09: Weekly Closing Management

**Alcance:** inspección estática enfocada del frontend y de los contratos backend indispensables para integrarlo. No se modificó código ni se ejecutaron pruebas. Este informe es el único archivo creado para la inspección.

## Resumen

- La entrada **Finanzas → Cierres semanales** ya existe para ADMIN y OWNER, pero abre un placeholder; no hay una feature, tipos, API ni hooks de Weekly Closing en el frontend.
- Se pueden reutilizar controles, patrones de listado y detalle, selección de propietario, formularios, confirmaciones, sesión y consultas existentes.
- El backend devuelve días pendientes y sus motivos; el helper genérico de errores solo muestra texto y no extrae la lista estructurada de un 409.
- El listado de cierres devuelve una **lista**, no `SpringPage`. El detalle proporciona historial de reaperturas; los Pochis incluidos se representan mediante IDs.
- La validación de concurrencia con PostgreSQL continúa pendiente; este análisis no certifica integridad financiera concurrente.

## A. Componentes y patrones reutilizables

Los incrementos 06, 07 y 08 corresponden a [assignments](../../frontend/src/features/assignments/), [settlements](../../frontend/src/features/settlements/) y [settlement-rules](../../frontend/src/features/settlement-rules/). Cada feature organiza sus propias API, tipos, hooks, componentes, páginas, esquemas y utilidades según sus necesidades.

| Necesidad | Infraestructura existente |
|---|---|
| Tablas e historial | [Table](../../frontend/src/components/ui/table.tsx), [Card](../../frontend/src/components/ui/card.tsx) y [SettlementsPage](../../frontend/src/features/settlements/pages/SettlementsPage.tsx): tabla de escritorio, tarjetas móviles, filtros aplicados y navegación al detalle. El listado completo es específico del módulo, no un componente genérico extraído. |
| Filtros | [AssignmentsPage](../../frontend/src/features/assignments/pages/AssignmentsPage.tsx) y [SettlementRulesPage](../../frontend/src/features/settlement-rules/pages/SettlementRulesPage.tsx) combinan `Select`, `Input`, aplicar/limpiar y estados de carga/error de opciones. Settlements también conserva filtros seleccionados en la URL. |
| Formularios | [AssignmentForm](../../frontend/src/features/assignments/components/AssignmentForm.tsx) y [SettlementRuleForm](../../frontend/src/features/settlement-rules/components/SettlementRuleForm.tsx) usan React Hook Form, Zod, `Controller`, errores de campo y bloqueo de salida con cambios. |
| Selectores y fechas | [Select](../../frontend/src/components/ui/select.tsx), [Input](../../frontend/src/components/ui/input.tsx) con fecha nativa y [PochiForm](../../frontend/src/features/pochis/components/PochiForm.tsx). No se identificó un selector específico de semana ISO. |
| Confirmación | [Dialog](../../frontend/src/components/ui/dialog.tsx), [SettlementActions](../../frontend/src/features/settlements/components/SettlementActions.tsx) y [RuleValidToDialog](../../frontend/src/features/settlement-rules/components/RuleValidToDialog.tsx) muestran contexto, confirmación y bloqueo durante la mutación. |
| Etiquetas y estados | [Badge](../../frontend/src/components/ui/badge.tsx), [Skeleton](../../frontend/src/components/ui/skeleton.tsx) y [Button](../../frontend/src/components/ui/button.tsx). Las páginas existentes muestran vacío, carga y errores con `role="status"` / `role="alert"` y reintento; no se identificó un componente genérico de alerta de dominio. |
| Detalles | [AssignmentDetailPage](../../frontend/src/features/assignments/pages/AssignmentDetailPage.tsx) presenta datos y auditoría en tarjetas, con carga, 404, error y enlace de retorno. |

Para seleccionar propietarios, [getPochiOwnerOptions](../../frontend/src/features/pochis/api/pochis.api.ts) consulta `/api/users`, y [usePochiOwnerOptions](../../frontend/src/features/pochis/hooks/usePochiOwnerOptions.ts) solo habilita la consulta para ADMIN. [PochiForm](../../frontend/src/features/pochis/components/PochiForm.tsx) muestra usuarios activos y conserva una opción histórica no disponible como deshabilitada; es un precedente de UX, no una regla ya aprobada para cierres. OWNER no debe depender de `/api/users`.

## B. Servicios, consultas y mutaciones

- [api.ts](../../frontend/src/services/api.ts) define Axios con `VITE_API_BASE_URL` y credenciales. [csrf.ts](../../frontend/src/features/auth/api/csrf.ts) gestiona CSRF y emite el evento de sesión ante 401; [settlements.api.ts](../../frontend/src/features/settlements/api/settlements.api.ts) ejemplifica la tipificación de respuestas y `ensureCsrfToken()` antes de escribir.
- [useSettlements](../../frontend/src/features/settlements/hooks/useSettlements.ts) incluye filtros en la clave TanStack Query. [useSettlementMutations](../../frontend/src/features/settlements/hooks/useSettlementMutations.ts) actualiza o invalida detalle/listas y disponibilidad relacionada; también evita actualizar caché si cambió la sesión e invalida disponibilidad en determinados 409.
- [useSettlementRuleMutations](../../frontend/src/features/settlement-rules/hooks/useSettlementRuleMutations.ts) invalida listas, detalles y previews relacionados. [QueryProvider](../../frontend/src/app/providers/QueryProvider.tsx) configura por defecto 30 segundos de `staleTime`, un reintento y sin refetch al recuperar foco.
- El tipo [SpringPage](../../frontend/src/features/assignments/types/assignment.types.ts) sirve para listados paginados existentes, **no** describe la respuesta actual de Weekly Closing.

## C. Navegación y permisos

- [navigation.ts](../../frontend/src/app/router/navigation.ts) ya registra `/app/weekly-closings` para ambos roles. [AppShell](../../frontend/src/layouts/AppShell.tsx) filtra el menú por rol en escritorio y móvil. [router.tsx](../../frontend/src/app/router/router.tsx) genera actualmente un `ShellPlaceholder` para esa entrada y sus subrutas; habrá que sustituirlo al incorporar rutas reales, sin duplicar la ruta comodín.
- [RequireAuth](../../frontend/src/app/router/RequireAuth.tsx) protege el shell y [RequireRole](../../frontend/src/app/router/RequireRole.tsx) muestra acceso denegado para rutas restringidas. Las páginas de Assignments y Settlements ocultan acciones administrativas a OWNER. Los controles existentes utilizan `disabled` para mutaciones pendientes, opciones no disponibles y paginación.
- Según [SecurityConfiguration.java](../../backend/src/main/java/com/administrapochi/configurations/SecurityConfiguration.java), la consulta de cierres está permitida a ADMIN y OWNER; creación, cierre administrativo, reapertura y comentario corresponden a ADMIN; `owner-close` requiere OWNER. El [servicio](../../backend/src/main/java/com/administrapochi/services/WeeklyClosingServiceImpl.java) además verifica la titularidad y el estado. Ocultar o deshabilitar controles no reemplaza estas verificaciones del servidor.

## D. Errores y confirmaciones

[apiErrorMessage](../../frontend/src/services/apiError.ts) muestra `detail` en errores 400/404/409 cuando procede, distingue 403 y deja el 401 al flujo de sesión. Formularios como [SettlementRuleForm](../../frontend/src/features/settlement-rules/components/SettlementRuleForm.tsx) combinan error de formulario y notificación; [ruleErrors.ts](../../frontend/src/features/settlement-rules/utils/ruleErrors.ts) ejemplifica la extracción tipada de errores específicos.

El backend agrega `unresolvedDays` al 409 de semana incompleta en [ApiExceptionHandler](../../backend/src/main/java/com/administrapochi/exceptions/ApiExceptionHandler.java). El helper genérico actual **no extrae ese arreglo**. Para presentarlo se necesitará un parser específico y seguro, conservando el manejo de errores general. [SettlementActions](../../frontend/src/features/settlements/components/SettlementActions.tsx) es un precedente para avisar de una acción irreversible, evitar doble envío y mantener el diálogo bloqueado mientras se confirma.

## E. Capacidades backend disponibles

Contrato confirmado en [WeeklyClosingController](../../backend/src/main/java/com/administrapochi/controllers/WeeklyClosingController.java), [WeeklyClosingResponse](../../backend/src/main/java/com/administrapochi/models/dtos/weeklyclosings/WeeklyClosingResponse.java) y [WeeklyClosingServiceImpl](../../backend/src/main/java/com/administrapochi/services/WeeklyClosingServiceImpl.java):

| Necesidad | Capacidad existente y límite |
|---|---|
| Consultar cierres e históricos | `GET /api/weekly-closings`: filtros opcionales `ownerId`, `weekYear`, `weekNumber`, `status`; devuelve lista sin paginación. |
| Crear | `POST /api/weekly-closings`: `ownerId`, `weekYear`, `weekNumber`. Se crea en `OPEN`; no equivale a cierre administrativo. |
| Consultar detalle y Pochis | `GET /api/weekly-closings/{id}` devuelve `pochiIds`, no nombres históricos. El catálogo [usePochis](../../frontend/src/features/pochis/hooks/usePochis.ts) puede ayudar a resolver etiquetas actuales, pero debe admitirse que falte un Pochi o cambie su propietario. |
| Días pendientes | Respuesta con `complete`, `resolvedDayCount`, `totalDayCount` y `unresolvedDays`; cada pendiente contiene `pochiId`, `date` y `reason`: `MISSING_ACTIVITY` o `MISSING_SETTLEMENT`. El mismo arreglo llega en el 409 específico al intentar el cierre. |
| Cierre administrativo | `POST /api/weekly-closings/{id}/admin-close`. El backend verifica estado, semana transcurrida, secuencia y completitud. `complete` por sí solo no garantiza que la transición sea aceptada. |
| Reapertura | `POST /api/weekly-closings/{id}/reopen` con `reason`; requiere una razón no vacía y estado `ADMIN_CLOSED`. |
| Cierre definitivo | `POST /api/weekly-closings/{id}/owner-close`; el backend comprueba rol, propietario, estado, titularidad de los Pochis y secuencia. `OWNER_CLOSED` no puede reabrirse. |
| Historial de reaperturas | El detalle devuelve `reopens` con fecha, motivo e identificadores/nombre del actor. No existe endpoint independiente; el listado no carga ese historial. |

La preparación se puede consultar **después de crear** el cierre mediante el listado o detalle; no se identificó endpoint de prevalidación para una semana sin cierre. Los IDs y metadatos visibles a OWNER se filtran según la propiedad actual: cuando cambió la propiedad pueden ocultarse comentarios, historial o nombre del propietario. No asumir que una respuesta vacía represente necesariamente ausencia histórica.

## F. Elementos nuevos necesarios

1. Feature específica con contratos TypeScript reales, API, claves y hooks de consulta/mutación, validación de entradas y tratamiento seguro del 409 estructurado.
2. Registro de rutas reales en lugar del placeholder existente; proteger rutas y acciones conforme a los permisos anteriores.
3. Integración de selección de propietario para ADMIN y de año/número de semana ISO. [IsoWeeks](../../backend/src/main/java/com/administrapochi/services/IsoWeeks.java) valida también que la semana 53 exista en el año indicado: no sustituir la autoridad del backend.
4. Presentación de estados, Pochis incluidos, completitud, motivos, transiciones e historial, reutilizando los controles existentes. La forma concreta de las pantallas queda fuera de esta inspección.
5. Invalidación coherente de lista y detalle tras cambios; contemplar dependencias con datos operativos y refresco tras conflictos, sin copiar ciegamente las claves de otro módulo.

## G. Riesgos UX y técnicos

- La lista es no paginada y el servidor calcula completitud por cierre: no prometer paginación del servidor ni asumir rendimiento para historiales grandes.
- El `staleTime` y los cambios concurrentes pueden dejar una previsualización desactualizada; un 409 debe seguir siendo una respuesta normal del servidor y mostrar sus detalles disponibles.
- `MISSING_SETTLEMENT` no significa ausencia de actividad; no confundirlo con `MISSING_ACTIVITY` ni reemplazar asignaciones por estados diarios.
- Las fechas ISO y el año de semana pueden diferir del año calendario en torno a Año Nuevo. Los textos de errores backend pueden llegar en inglés a través de `detail`.
- Los permisos y la visibilidad histórica no se deducen únicamente del rol ni de los IDs actuales de Pochis; OWNER puede recibir datos parciales o 404.
- La UI de Daily Status no está implementada: una semana puede presentar pendientes que no se resuelvan desde este incremento frontend.
- La concurrencia financiera con PostgreSQL aislado sigue sin ejecutarse. No presentar esa garantía como validada.

## H. Recomendaciones

- Reutilizar [usePochiOwnerOptions](../../frontend/src/features/pochis/hooks/usePochiOwnerOptions.ts) solo para ADMIN, `usePochis` para etiquetas actuales y los patrones de carga, error y confirmación; no introducir dependencias antes de identificar una necesidad real.
- Tratar `pochiIds`, `reopens` y `unresolvedDays` según la operación y la visibilidad efectiva; no interpretar la ausencia de metadatos como prueba de inexistencia.
- Mantener explícita la diferencia entre `OPEN`, `ADMIN_CLOSED` y `OWNER_CLOSED`; confirmar de forma inequívoca la irreversibilidad del cierre definitivo.
- Cubrir posteriormente permisos ADMIN/OWNER, límites de año ISO, lista sin paginación, 409 con ambos motivos, recarga tras conflicto, cambio de sesión y datos históricos parcialmente visibles.

**Estado:** inspección terminada. No se implementó el módulo ni se alteraron rutas o dependencias.
