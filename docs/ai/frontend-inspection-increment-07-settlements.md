# Inspección frontend — Incremento 07: Settlements Management

**Fecha:** 2026-12-10  
**Alcance:** inspección de solo lectura del frontend; sin cambios de código.  
**Referencias:** [contexto AdministraPochi](../archive/administra-pochi-contexto.md), [inspección backend Incremento 07](./backend-inspection-increment-07-settlements.md).

## 1. Resumen ejecutivo

- **Confirmado:** la navegación ya incluye **Liquidaciones** en `/app/settlements` para `ADMIN` y `OWNER`; hoy la ruta muestra un placeholder, no una feature.
- **Confirmado:** el patrón más cercano es Assignments: filtros y paginación de servidor, vista de tabla en escritorio y tarjetas en móvil, formularios con React Hook Form/Zod y consultas TanStack Query.
- **Confirmado:** `AssignmentResponse` no incluye estado de liquidación ni un `settlementId`; el módulo no puede reconocer de forma directa asignaciones pendientes.
- **Confirmado:** el cliente de Assignments consulta `/api/pochi-assignments` con filtros de fecha, conductor, Pochi y turno, pero no con filtro de liquidación.
- **Confirmado:** el reporte backend no identifica un endpoint para previsualizar `expectedAmount` ni para listar asignaciones pendientes. El frontend no tiene API/hooks de Settlements o Settlement Rules.
- **Recomendación:** reutilizar Axios/CSRF, claves y hooks de Query por feature, controles UI instalados y tratamiento de errores existente; no duplicar infraestructura.
- **Bloqueante funcional:** acordar cómo seleccionar asignaciones que no estén liquidadas, pues el DTO de asignación no expone esa condición.
- **Pendiente:** confirmar permisos de escritura por rol para Settlements. El frontend limita edición de Assignments a `ADMIN`, pero eso no confirma permisos del backend para Settlements.

## 2. Patrones reutilizables

| Necesidad | Patrón confirmado | Rutas |
|---|---|---|
| Navegación / shell | `navigation` agrupada por sección y roles; sidebar de escritorio y menú móvil | [`navigation.ts`](../../frontend/src/app/router/navigation.ts), [`AppShell.tsx`](../../frontend/src/layouts/AppShell.tsx) |
| Acceso protegido | `RequireAuth` protege `/app`; `RequireRole` protege rutas específicas | [`router.tsx`](../../frontend/src/app/router/router.tsx), [`RequireAuth.tsx`](../../frontend/src/app/router/RequireAuth.tsx), [`RequireRole.tsx`](../../frontend/src/app/router/RequireRole.tsx) |
| Listado responsive | Tabla para escritorio, tarjetas para móvil, filtros y paginación manual | [`AssignmentsPage.tsx`](../../frontend/src/features/assignments/pages/AssignmentsPage.tsx) |
| Formularios y validación | React Hook Form + Zod resolver; `Controller` para `Select`; errores por campo y raíz | [`AssignmentForm.tsx`](../../frontend/src/features/assignments/components/AssignmentForm.tsx), [`assignment.schema.ts`](../../frontend/src/features/assignments/schemas/assignment.schema.ts) |
| Confirmación | Diálogo de confirmación con estado pendiente en acciones destructivas | [`AssignmentActions.tsx`](../../frontend/src/features/assignments/components/AssignmentActions.tsx) |
| Notificaciones | `toast.success/error` de Sonner y prevención de navegación con cambios sin guardar | [`AssignmentForm.tsx`](../../frontend/src/features/assignments/components/AssignmentForm.tsx), [`AssignmentActions.tsx`](../../frontend/src/features/assignments/components/AssignmentActions.tsx) |
| Carga / error | `Skeleton`, mensajes accesibles, reintento; estados vacíos distintos | [`AssignmentsPage.tsx`](../../frontend/src/features/assignments/pages/AssignmentsPage.tsx), [`AssignmentFormPage.tsx`](../../frontend/src/features/assignments/pages/AssignmentFormPage.tsx) |
| API segura | Axios compartido con cookies; CSRF asegurado para mutaciones | [`api.ts`](../../frontend/src/services/api.ts), [`csrf.ts`](../../frontend/src/features/auth/api/csrf.ts) |
| Consulta/caché | Hooks feature-locales, query keys estructuradas, invalidación tras mutación y defensa ante cambio de sesión | [`useAssignments.ts`](../../frontend/src/features/assignments/hooks/useAssignments.ts), [`useAssignmentMutations.ts`](../../frontend/src/features/assignments/hooks/useAssignmentMutations.ts), [`queryKeys.ts`](../../frontend/src/features/assignments/utils/queryKeys.ts) |
| Selectores de entidades | Select con opciones cargadas desde hooks; listas de Pochis y conductores | [`AssignmentForm.tsx`](../../frontend/src/features/assignments/components/AssignmentForm.tsx), [`usePochis.ts`](../../frontend/src/features/pochis/hooks/usePochis.ts), [`useDrivers.ts`](../../frontend/src/features/drivers/hooks/useDrivers.ts) |
| Errores de negocio | Traducción común de errores Axios 400/404/409 que usa `detail` cuando existe | [`assignmentDisplay.ts`](../../frontend/src/features/assignments/components/assignmentDisplay.ts) |

### Componentes UI instalados y faltantes

- **Confirmado, disponibles en `frontend/src/components/ui/`:** `table`, `card`, `button`, `input`, `select`, `dialog`, `dropdown-menu`, `badge`, `skeleton`, `sonner`, `field`, `label`, `sheet`.
- **Confirmado, no encontrados en el inventario UI inspeccionado:** componentes dedicados de calendario/date-picker, checkbox y selector múltiple. Assignments usa `<input type="date">`; la paginación también está implementada directamente en la página.
- **Recomendación:** reutilizar componentes disponibles y controles nativos ya usados; no se evidencia necesidad de añadir dependencias para iniciar el diseño.

## 3. Rutas, roles y navegación

- **Confirmado:** el ítem de navegación `settlements` tiene ruta `/app/settlements`, icono financiero y roles `ADMIN`/`OWNER` ([`navigation.ts`](../../frontend/src/app/router/navigation.ts)).
- **Confirmado:** el shell muestra navegación filtrada por rol en escritorio y móvil. La sesión debe estar autenticada para entrar a `/app` ([`AppShell.tsx`](../../frontend/src/layouts/AppShell.tsx), [`router.tsx`](../../frontend/src/app/router/router.tsx)).
- **Confirmado:** no existe página Settlement registrada en el router. La ruta aparece actualmente en las rutas comodín de `ShellPlaceholder` para ambos roles ([`router.tsx`](../../frontend/src/app/router/router.tsx), [`ShellPlaceholder.tsx`](../../frontend/src/pages/ShellPlaceholder.tsx)).
- **Confirmado:** Assignments permite consulta para ambos roles y solo presenta acciones de mutación a `ADMIN`; sus rutas de nueva asignación/edición están bajo `RequireRole` ([`router.tsx`](../../frontend/src/app/router/router.tsx), [`AssignmentsPage.tsx`](../../frontend/src/features/assignments/pages/AssignmentsPage.tsx)).
- **Pendiente:** el reporte backend confirma alcance de lectura por Owner, pero no deja inequívoco el permiso backend de crear/actualizar/eliminar Settlements. No asumir que ocultar controles en frontend sustituye autorización del servidor.

## 4. Servicios, tipos y compatibilidad backend

### Pochi Assignments

- **Confirmado:** API existente `GET /api/pochi-assignments`, `GET /api/pochi-assignments/{id}`, además de POST/PUT/DELETE ([`assignments.api.ts`](../../frontend/src/features/assignments/api/assignments.api.ts)).
- **Confirmado:** filtros del cliente: `assignmentDate`, `startDate`, `endDate`, `driverId`, `pochiId`, `shift`, `page`, `size`, `sort`; filtros de fecha exacta y rango no se pueden combinar ([`assignment.types.ts`](../../frontend/src/features/assignments/types/assignment.types.ts), [`assignment.schema.ts`](../../frontend/src/features/assignments/schemas/assignment.schema.ts)).
- **Confirmado:** `AssignmentResponse` expone id, fecha, turno, ID/identificador de Pochi, ID/nombre de conductor, notas y auditoría; no tiene `settlementId`, `settled`, ni relación con Settlement ([`assignment.types.ts`](../../frontend/src/features/assignments/types/assignment.types.ts)).
- **Recomendación:** el hook `useAssignments` se puede reutilizar para consultar candidatos con filtros existentes. El filtro debe considerar que los datos son paginados y no equivalen a “pendientes”.
- **Bloqueante:** no hay forma confirmada en las respuestas de separar asignaciones ya liquidadas. El backend inspeccionado no ofrece endpoint dedicado para pendientes; un intento de POST podría terminar en conflicto 409, pero eso no resuelve la selección correcta previa.

### Pochis y conductores

- **Confirmado:** `usePochis()` y `useDrivers()` consumen endpoints que tipan como listas completas, y sus APIs actuales no reciben filtros/paginación ([`pochis.api.ts`](../../frontend/src/features/pochis/api/pochis.api.ts), [`drivers.api.ts`](../../frontend/src/features/drivers/api/drivers.api.ts)).
- **Confirmado:** Assignments filtra opciones de formulario a Pochis activos y conductores con estado `ACTIVE`; para edición conserva la opción histórica no disponible como deshabilitada ([`AssignmentForm.tsx`](../../frontend/src/features/assignments/components/AssignmentForm.tsx)).
- **Recomendación:** en Settlements, reutilizar estos hooks solo para etiquetas/filtros si sus listas y alcance por rol bastan; las asignaciones ya traen `driverName` y `pochiIdentifier`.

### Contrato Settlements disponible según reporte backend

El reporte backend documenta estos contratos; **no hay implementación de cliente Settlement en el frontend**:

| Operación | Contrato reportado | Compatibilidad |
|---|---|---|
| Crear | `POST /api/settlements`, body `pochiAssignmentIds`, `acceptedAmount`, `adjustmentReason`, `notes`; respuesta `SettlementResponse` | Requiere nuevos tipos/API/hook. `expectedAmount` lo calcula el backend y no es campo de entrada. |
| Consultar detalle | `GET /api/settlements/{id}` | Requiere nuevo tipo/API/hook. |
| Listar | `GET /api/settlements` con `driverId`, `pochiId`, `workDate`, `workDateFrom`, `workDateTo`, paginación Spring | La paginación manual de Assignments es reutilizable como patrón; este listado no debe asumir que sus parámetros de fecha tienen los nombres de Assignments. |
| Actualizar | `PUT /api/settlements/{id}` con `acceptedAmount`, `adjustmentReason`, `notes` | La UI debe conservar `expectedAmount` histórico y validar motivo de ajuste según respuesta. |
| Eliminar | `DELETE /api/settlements/{id}` | Reutilizar patrón de confirmación; tratar posibles errores de cierre/cargo según contrato backend. |

**Campos de respuesta descritos por backend:** `id`, `driverId`, `driverName`, `pochiId`, `pochiIdentifier`, `workDate`, `expectedAmount`, `acceptedAmount`, `adjustmentReason`, `notes`, `pochiAssignments`, auditoría y timestamps. Mantener los nombres del DTO; no reutilizar el tipo de asignación como si su estructura anidada fuera idéntica sin verificarla contra el DTO backend.

## 5. Datos, formularios y errores

- **TanStack Query confirmado:** provider global con `staleTime: 30s`, `refetchOnWindowFocus: false`, `retry: 1` ([`QueryProvider.tsx`](../../frontend/src/app/providers/QueryProvider.tsx)). Assignments usa query keys específicas para listas/detalle/mutaciones y las invalida luego de mutaciones.
- **Recomendación:** definir claves de Settlements separadas y, al crear/actualizar/eliminar, invalidar listas y detalles afectados. Tras crear, refrescar también las consultas de asignaciones para evitar opciones obsoletas; no asumir que eso resolverá el indicador de “ya liquidada”.
- **Errores HTTP confirmado:** el interceptor compartido dispara evento de sesión no autorizada para 401 (excepto endpoints auth); 403 se presenta como falta de permisos en páginas de Assignments; 400/404/409 pueden mostrar `detail` del backend y tener mensaje fallback ([`csrf.ts`](../../frontend/src/features/auth/api/csrf.ts), [`assignmentDisplay.ts`](../../frontend/src/features/assignments/components/assignmentDisplay.ts)).
- **Recomendación:** reutilizar el patrón de error de negocio para explicar conflictos de regla, asignación ya liquidada, cierre y cargo, preservando el `detail` cuando la respuesta lo incluya. Para 401, dejar actuar al flujo de sesión existente.
- **Confirmado:** no se hallaron utilidades de formato monetario en el código inspeccionado. `expectedAmount` y `acceptedAmount` son `BigDecimal` en backend; sus tipos de respuesta deben tratarse como valores monetarios numéricos/serializados según JSON observado, no como un contrato local ya existente. Los formularios actuales usan Zod/RHF e inputs nativos; no hay patrón monetario compartido confirmado.

## 6. Limitaciones y riesgos

1. **Bloqueante — asignaciones pendientes:** el tipo/API actual no marca qué asignaciones ya pertenecen a un Settlement. La disponibilidad no puede derivarse de los campos actuales sin consulta adicional de Settlements, estrategia costosa por paginación, o una capacidad backend no documentada.
2. **Bloqueante — importe esperado previo al guardado:** el reporte backend no describe endpoint de preview; la UI no puede mostrar un `expectedAmount` confiable antes de crear con los servicios actuales. El POST devuelve el importe esperado en la respuesta.
3. **Recomendación — datos elegibles:** las listas de Pochis/conductores son colecciones sin paginación en el contrato frontend inspeccionado. Revisar volumen real antes de depender de ellas para filtros/selección.
4. **Pendiente — autorización de mutaciones:** confirmar si OWNER podrá crear, modificar o eliminar, independientemente de que la navegación permita consultar la sección.
5. **Pendiente — reglas UX del importe:** definir formato/moneda y cómo mostrar `expectedAmount` y `acceptedAmount`; no existe convención monetaria identificada.
6. **Recomendación — conflictos:** mantener errores 409 accionables; no tratar errores de negocio como éxito ni como fallo genérico sin contexto.

## 7. Archivos probables para implementación posterior

Solo como inventario de impacto, no se crearon ni modificaron:

- Nuevos archivos probables bajo `frontend/src/features/settlements/`: `api/`, `types/`, `schemas/`, `hooks/`, `utils/`, `components/` y `pages/`, siguiendo Assignments.
- [`frontend/src/app/router/router.tsx`](../../frontend/src/app/router/router.tsx): reemplazar el placeholder de `/app/settlements` por páginas reales y decidir rutas protegidas de mutación.
- [`frontend/src/app/router/navigation.ts`](../../frontend/src/app/router/navigation.ts): el ítem ya existe; probablemente no requiere cambio, salvo que cambien roles o etiqueta.
- [`frontend/src/features/assignments/types/assignment.types.ts`](../../frontend/src/features/assignments/types/assignment.types.ts) o APIs existentes: no modificar hasta resolver cómo se identifica una asignación ya liquidada y definir si se puede exponer esa información.

## 8. Preguntas abiertas que afectan el diseño

1. ¿La vista debe listar solo asignaciones pendientes? Si sí, ¿qué fuente/contrato autorizado identificará las ya liquidadas, dado que AssignmentResponse no tiene ese dato?
2. ¿Se requiere mostrar el importe esperado antes de guardar? El reporte backend no registra endpoint de cálculo previo; si no existe vista previa, se mostraría al recibir la respuesta del POST.
3. ¿Qué operaciones se permiten a `OWNER` (consulta únicamente o también cambios)? La navegación actual contempla ambos roles, pero las mutaciones de Assignments son solo ADMIN y el permiso backend de Settlements no queda especificado en el reporte.
4. ¿Qué formato de moneda y política de entrada se desea para los importes? No hay patrón de dinero existente identificado.

---

**Resultado:** inspección frontend completada; no se implementó Settlements ni se modificaron componentes.
