# Análisis técnico: Weekly Closing Management

**Alcance:** análisis estático del código, documentación y pruebas existentes. No se ejecutaron pruebas ni escenarios y no se modificaron datos.

## A. Resumen ejecutivo

**CONFIRMADO:** El backend permite crear un cierre por **OWNER + semana ISO**, guardar una fotografía de los Pochis incluidos y completar las transiciones `OPEN → ADMIN_CLOSED → OWNER_CLOSED`. La completitud se calcula sobre los Pochis de esa fotografía, no sobre todos los propietarios.

**CONFIRMADO:** Una asignación existente por Pochi y fecha basta para resolver ese día. No se requieren liquidaciones ni cargos administrativos para cerrar, aunque su ausencia puede producir advertencias en el reporte financiero.

**CONFIRMADO:** Es técnicamente viable preparar semanas únicamente con asignaciones y desarrollar el Incremento 09 antes de la UI de estados diarios, sujeto a las condiciones de la sección N.

**Riesgos principales:**

1. El snapshot conserva los IDs de Pochis, pero la visibilidad y el cierre del OWNER dependen también de su **propiedad actual**.
2. Gastos, deudas y pagos quedan deliberadamente fuera del bloqueo; los reportes se calculan con datos actuales y pueden cambiar después del cierre definitivo.
3. Hay dos scripts SQL con restricciones distintas para reaperturas. Con uno de ellos, la reapertura implementada entraría en conflicto con la restricción de base de datos.
4. La independencia entre OWNER y el escenario completo solo con asignaciones se deducen del código; no se identificó una prueba específica que demuestre ambos escenarios de extremo a extremo.

Fuentes principales: [WeeklyClosingServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/WeeklyClosingServiceImpl.java#L60), [WeeklyClosingRepository.java](../../backend/src/main/java/com/administrapochi/repositories/WeeklyClosingRepository.java#L17).

## B. Inventario de endpoints reales

Base: `/api/weekly-closings`. Fuente: [WeeklyClosingController.java](../../backend/src/main/java/com/administrapochi/controllers/WeeklyClosingController.java#L25).

| Método y ruta | Propósito y entrada | Respuesta exitosa | Permiso |
|---|---|---|---|
| `POST /api/weekly-closings` | Crear. Body: `WeeklyClosingCreateRequest`. | `201`, `WeeklyClosingResponse` | ADMIN |
| `GET /api/weekly-closings` | Listar. Filtros opcionales: `ownerId`, `weekYear`, `weekNumber`, `status`. | `200`, lista de `WeeklyClosingResponse`; puede estar vacía | ADMIN u OWNER, con alcance distinto |
| `GET /api/weekly-closings/{id}` | Consultar un cierre por ID entero. | `200`, `WeeklyClosingResponse` | ADMIN u OWNER visible |
| `POST /api/weekly-closings/{id}/admin-close` | Cierre administrativo. Sin body requerido. | `200`, `WeeklyClosingResponse` | ADMIN |
| `POST /api/weekly-closings/{id}/reopen` | Reabrir. Body: `WeeklyClosingReopenRequest`. | `200`, `WeeklyClosingResponse` | ADMIN |
| `POST /api/weekly-closings/{id}/owner-close` | Aceptación definitiva. Sin body requerido. | `200`, `WeeklyClosingResponse` | OWNER autorizado |
| `PATCH /api/weekly-closings/{id}/comment` | Actualizar comentario. Body: `WeeklyClosingCommentUpdateRequest`. | `200`, `WeeklyClosingResponse` | ADMIN |

**CONFIRMADO:**

- La consulta por propietario y la consulta histórica de cierres se realizan con filtros en el listado; no son endpoints separados.
- Comentario e historial de reaperturas se consultan mediante el detalle. **NO ENCONTRADO:** endpoints separados para leerlos.
- **NO ENCONTRADO:** endpoint de eliminación, actualización genérica o consulta independiente de preparación anterior a la existencia de un cierre.
- El detalle de un cierre `OPEN` sí permite consultar su preparación antes de intentar cerrarlo.
- El listado no usa `Pageable`: devuelve una lista sin paginación, ordenada por `weekStart DESC, id DESC`.

### Errores relevantes

El manejador devuelve `ProblemDetail`:

| HTTP | Casos identificados |
|---|---|
| `400` | Body inválido; semana ISO inválida; motivo vacío; parámetros de tipo inválido. La validación de body agrega `errors` por campo. |
| `401` | Autenticación requerida. |
| `403` | Rol no permitido, CSRF inválido o filtro explícito de otro OWNER. |
| `404` | Cierre inexistente o no visible; usuario indicado inexistente. |
| `409` | Duplicado, propietario sin Pochis, transición inválida, semana no terminada, secuencia incumplida, movimientos bloqueados o días pendientes. |

Para días pendientes, el `409` incluye `message` y **todos** los `unresolvedDays`, además de los campos estándar de `ProblemDetail`. Los errores de seguridad del filtro devuelven un cuerpo más reducido con `status` y `title`. Véanse [ApiExceptionHandler.java](../../backend/src/main/java/com/administrapochi/exceptions/ApiExceptionHandler.java#L59) y [SecurityConfiguration.java](../../backend/src/main/java/com/administrapochi/configurations/SecurityConfiguration.java#L105).

### Reportes relacionados

Estos endpoints **ya existen**, pero pertenecen al módulo de reportes, no al controlador de cierres:

- `GET /api/reports/weekly/{weekYear}/{weekNumber}?ownerId=...`
- `GET /api/reports/weekly?startDate=...&endDate=...&ownerId=...`
- `GET /api/reports/weekly/history`, con filtros y paginación.
- `GET /api/reports/weekly/pending-owner-close`, con paginación.

Fuente: [ReportsController.java](../../backend/src/main/java/com/administrapochi/controllers/ReportsController.java#L19).

## C. DTOs y estructuras de respuesta

### Entradas

| DTO | Campos y validación |
|---|---|
| `WeeklyClosingCreateRequest` | `ownerId`: entero positivo obligatorio; `weekYear`: entero obligatorio de 1 a 9999; `weekNumber`: entero obligatorio de 1 a 53. El servicio verifica que esa semana exista en el año ISO. |
| `WeeklyClosingReopenRequest` | `reason`: obligatorio y no blanco; el servicio elimina espacios en los extremos. |
| `WeeklyClosingCommentUpdateRequest` | `closingComment`: cadena opcional; puede establecerse en `null`. No se identificó un límite ni validación de contenido en el DTO. |

Fuentes: [WeeklyClosingCreateRequest.java](../../backend/src/main/java/com/administrapochi/models/dtos/weeklyclosings/WeeklyClosingCreateRequest.java#L11), [WeeklyClosingReopenRequest.java](../../backend/src/main/java/com/administrapochi/models/dtos/weeklyclosings/WeeklyClosingReopenRequest.java#L9), [WeeklyClosingCommentUpdateRequest.java](../../backend/src/main/java/com/administrapochi/models/dtos/weeklyclosings/WeeklyClosingCommentUpdateRequest.java#L8).

### Salida principal

`WeeklyClosingResponse` contiene:

- `id`, `ownerId`, `ownerName`.
- `weekYear`, `weekNumber`, `weekStart`, `weekEnd`, `status`.
- `closingComment`.
- `adminClosedById`, `adminClosedAt`, `ownerClosedById`, `ownerClosedAt`, `createdAt`.
- `pochiIds`.
- `reopens`: `id`, `weeklyClosingId`, `reopenedById`, `reopenedByName`, `reopenedAt`, `reason`.
- `unresolvedDays`: objetos `{ pochiId, date }`.
- `resolvedDayCount`, `totalDayCount`, `complete`.

La información de reaperturas se carga explícitamente en detalle y algunas respuestas de mutación; **no debe suponerse que el listado la incluye**. El mapper la deja sin mapear y el listado no la carga. [WeeklyClosingResponse.java](../../backend/src/main/java/com/administrapochi/models/dtos/weeklyclosings/WeeklyClosingResponse.java#L13), [WeeklyClosingMapper.java](../../backend/src/main/java/com/administrapochi/models/mappers/WeeklyClosingMapper.java#L14).

`complete` significa que los días visibles están resueltos; **no significa que se cumplan todas las condiciones para cerrar**: pueden existir una semana anterior pendiente, una semana aún no terminada u otra restricción.

## D. Reglas de negocio confirmadas

### Unidad, semana y snapshot

1. **CONFIRMADO:** El `ownerId` de creación identifica al usuario dueño del cierre. Se comprueba que exista; no se identificó una comprobación explícita de su rol `OWNER` ni de su estado activo en `create`.
2. **CONFIRMADO:** `IsoWeeks.start` calcula el lunes usando el 4 de enero y `WeekFields.ISO`; rechaza una semana 53 inexistente. El domingo es lunes + 6 días. [IsoWeeks.java](../../backend/src/main/java/com/administrapochi/services/IsoWeeks.java#L18).
3. **CONFIRMADO:** Se seleccionan los Pochis cuyo propietario **actual** coincide con el `ownerId`, ordenados por ID. No se filtra por Pochi activo. Si no existen, la creación falla.
4. **CONFIRMADO:** La creación del cierre y los registros `WeeklyClosingPochi` es transaccional. La fotografía guarda referencias a Pochis, no una copia histórica de todos sus atributos. [WeeklyClosingPochi.java](../../backend/src/main/java/com/administrapochi/models/entities/WeeklyClosingPochi.java#L21).
5. **CONFIRMADO:** La unicidad es por propietario, año y número de semana; por tanto, distintos OWNER pueden tener cierres en la misma semana. El script de base también declara esa restricción. [administrapochi_clean_baseline.sql](../../SQL/administrapochi_clean_baseline.sql#L402).
6. **CONFIRMADO por lectura del código:** Para cerrar a A, la completitud usa exclusivamente los IDs del snapshot de A. Los días pendientes de Pochis exclusivos de B no participan. La secuencia también se consulta por el ID de A.
7. **Limitación:** no se identificó una prueba explícita que ejecute el escenario A completo / B incompleto. Además, una transferencia puede hacer que un mismo Pochi figure en snapshots de distintos cierres para la misma semana: los movimientos y sus bloqueos se identifican por Pochi y fecha, no por el owner del cierre.

### Cambio posterior de propietario

**CONFIRMADO:** Cambiar el owner de un Pochi no reemplaza el registro del snapshot. Sin embargo:

- Las lecturas de OWNER filtran el snapshot por el propietario **actual** del Pochi.
- El OWNER anterior puede perder visibilidad parcial o total del cierre histórico.
- El nuevo OWNER puede ver la parte correspondiente al Pochi transferido, incluso en un cierre cuyo `ownerId` histórico es otro; se ocultan ciertos metadatos.
- Para `owner-close`, el actor debe ser el owner histórico del cierre y seguir poseyendo **todos** los Pochis incluidos. Si posee solo algunos, se devuelve `409`; si no posee ninguno, `404`.

Fuentes: [WeeklyClosingRepository.java](../../backend/src/main/java/com/administrapochi/repositories/WeeklyClosingRepository.java#L23), [WeeklyClosingServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/WeeklyClosingServiceImpl.java#L148), [PochiServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/PochiServiceImpl.java#L76).

## E. Validación de días resueltos

**CONFIRMADO:** `toResponse` consulta las asignaciones y los estados diarios para los Pochis del snapshot y el período; combina los pares `(pochiId, fecha)` y compara cada Pochi contra los siete días. Se devuelven **todos** los faltantes, no solamente el primero. [WeeklyClosingServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/WeeklyClosingServiceImpl.java#L324).

- Una asignación existente en la fecha resuelve el día, sea `MORNING` o `AFTERNOON`; no se exige ambos turnos.
- Los estados definidos son `DAY_OFF`, `UNION_REST` y `NOT_WORKED`. La consulta de completitud cuenta cualquier registro de estado existente, sin volver a validar su tipo; las reglas de creación corresponden al módulo de estados.
- `NOT_WORKED` requiere comentario.
- `UNION_REST` y `NOT_WORKED` no pueden coexistir con asignaciones del mismo Pochi y fecha. **`DAY_OFF` sí puede coexistir con asignaciones**; no hay exclusión absoluta.
- El módulo de estados también rechaza un estado si ya existe settlement o cargo administrativo para ese Pochi y fecha.

Fuentes: [PochiAssignmentRepository.java](../../backend/src/main/java/com/administrapochi/repositories/PochiAssignmentRepository.java#L43), [PochiDailyStatusRepository.java](../../backend/src/main/java/com/administrapochi/repositories/PochiDailyStatusRepository.java#L24), [PochiDailyStatusPolicy.java](../../backend/src/main/java/com/administrapochi/services/PochiDailyStatusPolicy.java#L30), [PochiDailyStatusServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/PochiDailyStatusServiceImpl.java#L158).

**Momento de validación:** crear un cierre incompleto está permitido. La completitud se informa en creación y lecturas, pero se exige para `admin-close`, también después de una reapertura.

**Condiciones de las asignaciones:** para crearlas se requiere Pochi activo, conductor activo y no eliminado, fecha, turno y disponibilidad del Pochi y conductor para ese turno. También se comprueban estados diarios, cargos administrativos ya existentes y bloqueo semanal. `FULL_DAY` crea dos turnos. La política independiente de período de asignación actualmente está abierta. [PochiAssignmentServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/PochiAssignmentServiceImpl.java#L69), [OpenAssignmentPeriodLockPolicy.java](../../backend/src/main/java/com/administrapochi/services/OpenAssignmentPeriodLockPolicy.java#L9).

## F. Estados y transiciones

| Estado | Operaciones confirmadas | Restricciones y efectos |
|---|---|---|
| `OPEN` | ADMIN puede editar comentario y solicitar cierre administrativo. | Puede existir antes de terminar la semana. No aplica el bloqueo semanal de movimientos. |
| `ADMIN_CLOSED` | ADMIN puede editar comentario o reabrir; OWNER autorizado puede aceptar. | Bloquea movimientos v1. Conserva actor y hora del último cierre administrativo. |
| `OWNER_CLOSED` | Consulta según permisos. | No admite reapertura, cambio de comentario ni otra transición por los endpoints identificados. Mantiene bloqueo v1. |

### Transiciones

- **`OPEN → ADMIN_CLOSED`:** semana terminada según `LocalDate.now()` del servidor; snapshot no vacío; todos sus días resueltos; ninguna semana **ya creada** anterior del mismo OWNER en `OPEN`. Registra actor y `Instant`.
- **`ADMIN_CLOSED → OPEN`:** ADMIN proporciona motivo no blanco; se guarda una reapertura y se cambia el estado en la misma transacción. Se conservan los campos del último cierre administrativo; al cerrar de nuevo se sobrescriben.
- **`ADMIN_CLOSED → OWNER_CLOSED`:** usuario autenticado con rol OWNER, mismo ID que el owner histórico, todos los Pochis aún suyos y ninguna semana anterior creada del mismo OWNER en `OPEN` o `ADMIN_CLOSED`. Registra actor y `Instant`.

No se identificaron otras transiciones. Se puede cerrar de nuevo después de reabrir. **No se exige crear todas las semanas históricas**: la secuencia considera las que ya existen. Tampoco se identificó una regla que prohíba crear posteriormente una semana anterior; por ello, el orden depende de los cierres existentes al momento de cada transición.

Fuente: [WeeklyClosingServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/WeeklyClosingServiceImpl.java#L98).

## G. Bloqueos operativos y financieros

La política busca un cierre `ADMIN_CLOSED` u `OWNER_CLOSED` que incluya el **Pochi** en su snapshot y cubra la **fecha de negocio**. No requiere que el owner actual coincida. `OPEN` no bloquea; reabrir libera este bloqueo salvo que otro cierre aplicable siga protegiendo el mismo Pochi y fecha. El error común es `409 WeeklyClosingConflictException`. [WeeklyClosingMovementLockPolicy.java](../../backend/src/main/java/com/administrapochi/services/WeeklyClosingMovementLockPolicy.java#L14).

| Dominio | Operaciones inspeccionadas | Fecha / alcance |
|---|---|---|
| Pochi Assignments | Crear, modificar y eliminar: bloqueados. En modificación se comprueban origen y destino. | Pochi y `assignmentDate`. |
| Pochi Daily Status | Crear, modificar y eliminar: bloqueados. En modificación se comprueban ambas fechas. | Pochi y `statusDate`. |
| Settlements | Crear, modificar y eliminar: bloqueados. | Pochi y fecha de trabajo, derivados de las asignaciones al crear. |
| Administration Charges | Crear: bloqueado. **NO ENCONTRADO:** edición o eliminación en el servicio inspeccionado. | Pochi y `chargeDate`. |
| Expenses | Crear, editar y cancelar: **sin bloqueo semanal identificado**. | No se aplica esta política. |
| Driver Debts | Crear y cancelar: **sin bloqueo semanal identificado**; cancelar tiene reglas propias. | No se aplica esta política. |
| Debt Payments | Registrar pago: **sin bloqueo semanal identificado**. No se identificó edición o eliminación de pagos en el servicio inspeccionado. | No se aplica esta política. |

Fuentes: [PochiAssignmentServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/PochiAssignmentServiceImpl.java#L69), [PochiDailyStatusServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/PochiDailyStatusServiceImpl.java#L51), [SettlementServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/SettlementServiceImpl.java#L58), [AdministrationChargeServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/AdministrationChargeServiceImpl.java#L56), [ExpenseServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/ExpenseServiceImpl.java#L48), [DriverDebtServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/DriverDebtServiceImpl.java#L52).

**CONFIRMADO:** `OWNER_CLOSED` usa el mismo bloqueo de movimientos v1 que `ADMIN_CLOSED`; su diferencia es que ya no se permite reabrir.

## H. Seguridad y aislamiento por OWNER

**CONFIRMADO:** Los permisos se aplican principalmente mediante las reglas de rutas de Spring Security, no mediante anotaciones visibles en el controlador:

- ADMIN: creación, cierre administrativo, reapertura y comentario.
- OWNER: cierre definitivo; el servicio comprueba además rol y propiedad.
- ADMIN y OWNER: lecturas, con alcance aplicado en servicio y repositorio.
- Mutaciones requieren sesión y protección CSRF.

[SecurityConfiguration.java](../../backend/src/main/java/com/administrapochi/configurations/SecurityConfiguration.java#L148).

La identidad procede del principal autenticado en `SecurityContextHolder`; el proveedor vuelve a consultar el usuario y exige que esté activo. No se toman actor ni fecha del body. [AuthenticatedUserProvider.java](../../backend/src/main/java/com/administrapochi/configurations/AuthenticatedUserProvider.java#L18).

**Matiz importante:** el aislamiento de lectura no es exclusivamente `closing.ownerId == usuario`. Se basa en Pochis del snapshot cuyo propietario **actual** es el usuario. Para metadatos como comentario y reaperturas, se exige además propiedad histórica y exclusividad actual; si no se cumple, se ocultan. [OwnerScope.java](../../backend/src/main/java/com/administrapochi/services/OwnerScope.java#L14).

Un OWNER que filtre explícitamente `ownerId` ajeno en el listado recibe `403`; un detalle no visible recibe `404`. Las modificaciones administrativas están protegidas por rol; `owner-close` añade las comprobaciones de propiedad descritas.

## I. Auditoría y comentarios

| Dato | Situación |
|---|---|
| Fecha de creación | **CONFIRMADO:** `createdAt`, expuesto. |
| Usuario creador | **NO ENCONTRADO:** no hay campo equivalente en entidad ni respuesta. |
| Cierre administrativo | **CONFIRMADO:** ID de actor y fecha expuestos; representan el último cierre administrativo. |
| Reapertura | **CONFIRMADO:** ID y nombre del actor, fecha y motivo por evento; múltiples eventos ordenados. |
| Cierre definitivo | **CONFIRMADO:** ID de actor y fecha expuestos. |
| Comentario | **CONFIRMADO:** un único campo compartido, opcional, editable por ADMIN hasta `OWNER_CLOSED`; sin historial de ediciones identificado. |
| Historial completo de transiciones | **NO ENCONTRADO:** hay historial de reaperturas, no una bitácora completa de todos los cierres o ediciones de comentario. |

El comentario y la historia de reaperturas se ocultan al OWNER cuando el cierre no tiene metadatos exclusivos para él. Fuentes: [WeeklyClosing.java](../../backend/src/main/java/com/administrapochi/models/entities/WeeklyClosing.java#L29), [WeeklyClosingReopen.java](../../backend/src/main/java/com/administrapochi/models/entities/WeeklyClosingReopen.java#L22), [WeeklyClosingServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/WeeklyClosingServiceImpl.java#L274).

## J. Dependencias y capacidades para frontend

| Necesidad | Capacidad actual |
|---|---|
| Seleccionar OWNER | ADMIN puede consultar `GET /api/users`; la respuesta incluye ID, nombre, rol y estado activo. La lista no está paginada. OWNER no tiene acceso a ese endpoint. |
| Seleccionar semana ISO | Creación acepta año y número; backend calcula fechas. |
| Ver estado y Pochis | Detalle y listado devuelven estado y `pochiIds`; se necesitan consultas de Pochis para etiquetas. |
| Ver días pendientes | Detalle y listado devuelven todos los pares pendientes y contadores. |
| Comprobar preparación | Solo después de crear el cierre; `complete` no equivale a autorización total para cerrar. |
| Historial | Listado de cierres filtrable; además, reportes históricos paginados. |
| Comentario y reaperturas | Disponibles en detalle con restricciones de visibilidad. |
| Transiciones | Endpoints existentes según rol y estado. |
| Reporte financiero | Disponible por semana o rango; OWNER solo accede a reportes de cierres administrativos o definitivos visibles, no a preview `OPEN`. |

Fuentes: [UserController.java](../../backend/src/main/java/com/administrapochi/controllers/UserController.java#L25), [ReportsService.java](../../backend/src/main/java/com/administrapochi/services/ReportsService.java#L49), [ReportAccess.java](../../backend/src/main/java/com/administrapochi/services/ReportAccess.java#L20).

**Fechas y rendimiento:**

- Fechas de negocio: `LocalDate`, formato ISO de fecha; auditoría: `Instant`. El cierre usa la fecha local del servidor; no se identificó una zona de negocio explícita en las configuraciones inspeccionadas.
- El listado de cierres recalcula resolución y consulta snapshots por cierre; al no paginar, puede crecer en número de consultas y tamaño de respuesta.
- El historial de reportes sí pagina —tamaño predeterminado 20— y admite ordenamiento restringido. Un reporte semanal sin `ownerId` puede fallar con `400` si hay varios cierres candidatos.
- El frontend actual tiene formulario de asignaciones y una entrada de navegación de cierres; la ruta de cierres todavía conduce a un placeholder. [AssignmentForm.tsx](../../frontend/src/features/assignments/components/AssignmentForm.tsx#L144), [router.tsx](../../frontend/src/app/router/router.tsx#L82).

## K. Pruebas existentes y cobertura identificada

**CONFIRMADO por lectura de pruebas, no por ejecución:**

- Creación, duplicados, ausencia de Pochis y semana 53: [WeeklyClosingServiceImplTest.java](../../backend/src/test/java/com/administrapochi/services/WeeklyClosingServiceImplTest.java#L105).
- Combinación de asignaciones y estados, pendientes y rechazo de cierre incompleto: [WeeklyClosingServiceImplTest.java](../../backend/src/test/java/com/administrapochi/services/WeeklyClosingServiceImplTest.java#L221).
- Éxitos y rechazos de transiciones, secuencia, comentarios, reaperturas y auditoría: [WeeklyClosingServiceImplTest.java](../../backend/src/test/java/com/administrapochi/services/WeeklyClosingServiceImplTest.java#L306).
- Seguridad, visibilidad, transferencia y cierre definitivo mediante integración: [OwnerScopeIntegrationTest.java](../../backend/src/test/java/com/administrapochi/controllers/OwnerScopeIntegrationTest.java#L151), [BusinessRoleSecurityTest.java](../../backend/src/test/java/com/administrapochi/controllers/BusinessRoleSecurityTest.java#L83).
- Bloqueos de servicios v1 mediante mocks de la política: por ejemplo, [PochiAssignmentServiceImplTest.java](../../backend/src/test/java/com/administrapochi/services/PochiAssignmentServiceImplTest.java#L205) y [SettlementServiceImplTest.java](../../backend/src/test/java/com/administrapochi/services/SettlementServiceImplTest.java#L147).

**NO ENCONTRADO en las pruebas inspeccionadas:**

- Una prueba explícita de A completo y B incompleto para la misma semana que cierre a A.
- Una prueba que aísle una semana completa **solo con asignaciones y sin estados diarios**.
- Concurrencia real entre transacciones de cierre y movimientos.
- Una prueba integral de la reapertura contra ambas variantes de esquema SQL.
- Una matriz completa de reportes históricos después de transferencias.

Que una prueba no haya sido identificada no demuestra que la regla esté ausente del código.

## L. Diferencias entre documentación y código

1. **CONFIRMADO:** La documentación describe snapshot histórico; el código conserva los IDs, pero la visibilidad y aceptación dependen de la propiedad actual. Esto limita la estabilidad del acceso histórico. [weekly_closing.md](../backend-modules/weekly_closing.md#L31).
2. **CONFIRMADO:** La documentación menciona indicadores de si se puede cerrar; la respuesta real expone `complete`, pero no indicadores que integren cronología, rol, estado y propiedad. [weekly_closing.md](../backend-modules/weekly_closing.md#L523).
3. **CONFIRMADO:** La documentación exige conservar los campos del último cierre administrativo al reabrir y el servicio lo hace. Sin embargo, [administrapochi_clean_baseline.sql](../../SQL/administrapochi_clean_baseline.sql#L408) exige que esos campos sean `NULL` en `OPEN`; [ScriptV1.sql](../../SQL/ScriptV1.sql#L901) sí permite conservarlos. **No se verificó cuál restricción existe en la base desplegada.**
4. **CONFIRMADO:** Gastos, deudas y pagos fuera del bloqueo no son una omisión respecto al documento: este los excluye expresamente en v1. [weekly_closing.md](../backend-modules/weekly_closing.md#L284).
5. **CONFIRMADO:** El documento contempla una estrategia temporal previa a autenticación; el código actual utiliza identidad autenticada real.

## M. Riesgos técnicos y financieros

- **Alto — esquema:** si está aplicada la restricción del baseline limpio, `ADMIN_CLOSED → OPEN` conservaría campos administrativos incompatibles con `OPEN`; la transacción de reapertura fallaría. Es una incompatibilidad estática confirmada entre artefactos, no una falla verificada en la base desplegada.
- **Alto — aceptación sin datos financieros completos:** las asignaciones bastan para cerrar. Un reporte puede advertir `ASSIGNMENT_WITHOUT_SETTLEMENT`; una vez cerrado definitivamente, los settlements protegidos no pueden agregarse para esa fecha. [WeeklyReportAssembler.java](../../backend/src/main/java/com/administrapochi/services/WeeklyReportAssembler.java#L112).
- **Alto — cifras históricas variables:** gastos, deudas y pagos permanecen modificables y el reporte se arma consultando fuentes actuales. Por ello, un total mostrado después de la aceptación puede diferir del visto al aceptarla; no se identificó snapshot de totales financieros.
- **Transferencias:** pueden impedir la aceptación del owner histórico, alterar su visibilidad y hacer que un bloqueo de un snapshot afecte movimientos del mismo Pochi bajo otro propietario.
- **Concurrencia:** el cierre bloquea pesimistamente su fila, pero no se identificó una prueba que demuestre atomicidad frente a modificaciones concurrentes de movimientos. No debe asumirse que esa carrera está resuelta solo por el bloqueo de la fila del cierre.
- **Zona horaria:** el límite para cerrar depende del día local del servidor; debe conocerse su zona operativa.
- **Volumen:** listado de cierres sin paginación y cálculo de completitud por cada elemento.

## N. Viabilidad del Incremento 09

### Escenario planteado

**Sí, está soportado por el código, con condiciones.** Si los dos Pochis están incluidos en el snapshot y cada uno tiene al menos una asignación válida para cada uno de los siete días, el cálculo los considera completos sin estados diarios.

### Flujo y requisitos

1. Deben existir usuario ADMIN autenticado, usuario OWNER activo con acceso, dos Pochis asociados a ese OWNER y conductores válidos disponibles. El snapshot incluye **todos** los Pochis actuales del owner, no solo los dos elegidos en el ejemplo.
2. ADMIN registra las asignaciones mediante `POST /api/pochi-assignments`: al menos **14 pares Pochi/fecha** resueltos para dos Pochis. Deben respetarse disponibilidad por turno y las demás restricciones indicadas en E.
3. ADMIN crea el cierre con `POST /api/weekly-closings` y comprueba `complete` y `unresolvedDays` con el detalle.
4. Tras terminar la semana y resolver cierres anteriores que correspondan, ADMIN ejecuta `POST /api/weekly-closings/{id}/admin-close`.
5. OWNER consulta el cierre y, si se requiere revisión financiera, el reporte semanal existente; después ejecuta `POST /api/weekly-closings/{id}/owner-close`.
6. Ambos Pochis deben seguir perteneciendo al OWNER en el momento de la aceptación.

**No son obligatorios para esta validación técnica:** UI de estados diarios, settlements, cargos, deudas o gastos. **Sí debe reconocerse** que cerrar sin settlements puede dejar un reporte financieramente incompleto y bloquear la incorporación posterior de esos settlements.

**Sin acceso manual a base de datos:** el backend expone los endpoints necesarios y ya existe UI para crear asignaciones; el flujo de cierres aún requiere desarrollar su frontend o utilizar los endpoints. La viabilidad real depende de contar con usuarios y datos previos válidos.

### Validaciones posteriores posibles

- **Ahora, cuando se autorice ejecutar pruebas:** semana completa solo con asignaciones; pendientes; dos OWNER independientes; secuencia; roles; reapertura y cierre definitivo; verificación del esquema real y advertencias financieras.
- **Después de la UI de estados diarios:** interacción y corrección de días `DAY_OFF`, `UNION_REST` y `NOT_WORKED` desde esa interfaz. Las reglas backend de estados ya existen y no deben eliminarse.

## O. Preguntas o decisiones pendientes

1. ¿Qué variante de la restricción `chk_weekly_closings_admin_close` está aplicada en el entorno objetivo?
2. ¿Se acepta cerrar definitivamente semanas con asignaciones sin settlements, sabiendo que después no podrán agregarse a ese período?
3. ¿Cuál es la política operativa esperada ante transferencias de Pochis antes de la aceptación?
4. ¿Qué zona horaria debe gobernar el inicio del lunes para cierre administrativo?
5. ¿Se acepta que gastos, deudas y pagos puedan alterar reportes posteriores al cierre definitivo? Esta exclusión está documentada para v1.

## Respuesta final

**Sí:** el backend permite desarrollar y validar Weekly Closing Management como Incremento 09 usando inicialmente semanas completas mediante asignaciones y dejando la UI de estados diarios para después, **si se cumplen las condiciones anteriores**.

La conclusión está basada en análisis estático, no en una ejecución del escenario. Antes de validar reaperturas o considerar definitivo un resultado financiero, deben resolverse especialmente la variante de esquema desplegada y la aceptación explícita de los riesgos financieros.
