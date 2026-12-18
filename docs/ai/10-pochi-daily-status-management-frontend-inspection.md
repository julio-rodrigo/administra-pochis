# Incremento 10: Pochi Daily Status Management — inspección frontend

Fecha: 2026-12-18.

## 1. Resumen ejecutivo

Inspección estática y enfocada en navegación, servicios compartidos y los módulos Pochis, Assignments, Settlements y Weekly Closing. No se ejecutaron aplicación, pruebas, builds ni instalaciones. No se revisó nuevamente el backend. El único archivo generado es este reporte, solicitado como entregable.

**Confirmado:** el menú ya tiene “Estados diarios” en `/app/daily-statuses`, visible para ADMIN y OWNER. La ruta todavía se resuelve mediante un placeholder; no se encontró implementación de Daily Status en los módulos inspeccionados. Fuentes: [navigation.ts](../../frontend/src/app/router/navigation.ts), [router.tsx](../../frontend/src/app/router/router.tsx), [ShellPlaceholder.tsx](../../frontend/src/pages/ShellPlaceholder.tsx).

La implementación puede apoyarse en componentes visuales compartidos, Axios, TanStack Query, React Hook Form, Zod y Sonner ya utilizados. No necesita dependencias nuevas. Los listados, filtros, formularios y acciones existentes son principalmente **patrones adaptables**, no componentes CRUD genéricos.

**Premisas aprobadas, no pendientes de revisión:** ADMIN decide DAY_OFF sin validar cinco días; el estado cubre el Pochi completo; no requiere liquidación ni cargo administrativo; UNION_REST y NOT_WORKED conservan las restricciones backend; OWNER solo consulta. No se propone modificar backend.

## 2. Arquitectura y navegación

- **Rutas:** React Router con `createBrowserRouter`. `SessionLostListener` envuelve la navegación; `RequireAuth` protege la aplicación; `AppShell` aporta menú, cabecera y `Outlet`. Las pantallas de lectura de los cuatro módulos están dentro del shell. [router.tsx](../../frontend/src/app/router/router.tsx).
- **Menú:** configuración declarativa con `id`, `label`, `path`, icono y `roles`. Estados diarios ya pertenece al grupo Operación y utiliza `CalendarCheck`. No hace falta otra entrada. [navigation.ts](../../frontend/src/app/router/navigation.ts).
- **Protección:** creación y edición se registran bajo `RequireRole roles={adminRoles}`; las lecturas quedan disponibles para usuarios autenticados. El menú filtra entradas por rol, pero eso no sustituye la protección de rutas. [RequireRole.tsx](../../frontend/src/app/router/RequireRole.tsx), [AppShell.tsx](../../frontend/src/layouts/AppShell.tsx).
- **Organización:** módulos en `features/<módulo>` con `api`, `components`, `hooks`, `pages`, `schemas`, `types` y `utils`. Assignments y Settlements son referencias completas. [assignments/](../../frontend/src/features/assignments/), [settlements/](../../frontend/src/features/settlements/).
- **Incorporación mínima:** registrar páginas concretas para `/app/daily-statuses`, detalle, creación y edición; retirar esa entrada de la generación de rutas placeholder. Dejar el wildcard actual podría presentar una pantalla “no implementada” ante subrutas inválidas. [router.tsx](../../frontend/src/app/router/router.tsx).

## 3. Componentes reutilizables

### Reutilización directa

| Necesidad | Recursos existentes | Observación |
|---|---|---|
| Listados | `Table`, `Card`, `Button`, `Badge` | Primitivas; no incluyen lógica de negocio |
| Formularios | `Input`, `Select`, `Button`, `Card` | React Hook Form y Zod ya integrados |
| Fechas | `Input type="date"` | No se identificó un DatePicker compartido en el catálogo inspeccionado |
| Confirmación | `Dialog` y sus elementos | Composición controlada con título, descripción y botones |
| Acciones | `DropdownMenu` | Patrón Ver / Editar / Eliminar |
| Carga | `Skeleton` y texto con `role="status"` | Incluye estados de actualización |
| Notificaciones | `toast` de Sonner | El `Toaster` ya está montado globalmente |
| Pochis | `usePochis`, `getPochis`, `PochiResponse` | Opciones por `id` y `economicNumber` |
| Errores | `apiErrorMessage` | Tratamiento compartido de errores HTTP |

Fuentes: [components/ui/](../../frontend/src/components/ui/), [main.tsx](../../frontend/src/main.tsx), [usePochis.ts](../../frontend/src/features/pochis/hooks/usePochis.ts), [pochis.api.ts](../../frontend/src/features/pochis/api/pochis.api.ts), [pochi.types.ts](../../frontend/src/features/pochis/types/pochi.types.ts), [apiError.ts](../../frontend/src/services/apiError.ts).

### Patrones que requieren adaptación

- **Listado responsive y filtros:** Assignments y Settlements muestran tarjetas por debajo de `xl` y tabla desde `xl`; usan borrador de filtros, Aplicar, Limpiar y reinicio a página cero. [AssignmentsPage.tsx](../../frontend/src/features/assignments/pages/AssignmentsPage.tsx), [SettlementsPage.tsx](../../frontend/src/features/settlements/pages/SettlementsPage.tsx).
- **Paginación:** Anterior / Siguiente, total de registros y página actual; botones deshabilitados durante consultas. La lógica está dentro de las páginas, no en un paginador compartido. Pochis filtra en memoria y Weekly Closing usa un arreglo sin paginación: no son las referencias adecuadas para la paginación de Daily Status.
- **Selector de Pochi:** se compone localmente con `Select` y datos de `usePochis`; no hay un `PochiSelect` compartido en lo inspeccionado. AssignmentForm limita a activos; SettlementForm utiliza los recibidos. No copiar automáticamente el filtro de activos. [AssignmentForm.tsx](../../frontend/src/features/assignments/components/AssignmentForm.tsx), [SettlementForm.tsx](../../frontend/src/features/settlements/components/SettlementForm.tsx).
- **Formulario:** resolver Zod, `Controller` para selects, mensajes por campo, error raíz, bloqueo de doble envío y protección de cambios sin guardar con `useBlocker` y `beforeunload`. [AssignmentForm.tsx](../../frontend/src/features/assignments/components/AssignmentForm.tsx).
- **Eliminar:** diálogo que identifica el registro, explica irreversibilidad y bloquea confirmaciones repetidas. La composición es reutilizable como patrón; `AssignmentActions` está acoplado a asignaciones. [AssignmentActions.tsx](../../frontend/src/features/assignments/components/AssignmentActions.tsx).
- **Páginas contenedoras:** coordinan carga de catálogo y detalle, reintentos y conservación del formulario ante errores de actualización. [AssignmentFormPage.tsx](../../frontend/src/features/assignments/pages/AssignmentFormPage.tsx).

## 4. Servicios HTTP y manejo de errores

### Cliente, autenticación y CSRF

**Confirmado:** `api` es una instancia Axios con `VITE_API_BASE_URL` y `withCredentials: true`. El frontend utiliza cookies/sesión; en este cliente no se configura un token Bearer. [api.ts](../../frontend/src/services/api.ts).

Cada feature expone funciones API tipadas. Las escrituras llaman primero a `ensureCsrfToken()`; el interceptor agrega el encabezado CSRF recibido a POST, PUT, PATCH y DELETE. La obtención del token se comparte entre solicitudes concurrentes. [csrf.ts](../../frontend/src/features/auth/api/csrf.ts), [assignments.api.ts](../../frontend/src/features/assignments/api/assignments.api.ts).

Un `401` de operaciones de negocio dispara `auth:unauthorized`; `SessionLostListener` limpia CSRF y caché y redirige al login. No existe en este flujo un reintento automático de escrituras ante `403`. [SessionLostListener.tsx](../../frontend/src/app/router/SessionLostListener.tsx), [csrf.ts](../../frontend/src/features/auth/api/csrf.ts).

### ProblemDetail y estados HTTP

| Estado | Comportamiento existente |
|---|---|
| `400` | `apiErrorMessage` usa `detail` útil o “Revisa los datos enviados”; AssignmentForm además asigna `errors` conocidos a los campos |
| `403` | Mensaje genérico de permisos o seguridad de sesión; algunas páginas utilizan un mensaje específico de consulta |
| `404` | Usa `detail` o mensaje de recurso inexistente; las páginas de detalle presentan “no encontrado” |
| `409` | Usa `detail` del backend o mensaje genérico de conflicto; algunos hooks invalidan consultas relacionadas |
| `401` | El helper devuelve `null`; el flujo global gestiona pérdida de sesión |
| Red / otros | Mensaje genérico y reintento explícito en consultas |

Fuentes: [apiError.ts](../../frontend/src/services/apiError.ts), [AssignmentForm.tsx](../../frontend/src/features/assignments/components/AssignmentForm.tsx), [AssignmentDetailPage.tsx](../../frontend/src/features/assignments/pages/AssignmentDetailPage.tsx), [useSettlementMutations.ts](../../frontend/src/features/settlements/hooks/useSettlementMutations.ts).

No hay un mapeador compartido de `ProblemDetail.errors` a formularios. `ApiProblem` existe tanto en tipos de Auth como de Pochis; no hay un contrato único central en `services`. El tipo permite valores string o arreglo, pero el mapeo de AssignmentForm conserva directamente solo strings y utiliza un mensaje alternativo para otros valores. No es necesario refactorizar estos módulos para implementar Daily Status. [auth.types.ts](../../frontend/src/features/auth/types/auth.types.ts), [pochi.types.ts](../../frontend/src/features/pochis/types/pochi.types.ts).

### Consultas, filtros y caché

- TanStack Query: consultas por lista/filtros y detalle/id; los detalles tienen `enabled` para evitar ids inválidos. Configuración global: `staleTime` de 30 segundos, un reintento de consultas y sin refetch por foco. [QueryProvider.tsx](../../frontend/src/app/providers/QueryProvider.tsx), [useAssignments.ts](../../frontend/src/features/assignments/hooks/useAssignments.ts), [useAssignment.ts](../../frontend/src/features/assignments/hooks/useAssignment.ts).
- Filtros validados con Zod antes de enviar como `params`; fechas de negocio permanecen como strings ISO, sin conversión a timestamps. [assignment.schema.ts](../../frontend/src/features/assignments/schemas/assignment.schema.ts).
- `SpringPage<T>` y `SpringSort` están exportados desde Assignments; Settlements ya importa `SpringPage` entre features. Reutilizable sin moverlo ni introducir una abstracción nueva. [assignment.types.ts](../../frontend/src/features/assignments/types/assignment.types.ts), [settlement.types.ts](../../frontend/src/features/settlements/types/settlement.types.ts).
- Las mutaciones actualizan o invalidan listas/detalle y comprueban que la consulta de sesión siga siendo la misma antes de actuar. Esto evita efectos tardíos después de limpiar la sesión. [useAssignmentMutations.ts](../../frontend/src/features/assignments/hooks/useAssignmentMutations.ts).

## 5. Seguridad por roles

**Confirmado:** `AuthenticatedUser.role` es `'ADMIN' | 'OWNER'`; `useCurrentUser` consulta `/api/auth/me`. [auth.types.ts](../../frontend/src/features/auth/types/auth.types.ts), [useCurrentUser.ts](../../frontend/src/features/auth/hooks/useCurrentUser.ts), [auth.api.ts](../../frontend/src/features/auth/api/auth.api.ts).

- ADMIN ve botones de crear, editar y eliminar mediante condiciones de rol en páginas.
- OWNER recibe la misma consulta visual, sin controles de escritura; se ofrece Ver detalles en lugar del menú administrativo.
- Las rutas de escritura tienen además `RequireRole`; si el usuario carece del rol, muestra “Acceso denegado”.
- Los componentes de acciones de Assignments no verifican internamente el rol: su página decide si renderizarlos. Debe conservarse esa protección al incorporarlos como patrón.
- Un `403` no fuerza por sí mismo el logout. El mensaje compartido no distingue falta de permiso de problema CSRF.

Fuentes: [AssignmentsPage.tsx](../../frontend/src/features/assignments/pages/AssignmentsPage.tsx), [AssignmentDetailPage.tsx](../../frontend/src/features/assignments/pages/AssignmentDetailPage.tsx), [RequireRole.tsx](../../frontend/src/app/router/RequireRole.tsx), [apiError.ts](../../frontend/src/services/apiError.ts).

Para Daily Status: listado y detalle para ambos roles; formularios y eliminación solo ADMIN. La UI no debe intentar reproducir el alcance de propiedad con una descarga global: utilizará las respuestas autorizadas del servidor.

## 6. Integración con módulos existentes

| Módulo | Reutilización / integración mínima |
|---|---|
| Pochis | `usePochis` para etiquetas y opciones; enlace existente `/app/pochis/:id` desde el detalle futuro |
| Assignments | Patrón CRUD, filtros, paginación y acciones; no reutilizar la regla de Pochis activos ni exigir asignación para DAY_OFF |
| Settlements | Referencia para filtros contextuales en URL y errores de conflicto; no crear liquidación como parte de Daily Status |
| Weekly Closing | Claves de caché para refrescar completitud; posible navegación futura desde días pendientes a Estados diarios |

**Navegación contextual existente:** SettlementDetail enlaza asignaciones asociadas. SettlementForm enlaza creación de asignación, liquidaciones filtradas por `workDate`/`pochiId` y liquidaciones concretas ya relacionadas. SettlementsPage interpreta filtros de URL. [SettlementDetailPage.tsx](../../frontend/src/features/settlements/pages/SettlementDetailPage.tsx), [SettlementForm.tsx](../../frontend/src/features/settlements/components/SettlementForm.tsx), [SettlementsPage.tsx](../../frontend/src/features/settlements/pages/SettlementsPage.tsx).

**No implementado en lo inspeccionado:** PendingDays no enlaza a resolver estados: muestra Pochi, fecha y motivo. PochiDetail y AssignmentDetail tampoco incluyen accesos a Daily Status. Agregar esos accesos sería trabajo nuevo y opcional, no reutilización existente. [PendingDays.tsx](../../frontend/src/features/weekly-closings/components/PendingDays.tsx), [PochiDetailPage.tsx](../../frontend/src/features/pochis/pages/PochiDetailPage.tsx), [AssignmentDetailPage.tsx](../../frontend/src/features/assignments/pages/AssignmentDetailPage.tsx).

**Caché:** las mutaciones de cierre invalidan `closingKeys.all`; las de asignaciones y liquidaciones no invalidan actualmente Daily Status ni todos los cierres. Para las nuevas mutaciones conviene invalidar su lista/detalle y las consultas de Weekly Closing cuya completitud depende del cambio. Las transiciones de cierre también pueden dejar obsoleta la disponibilidad de editar: el servidor debe seguir siendo la autoridad ante el intento. [useWeeklyClosings.ts](../../frontend/src/features/weekly-closings/hooks/useWeeklyClosings.ts), [useAssignmentMutations.ts](../../frontend/src/features/assignments/hooks/useAssignmentMutations.ts).

## 7. Convenciones visuales

- Paleta semántica con primario naranja, superficies claras, bordes y errores rojos. Hay tokens oscuros, pero el `Toaster` raíz se configura en modo claro; no se verificó un cambio de tema en ejecución. [index.css](../../frontend/src/index.css), [main.tsx](../../frontend/src/main.tsx).
- Títulos `text-2xl` / `md:text-3xl`, contenedores `rounded-xl border`, `shadow-lg` y separación `space-y-6`. Listados adaptables y formularios en rejillas `sm`/`xl`. [PochisPage.tsx](../../frontend/src/features/pochis/pages/PochisPage.tsx), [AssignmentsPage.tsx](../../frontend/src/features/assignments/pages/AssignmentsPage.tsx).
- Menú lateral desde `md`; navegación móvil con `Sheet`, cierre tras navegar y márgenes de safe area. [AppShell.tsx](../../frontend/src/layouts/AppShell.tsx).
- `Button` ofrece variantes default, outline, destructive, secondary, ghost y link. Para enlaces con aspecto de botón se usa `render={<Link ... />}` y `nativeButton={false}`. [button.tsx](../../frontend/src/components/ui/button.tsx).
- Badges con texto: Pochis distingue activo/inactivo; Assignments distingue turnos con ámbar/azul; ClosingStatus usa naranja para los tres cierres. No hay un mapa de colores existente para DAY_OFF, UNION_REST y NOT_WORKED. Reutilizar `Badge`, no `ClosingStatus`. [ClosingStatus.tsx](../../frontend/src/features/weekly-closings/components/ClosingStatus.tsx).
- Formularios con label asociado, asterisco y `aria-required`, `aria-invalid`, `aria-describedby`; errores `role="alert"`. Comentarios multilínea mediante `textarea` nativo estilizado, no un componente compartido. [AssignmentForm.tsx](../../frontend/src/features/assignments/components/AssignmentForm.tsx).
- Estados vacíos diferencian ausencia de registros, filtros sin resultados y página vacía. Consultas fallidas ofrecen Reintentar; el envío muestra Guardando y deshabilita el botón. [AssignmentsPage.tsx](../../frontend/src/features/assignments/pages/AssignmentsPage.tsx).

Estos hallazgos visuales se basan en JSX y CSS; no constituyen una validación visual o responsive en navegador.

## 8. Propuesta técnica mínima

**Propuesta, no implementada:**

Crear `features/daily-statuses` siguiendo la organización existente:

- **pages:** `DailyStatusesPage`, `DailyStatusDetailPage`, `DailyStatusFormPage` compartida entre alta y edición.
- **components:** `DailyStatusForm`, `DailyStatusActions` y `DailyStatusBadge`. Mantener inicialmente filtros, tarjetas/tabla y paginación dentro de la página, como Assignments, sin crear infraestructura CRUD genérica.
- **api:** un `dailyStatuses.api.ts` con listado, detalle, crear, actualizar y eliminar usando `api` y `ensureCsrfToken`; endpoint del contrato aprobado `/api/pochi-daily-statuses`.
- **hooks:** consultas de lista/detalle y mutaciones, con claves propias e invalidación dependiente.
- **types/schemas/utils:** DTOs y filtros específicos, esquemas Zod y mapa de etiquetas de estados; reutilizar `SpringPage<T>`.

| Ruta sugerida | Acceso |
|---|---|
| `/app/daily-statuses` | ADMIN / OWNER |
| `/app/daily-statuses/:id` | ADMIN / OWNER |
| `/app/daily-statuses/new` | ADMIN |
| `/app/daily-statuses/:id/edit` | ADMIN |

Formulario mínimo: Pochi en alta y solo lectura en edición, fecha, estado y comentario. Validación local de campos requeridos, estado permitido, longitud máxima y comentario no blanco para NOT_WORKED. Sin conductor, turno, cálculo de cinco días ni reglas financieras nuevas.

Filtros mínimos: Pochi, estado, fecha exacta o rango y paginación de 20 registros; nombres del contrato `statusDate`, `dateFrom`, `dateTo`. No copiar `startDate`/`endDate` de Assignments ni `workDateFrom`/`workDateTo` de Settlements. Rechazar fecha exacta combinada con rango y rangos invertidos.

Eliminar con confirmación identificando Pochi/fecha/estado. Manejar conflictos sin presentar éxito ni descartar el formulario. La aceptación o rechazo final de conflictos y cierres pertenece al backend.

## 9. Riesgos y preguntas pendientes

1. **Placeholder:** registrar rutas concretas y excluir Estados diarios del generador de placeholders para no dejar navegación residual.
2. **Selección de Pochis:** pendiente definir cómo mostrar inactivos e históricos; no heredar sin aprobación la restricción a activos de AssignmentForm.
3. **Fechas:** conservar fechas de negocio como strings ISO. Los helpers locales que formatean auditorías mediante `new Date` no deben aplicarse directamente a una fecha sin hora por riesgo de desplazamiento de día.
4. **Cierres:** no hay un mecanismo global de bloqueo de formularios por semana en las pantallas inspeccionadas. No asumir que una opción de editar visible garantiza que el servidor la aceptará; presentar el `409`.
5. **DAY_OFF y liquidaciones:** SettlementForm y su disponibilidad consultan asignaciones/liquidaciones, no estados diarios. No garantizan advertir anticipadamente DAY_OFF; el nuevo módulo no debe prometer esa integración ni inferir trabajo por existir asignación. [settlements.api.ts](../../frontend/src/features/settlements/api/settlements.api.ts).
6. **Errores y lenguaje:** `detail` puede mostrarse sin traducción; pendiente acordar mensajes de conflicto y cómo presentar simultáneamente errores generales y por campo. No traducir por coincidencias frágiles de texto.
7. **Filtros contextuales:** pendiente definir si se conservarán en URL, al volver desde detalle y en enlaces desde Weekly Closing. Settlements ofrece un precedente, no un helper completo: inicializa estado desde URL y no conserva la página en ella.
8. **Etiquetas y colores:** pendiente aprobar nombres visibles de los estados, colores y explicación de DAY_OFF como excepción para todo el Pochi.
9. **Auditoría:** no asumir que el nuevo DTO contiene nombres de usuarios porque Assignments y Settlements los muestran. Utilizar exclusivamente los campos del contrato aprobado; no añadir consultas de usuarios para OWNER.
10. **Validación posterior:** los patrones están confirmados por lectura, no por ejecución. Al implementar habrá que verificar roles, CSRF, filtros/paginación, comentario condicional, conflictos, cambios sin guardar y presentación móvil, sin ampliar el backend.

Las decisiones funcionales A + B + C permanecen aprobadas; los pendientes anteriores son de presentación e integración frontend, no una reapertura de esas reglas.
