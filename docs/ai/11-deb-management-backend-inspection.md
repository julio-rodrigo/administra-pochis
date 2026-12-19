# Incremento 11: inspección del backend de Debts Management

## 1. Resumen ejecutivo

**Alcance:** lectura estática del backend, esquema SQL versionado y pruebas relacionadas. No se ejecutaron pruebas ni se consultó una base de datos en funcionamiento. El esquema SQL citado es el archivo versionado, no una verificación del esquema desplegado.

- **CONFIRMADO EN CÓDIGO:** existen deudas manuales de conductor, opcionalmente vinculadas a una liquidación, y pagos parciales o totales. No se calcula automáticamente el importe a partir de la diferencia de liquidación. Evidencia: `DriverDebtServiceImpl.create` y `SettlementServiceImpl.create` en [DriverDebtServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/DriverDebtServiceImpl.java#L54) y [SettlementServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/SettlementServiceImpl.java#L58).
- **CONFIRMADO EN CÓDIGO:** ADMIN puede consultar y realizar las tres escrituras disponibles; OWNER solo consulta deudas vinculadas mediante liquidación a un Pochi de su propiedad actual. Las deudas sin liquidación solo son visibles para ADMIN. Evidencia: `SecurityConfiguration.securityFilterChain`, `DriverDebtServiceImpl.findAll` y `findVisibleDebt` en [SecurityConfiguration.java](../../backend/src/main/java/com/administrapochi/configurations/SecurityConfiguration.java#L133) y [DriverDebtServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/DriverDebtServiceImpl.java#L94).
- **CONFIRMADO EN CÓDIGO:** solo se cancela una deuda pendiente sin historial de pagos; no existe operación de edición o eliminación en el controller. El saldo mostrado también se calcula para deudas canceladas. Evidencia: `DriverDebtServiceImpl.cancel`, `DriverDebtMapper.toResponse` y [DriverDebtController.java](../../backend/src/main/java/com/administrapochi/controllers/DriverDebtController.java#L31).
- **CONFIRMADO EN CÓDIGO:** pagos y cancelaciones bloquean la fila de deuda; si hay liquidación, los movimientos también se coordinan con el cierre del Pochi según la fecha afectada. Sin liquidación no se aplica esa comprobación. Evidencia: `DriverDebtRepository.findByIdForUpdate`, `DriverDebtServiceImpl.validateDebtMovementUnlocked` y `WeeklyClosingMovementLockPolicy.validateUnlocked` en [DriverDebtRepository.java](../../backend/src/main/java/com/administrapochi/repositories/DriverDebtRepository.java#L20), [DriverDebtServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/DriverDebtServiceImpl.java#L218) y [WeeklyClosingMovementLockPolicy.java](../../backend/src/main/java/com/administrapochi/services/WeeklyClosingMovementLockPolicy.java#L22).
- **NO ENCONTRADO:** clave de idempotencia o unicidad de negocio para evitar solicitudes duplicadas de creación de deuda o pago; tampoco una validación de que el conductor de la deuda coincida con el de la liquidación. Esto no significa que se hayan probado duplicados en ejecución.

## 2. Archivos relevantes inspeccionados

| Grupo | Evidencia y responsabilidad |
|---|---|
| API | [DriverDebtController.java](../../backend/src/main/java/com/administrapochi/controllers/DriverDebtController.java): seis rutas; [DriverDebtService.java](../../backend/src/main/java/com/administrapochi/services/DriverDebtService.java): interfaz. |
| Lógica | [DriverDebtServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/DriverDebtServiceImpl.java): creación, consultas, pagos y cancelación; [OwnerScope.java](../../backend/src/main/java/com/administrapochi/services/OwnerScope.java): alcance por propietario. |
| Modelo y mapeo | [DriverDebt.java](../../backend/src/main/java/com/administrapochi/models/entities/DriverDebt.java), [DriverDebtPayment.java](../../backend/src/main/java/com/administrapochi/models/entities/DriverDebtPayment.java), [DriverDebtStatus.java](../../backend/src/main/java/com/administrapochi/models/enums/DriverDebtStatus.java), [DriverDebtMapper.java](../../backend/src/main/java/com/administrapochi/models/mappers/DriverDebtMapper.java), [DriverDebtPaymentMapper.java](../../backend/src/main/java/com/administrapochi/models/mappers/DriverDebtPaymentMapper.java). |
| DTO | [DriverDebtCreateRequest.java](../../backend/src/main/java/com/administrapochi/models/dtos/driverdebts/DriverDebtCreateRequest.java), [DriverDebtPaymentCreateRequest.java](../../backend/src/main/java/com/administrapochi/models/dtos/driverdebts/DriverDebtPaymentCreateRequest.java), [DriverDebtCancelRequest.java](../../backend/src/main/java/com/administrapochi/models/dtos/driverdebts/DriverDebtCancelRequest.java), [DriverDebtResponse.java](../../backend/src/main/java/com/administrapochi/models/dtos/driverdebts/DriverDebtResponse.java), [DriverDebtPaymentResponse.java](../../backend/src/main/java/com/administrapochi/models/dtos/driverdebts/DriverDebtPaymentResponse.java). |
| Persistencia | [DriverDebtRepository.java](../../backend/src/main/java/com/administrapochi/repositories/DriverDebtRepository.java), [DriverDebtPaymentRepository.java](../../backend/src/main/java/com/administrapochi/repositories/DriverDebtPaymentRepository.java), [administrapochi_schema_v1.sql](../../SQL/administrapochi_schema_v1.sql#L176). |
| Seguridad y errores | [SecurityConfiguration.java](../../backend/src/main/java/com/administrapochi/configurations/SecurityConfiguration.java), [ActiveUserFilter.java](../../backend/src/main/java/com/administrapochi/configurations/ActiveUserFilter.java), [ApiExceptionHandler.java](../../backend/src/main/java/com/administrapochi/exceptions/ApiExceptionHandler.java). |
| Relaciones financieras | [SettlementServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/SettlementServiceImpl.java), [WeeklyClosingMovementLockPolicy.java](../../backend/src/main/java/com/administrapochi/services/WeeklyClosingMovementLockPolicy.java), [WeeklyClosingRepository.java](../../backend/src/main/java/com/administrapochi/repositories/WeeklyClosingRepository.java), [PochiDailyStatusPolicy.java](../../backend/src/main/java/com/administrapochi/services/PochiDailyStatusPolicy.java), [PochiRepository.java](../../backend/src/main/java/com/administrapochi/repositories/PochiRepository.java), [ReportReadRepository.java](../../backend/src/main/java/com/administrapochi/repositories/ReportReadRepository.java), [ReportsService.java](../../backend/src/main/java/com/administrapochi/services/ReportsService.java), [WeeklyReportAssembler.java](../../backend/src/main/java/com/administrapochi/services/WeeklyReportAssembler.java). |
| Pruebas | [DriverDebtServiceImplTest.java](../../backend/src/test/java/com/administrapochi/services/DriverDebtServiceImplTest.java), [DriverDebtMapperTest.java](../../backend/src/test/java/com/administrapochi/mappers/DriverDebtMapperTest.java), [BusinessRoleSecurityTest.java](../../backend/src/test/java/com/administrapochi/controllers/BusinessRoleSecurityTest.java), [OwnerScopeIntegrationTest.java](../../backend/src/test/java/com/administrapochi/controllers/OwnerScopeIntegrationTest.java), [WeeklyClosingConcurrencyPostgresTest.java](../../backend/src/test/java/com/administrapochi/services/WeeklyClosingConcurrencyPostgresTest.java), [ReportsServiceTest.java](../../backend/src/test/java/com/administrapochi/services/ReportsServiceTest.java). |

## 3. Modelo de datos

### Deuda: `DriverDebt` / `driver_debts`

**CONFIRMADO EN CÓDIGO:** tipos SQL y nulabilidad del esquema versionado; los tipos Java provienen de `DriverDebt`. Evidencia: [administrapochi_schema_v1.sql](../../SQL/administrapochi_schema_v1.sql#L210), [DriverDebt.java](../../backend/src/main/java/com/administrapochi/models/entities/DriverDebt.java#L30).

| Campo SQL | Tipo SQL; Java | Descripción |
|---|---|---|
| `id` | `integer`, identity, PK; `Integer` | Identificador. |
| `driver_id` | `integer NOT NULL`; `Driver` | FK obligatoria al conductor. |
| `settlement_id` | `integer`, nullable; `Settlement` | FK opcional a liquidación. Por ella se llega al Pochi y a su propietario; no hay FK directa de deuda a Pochi o propietario. |
| `amount` | `numeric(10,2) NOT NULL`; `BigDecimal` | Importe original, positivo. |
| `status` | `varchar(20) NOT NULL`; `DriverDebtStatus` | `PENDING`, `PARTIALLY_PAID`, `PAID`, `CANCELLED`; SQL define `PENDING` por defecto. |
| `description` | `varchar(500) NOT NULL`; `String` | Descripción obligatoria en API. |
| `debt_date` | `date NOT NULL`; `LocalDate` | Fecha financiera de deuda. |
| `created_by` | `integer NOT NULL`; `User` | FK al usuario creador. |
| `cancellation_reason` | `varchar(500)`, nullable; `String` | Motivo de cancelación. |
| `cancelled_at` | `timestamp with time zone`, nullable; `LocalDateTime` | Fecha/hora de cancelación. |
| `cancelled_by` | `integer`, nullable; `User` | FK al usuario que canceló. |
| `created_at`, `updated_at` | `timestamp with time zone NOT NULL`; `LocalDateTime` | Auditoría de creación y última actualización. SQL usa `CURRENT_TIMESTAMP` por defecto; `@PrePersist` y `@PreUpdate` asignan fechas en aplicación. |

### Pago: `DriverDebtPayment` / `driver_debt_payments`

**CONFIRMADO EN CÓDIGO:** una deuda puede tener varios pagos; cada pago apunta a una deuda. Evidencia: [DriverDebtPayment.java](../../backend/src/main/java/com/administrapochi/models/entities/DriverDebtPayment.java#L25), [administrapochi_schema_v1.sql](../../SQL/administrapochi_schema_v1.sql#L180), `DriverDebtPaymentRepository.findAllByDriverDebtIdOrderByPaymentDateAscIdAsc`.

| Campo SQL | Tipo SQL; Java | Descripción |
|---|---|---|
| `id` | `integer`, identity, PK; `Integer` | Identificador. |
| `driver_debt_id` | `integer NOT NULL`; `DriverDebt` | FK a deuda. |
| `amount` | `numeric(10,2) NOT NULL`; `BigDecimal` | Importe positivo. |
| `payment_date` | `date NOT NULL`; `LocalDate` | Fecha financiera del pago. |
| `notes` | `varchar(500)`, nullable; `String` | Notas. |
| `created_by` | `integer NOT NULL`; `User` | FK al usuario que registró el pago. |
| `created_at` | `timestamp with time zone NOT NULL`; `LocalDateTime` | Fecha/hora de registro; SQL tiene valor por defecto y JPA usa `@PrePersist`. |

**CONFIRMADO EN CÓDIGO — integridad:** el SQL define PK, FKs, checks de importes positivos, estados permitidos y coherencia de los tres campos de cancelación con `CANCELLED`; existen índices por deuda, fechas, conductor, liquidación y estado. No hay `UNIQUE` de negocio para deuda o pago en las definiciones inspeccionadas. Evidencia: [administrapochi_schema_v1.sql](../../SQL/administrapochi_schema_v1.sql#L224), líneas 721, 1034 y 1307.

**CONFIRMADO EN CÓDIGO — discrepancia de metadatos:** `created_by` es `NOT NULL` en el SQL versionado, mientras ambas relaciones JPA carecen de `nullable = false`; el servicio asigna el usuario autenticado. No se verificó la configuración ni el esquema de una instalación activa. Evidencia: entidades y `DriverDebtServiceImpl.create`/`registerPayment`.

## 4. Contratos REST

Base: `/api/driver-debts`. **CONFIRMADO EN CÓDIGO:** rutas y resultados exitosos de `DriverDebtController`; autorización efectiva en la sección 7. Las entradas usan `@Valid`. Evidencia: [DriverDebtController.java](../../backend/src/main/java/com/administrapochi/controllers/DriverDebtController.java#L31).

| Método y ruta | Entrada / parámetros | Respuesta exitosa | Roles |
|---|---|---|---|
| `POST /api/driver-debts` | `DriverDebtCreateRequest` | `201` `DriverDebtResponse` | ADMIN |
| `GET /api/driver-debts/{id}` | `id`: entero | `200` `DriverDebtResponse` | ADMIN, OWNER con alcance |
| `GET /api/driver-debts` | filtros y paginación abajo | `200` `Page<DriverDebtResponse>` | ADMIN, OWNER con alcance |
| `POST /api/driver-debts/{id}/payments` | `id` y `DriverDebtPaymentCreateRequest` | `201` `DriverDebtPaymentResponse` | ADMIN |
| `GET /api/driver-debts/{id}/payments` | `id`: entero | `200` lista no paginada de `DriverDebtPaymentResponse`, ordenada por `paymentDate` e `id` ascendentes | ADMIN, OWNER con alcance |
| `PATCH /api/driver-debts/{id}/cancel` | `id` y `DriverDebtCancelRequest` | `200` `DriverDebtResponse` | ADMIN |

### Entradas y filtros

- **CONFIRMADO EN CÓDIGO — creación:** `driverId` entero obligatorio positivo; `settlementId` entero positivo opcional; `amount` decimal obligatorio positivo, máximo 8 dígitos enteros y 2 decimales; `description` obligatoria, no blanca, máximo 500 caracteres; `debtDate` fecha obligatoria. El servicio recorta la descripción. Evidencia: `DriverDebtCreateRequest` y `DriverDebtServiceImpl.validateDebtRequest`/`create`.
- **CONFIRMADO EN CÓDIGO — pago:** `amount` con los mismos límites, `paymentDate` obligatorio y `notes` opcional de hasta 500 caracteres. Evidencia: `DriverDebtPaymentCreateRequest` y `DriverDebtServiceImpl.validatePaymentRequest`.
- **CONFIRMADO EN CÓDIGO — cancelación:** `cancellationReason` obligatorio, no blanco y de máximo 500 caracteres; el servicio lo recorta al guardar. Evidencia: `DriverDebtCancelRequest` y `DriverDebtServiceImpl.cancel`.
- **CONFIRMADO EN CÓDIGO — listado:** `driverId`, `settlementId`, `status`, `debtDateFrom`, `debtDateTo` son opcionales; extremos de fecha inclusivos. El rango invertido genera error. `Pageable` admite página, tamaño y orden de Spring Data; por defecto tamaño 20, `debtDate` descendente. No se declara filtro directo por Pochi o propietario. Evidencia: `DriverDebtController.findAll` y `DriverDebtServiceImpl.findAll`.

### Respuestas

- **CONFIRMADO EN CÓDIGO:** `DriverDebtResponse` contiene `id`, `driverId`, `driverName`, `settlementId`, `amount`, `paidAmount`, `remainingAmount`, `status`, `description`, `debtDate`, `createdById`, `createdByName`, `cancellationReason`, `cancelledAt`, `cancelledById`, `cancelledByName`, `createdAt`, `updatedAt`. IDs son `Integer`, importes `BigDecimal`, fechas `LocalDate`, marcas temporales `LocalDateTime`; los campos relacionados con liquidación y cancelación pueden ser nulos. El nombre concatena nombre y apellidos disponibles. Evidencia: `DriverDebtResponse` y `DriverDebtMapper.toResponse`/`formatDriverName`.
- **CONFIRMADO EN CÓDIGO:** `DriverDebtPaymentResponse` contiene `id`, `driverDebtId`, `amount`, `paymentDate`, `notes`, `createdById`, `createdByName`, `createdAt`. Evidencia: `DriverDebtPaymentResponse` y `DriverDebtPaymentMapper.toResponse`.
- **CONFIRMADO EN CÓDIGO:** el alta de pago devuelve el pago, no la deuda ni su saldo actualizado. La lista devuelve un `Page`, no una lista simple; su contenido es deudas. Evidencia: `DriverDebtController.registerPayment`/`findAll`.

### Errores

**CONFIRMADO EN CÓDIGO:** `ApiExceptionHandler` devuelve `ProblemDetail` para errores de negocio y validación; validación de campos agrega `errors`. `SecurityConfiguration` devuelve JSON de problema para 401/403. Evidencia: [ApiExceptionHandler.java](../../backend/src/main/java/com/administrapochi/exceptions/ApiExceptionHandler.java#L101), líneas 129, 153 y 175; [SecurityConfiguration.java](../../backend/src/main/java/com/administrapochi/configurations/SecurityConfiguration.java#L102).

| Código | Circunstancias identificadas |
|---|---|
| `400` | Validación de DTO o servicio, rango invertido, parámetros de tipo inválido. |
| `401` | Autenticación requerida o usuario de sesión ya inexistente/inactivo; el orden de filtros y CSRF puede influir en solicitudes inseguras. |
| `403` | Rol no autorizado o falta de CSRF válido en una escritura. |
| `404` | Deuda inexistente o no visible; conductor, liquidación o Pochi referenciado no encontrado. |
| `409` | Pago de deuda pagada/cancelada, sobrepago, cancelación no permitida o movimiento bloqueado por cierre semanal. |

**NO ENCONTRADO:** contrato específico de recuperación de duplicados, edición o eliminación de deuda o pago. No se afirma que la tabla anterior cubra todos los errores posibles del framework o de persistencia.

## 5. Reglas financieras existentes

| Hallazgo | Evidencia |
|---|---|
| **CONFIRMADO EN CÓDIGO:** `create` valida datos, busca conductor y liquidación opcional, toma `amount` del request y crea con `PENDING`; registra al usuario autenticado. No deriva el importe de `expectedAmount` ni `acceptedAmount`. | `DriverDebtServiceImpl.create`; `DriverDebtServiceImplTest.createsDebtAssociatedWithSettlementWithoutDerivingAmount`. |
| **CONFIRMADO EN CÓDIGO:** `paidAmount = SUM(payment.amount)` o cero; `remainingAmount = amount - paidAmount`. No se almacenan ambos saldos en la entidad. | `DriverDebtPaymentRepository.sumAmountByDriverDebtId`, `DriverDebtServiceImpl.paidAmount`, `DriverDebtMapper.toResponse`. |
| **CONFIRMADO EN CÓDIGO:** pago positivo no mayor al saldo; si la suma iguala el importe, pasa a `PAID`, si es positiva y menor, a `PARTIALLY_PAID`. Una deuda pendiente admite pago total directo. `PAID` y `CANCELLED` rechazan pagos. | `DriverDebtServiceImpl.registerPayment`. |
| **CONFIRMADO EN CÓDIGO:** solo `PENDING` sin registros de pago y suma cero puede pasar a `CANCELLED`; guarda motivo, fecha y actor. No se permite cancelar una deuda parcialmente pagada. | `DriverDebtServiceImpl.cancel`. |
| **CONFIRMADO EN CÓDIGO:** el mapper no ajusta el saldo por estado: una deuda cancelada sin pagos se devuelve con `remainingAmount = amount`, aunque ya no admita pagos. | `DriverDebtMapper.toResponse` y `DriverDebtServiceImpl.cancel`. |
| **CONFIRMADO EN CÓDIGO:** el bloqueo pesimista de la deuda precede la lectura de suma y las escrituras de pago/cancelación; ambas operaciones son transaccionales. Esto serializa esas operaciones sobre la misma fila cuando se usa esta vía de servicio y un motor que respete el bloqueo. | `DriverDebtRepository.findByIdForUpdate`, `DriverDebtServiceImpl.registerPayment`/`cancel`. |
| **NO ENCONTRADO:** validación de correspondencia entre conductor y liquidación, fecha de deuda y fecha de liquidación, orden entre fecha de pago y fecha de deuda, fecha futura, moneda, intereses o recargos en las validaciones del módulo. | `DriverDebtServiceImpl.validateDebtRequest`/`validatePaymentRequest` y DTO de entrada. |
| **NO ENCONTRADO:** validación de duplicados o idempotencia para altas. El bloqueo y el límite de saldo impiden sobrepasar el saldo por esta ruta, pero no identifican una repetición cuyo importe aún quepa en él. | `DriverDebtServiceImpl.create`/`registerPayment`, repositorios y restricciones SQL de ambas tablas. |
| **NO ENCONTRADO:** operación de reversión, modificación o eliminación de pagos, ni edición, reactivación o eliminación de deuda en `DriverDebtController`. | [DriverDebtController.java](../../backend/src/main/java/com/administrapochi/controllers/DriverDebtController.java#L31). |

## 6. Relaciones con otros módulos

### Liquidaciones, Pochis y propietarios

**CONFIRMADO EN CÓDIGO:** `Settlement` contiene conductor y Pochi; deuda referencia su propio conductor y opcionalmente la liquidación. `DriverDebtServiceImpl.create` solo comprueba que las entidades solicitadas existan, sin comparar sus conductores. `SettlementServiceImpl.create` guarda la liquidación sin crear una deuda. No se encontró generación automática de deuda por diferencia de liquidación en los flujos inspeccionados. Evidencia: [SettlementServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/SettlementServiceImpl.java#L58), [DriverDebtServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/DriverDebtServiceImpl.java#L54) y búsqueda de referencias a `DriverDebt` en código principal.

**CONFIRMADO EN CÓDIGO:** la FK del SQL de deuda a liquidación no declara cascada de borrado; el servicio de liquidación no contempla explícitamente deudas en su método `delete`. Una eliminación con deuda referenciada queda sujeta a la integridad de la base; no se identificó un contrato de error específico para ese caso. Evidencia: [administrapochi_schema_v1.sql](../../SQL/administrapochi_schema_v1.sql#L1346), `SettlementServiceImpl.delete`.

### Cierres semanales

**CONFIRMADO EN CÓDIGO:** si la deuda tiene liquidación, se bloquea pesimistamente el Pochi asociado y se consulta un snapshot de cierre que incluya ese Pochi y fecha, con estado `ADMIN_CLOSED` u `OWNER_CLOSED`. La fecha comprobada es `debtDate` al crear, `paymentDate` al pagar y la `debtDate` original al cancelar. Un conflicto produce `409`. Si no hay liquidación, no se hace esta validación. Evidencia: `DriverDebtServiceImpl.create`/`validateDebtMovementUnlocked`, `PochiDailyStatusPolicy.lockPochi`, `PochiRepository.findByIdForUpdate`, `WeeklyClosingMovementLockPolicy.validateUnlocked`, `WeeklyClosingRepository.existsProtectedMovementForPochiAndDate`.

**CONFIRMADO EN CÓDIGO:** la prueba `paymentInOpenWeekForDebtFromClosedWeekIsAllowed` describe un pago en semana abierta para deuda de semana cerrada; la validación usa la fecha del pago, no la fecha original. La prueba no se ejecutó. Evidencia: [WeeklyClosingConcurrencyPostgresTest.java](../../backend/src/test/java/com/administrapochi/services/WeeklyClosingConcurrencyPostgresTest.java#L177).

### Reportes y cobros administrativos

**CONFIRMADO EN CÓDIGO:** el reporte semanal consulta deudas no canceladas por `debtDate` y pagos de deudas no canceladas por `paymentDate`, con liquidación de origen obligatoria en la consulta. La atribución prioriza el propietario del snapshot de la semana de origen de la liquidación; si no existe, usa propietario actual; para OWNER también filtra propiedad actual. Los pagos sin origen o con atribución histórica ambigua se excluyen y generan advertencia para ADMIN. Evidencia: `ReportReadRepository.ORIGIN_SCOPE`, `findNewDebts`, `findPayments`, `findVisiblePayments`, `findUnresolvedPayments` y `ReportsService` en [ReportReadRepository.java](../../backend/src/main/java/com/administrapochi/repositories/ReportReadRepository.java#L24) y [ReportsService.java](../../backend/src/main/java/com/administrapochi/services/ReportsService.java#L78).

**CONFIRMADO EN CÓDIGO:** el reporte suma pagos recibidos a liquidaciones aceptadas para `grossReceived`; resta cobros administrativos y gastos para `totalToOwner`. `newDriverDebts` se informa por separado y no se resta en esa fórmula. No se encontró relación directa entre deuda y cobro administrativo: aparecen como fuentes separadas del reporte. Evidencia: `WeeklyReportAssembler.assemble`/`totals` en [WeeklyReportAssembler.java](../../backend/src/main/java/com/administrapochi/services/WeeklyReportAssembler.java#L65).

**INFERENCIA:** una deuda sin liquidación puede existir y ser operada por ADMIN, pero queda fuera de las consultas normales de deudas y pagos del reporte; el aviso de exclusión identificado aplica al pago sin origen, no se encontró uno equivalente para la deuda nueva. Evidencia: `ReportReadRepository.findNewDebts`/`findPayments` usan `JOIN` con liquidación; `ReportsService` usa `findUnresolvedPayments`.

## 7. Permisos ADMIN / OWNER

**CONFIRMADO EN CÓDIGO:** Spring Security permite GET de las tres rutas de deuda a ADMIN y OWNER; el matcher posterior reserva el resto de rutas `/api/driver-debts/**` para ADMIN. El filtro `ActiveUserFilter.doFilterInternal` actualiza rol y estado del usuario antes de autorizar, e invalida sesión de usuario inactivo o eliminado. Escrituras requieren CSRF. Evidencia: `SecurityConfiguration.securityFilterChain`, `ActiveUserFilter.doFilterInternal`.

| Operación existente | ADMIN | OWNER |
|---|---|---|
| Consultar lista, detalle y pagos | Sí, sin filtro de propietario en servicio | Sí, solo deuda cuya `settlement.pochi.owner.id` coincide con su usuario actual. Detalle/pagos ajenos o sin liquidación: `404`; listado los omite. |
| Crear deuda | Sí | No, `403`. |
| Registrar pago | Sí | No, `403`. |
| Cancelar deuda | Sí, sujeto a reglas financieras y cierre | No, `403`. |
| Editar o eliminar | **NO ENCONTRADO** endpoint para ninguno | **NO ENCONTRADO** endpoint para ninguno |

**CONFIRMADO EN CÓDIGO:** el creador de la deuda no determina propiedad; la propiedad actual del Pochi sí, por lo que un cambio de propietario cambia la visibilidad. Las comprobaciones de rol de escritura están en el filtro HTTP; `create`, `registerPayment` y `cancel` no implementan por sí mismos una autorización de rol/propietario. La conclusión de permisos corresponde a estas rutas HTTP, no a llamadas internas arbitrarias al servicio. Evidencia: `OwnerScope.ownerId`/`ownedPochi`, `DriverDebtServiceImpl.findVisibleDebt`, `OwnerScopeIntegrationTest.ownerQueriesAndReportTotalsFollowCurrentPochiOwnership`/`specialFinancialRulesDoNotInferOwnershipFromActors`.

## 8. Pruebas existentes

**CONFIRMADO EN CÓDIGO:** se inspeccionaron las siguientes pruebas; **no se ejecutaron**, por lo que no se reporta que pasen en el entorno actual.

| Archivo / métodos | Escenarios expresados |
|---|---|
| `DriverDebtServiceImplTest`: `createsOptionalSettlementDebtAsPendingWithoutStoringPaidBalance`, `createsDebtAssociatedWithSettlementWithoutDerivingAmount` | Alta manual con y sin liquidación; estado, actor e importe no derivado. |
| `DriverDebtServiceImplTest`: `rejectsNonexistentDriverAndNonpositiveAmount`, `rejectsNonexistentSettlement`, `rejectsZeroAndNegativePaymentsBeforeLoadingDebt` | Referencias inexistentes e importes cero/negativos. |
| `DriverDebtServiceImplTest`: `registersPartialAndFinalPaymentsAndTransitionsStatus`, `allowsDirectFullPaymentOfPendingDebt`, `rejectsOverpaymentWithoutRecordingPayment`, `rejectsPaymentForPaidOrCancelledDebt` | Transiciones, pago total, sobrepago y estados incompatibles. |
| `DriverDebtServiceImplTest`: `cancellationRequiresReasonAndNoPaymentHistory`, `rejectsCancellationAfterAnyPaymentRecord`, `calculatesBalancesFromPaymentAggregate` | Cancelación, auditoría y suma de pagos. |
| `DriverDebtMapperTest`: `mapsDebtAndCalculatesPaidAndRemainingAmounts`, `debtWithoutSettlementOrPaymentsHasFullBalanceRemaining` | Nombre, vínculo opcional y saldos. |
| `BusinessRoleSecurityTest`: `ownerIsDeniedBusinessRoutesPendingOwnershipAndAnonymousGets401`, `adminCanPassRoleChecksForEveryBusinessModule` | Rutas de escritura de deuda: OWNER denegado, anónimo 401 con CSRF y ADMIN supera verificación de rol. No prueban por sí solas el éxito funcional completo. |
| `OwnerScopeIntegrationTest`: `ownerQueriesAndReportTotalsFollowCurrentPochiOwnership`, `specialFinancialRulesDoNotInferOwnershipFromActors`, `financialAuditActorsComeFromAuthenticatedUserRatherThanRequestBody` | Aislamiento, pagos y deuda sin liquidación, transferencia de Pochi, escrituras OWNER denegadas y actor de auditoría autenticado. |
| `WeeklyClosingConcurrencyPostgresTest`: `closingCommitsFirstAndRejectsMovement`, `movementCommitsFirstAndClosingWaits`, `paymentInOpenWeekForDebtFromClosedWeekIsAllowed` | Competencia entre cierre y alta, pago o cancelación de deuda en ambos órdenes; pago en otra semana. Las pruebas PostgreSQL están condicionadas por `WEEKLY_CONCURRENCY_ENABLED=true`. |
| `ReportsServiceTest.aggregatesHistoricalRecordsAndShowsTheirTraceabilityWithoutCountingTwice` | Agregación de deuda y pagos junto a liquidaciones y cobros, con fuentes simuladas. |

**NO ENCONTRADO — cobertura específica en archivos inspeccionados:** dos pagos concurrentes sobre la misma deuda; pago concurrente frente a cancelación; reintentos duplicados; límites de precisión/longitud vía HTTP; fechas cruzadas; conductor distinto del de la liquidación; saldo de deuda cancelada; pruebas específicas de todas las variantes de filtros. Las pruebas de concurrencia identificadas cubren cierre frente a movimiento, no demuestran directamente serialización pago frente a pago.

## 9. Vacíos o ambigüedades detectados

1. **CONFIRMADO EN CÓDIGO:** deudas sin liquidación quedan fuera del alcance OWNER y del reporte normal, aunque ADMIN puede administrarlas. Ver secciones 6 y 7.
2. **CONFIRMADO EN CÓDIGO:** se puede registrar un conductor diferente al de la liquidación, pues se buscan por separado sin comparar. Esto afecta atribución: deuda usa `driver`, pero Pochi/propietario provienen de `settlement`. Evidencia: `DriverDebtServiceImpl.create`.
3. **CONFIRMADO EN CÓDIGO:** saldo matemático de una cancelación sin pagos permanece igual al importe original; no representa necesariamente una deuda cobrable. Evidencia: `DriverDebtMapper.toResponse` y `DriverDebtServiceImpl.cancel`.
4. **CONFIRMADO EN CÓDIGO:** pagos carecen de identificador de operación externa y no hay unicidad o idempotencia de negocio identificada; la condición de saldo no evita todo duplicado. Evidencia: DTO, entidad y servicio de pago.
5. **CONFIRMADO EN CÓDIGO:** el reporte usa atribución histórica de origen con filtro adicional por propiedad actual de OWNER, mientras el endpoint de deuda usa propiedad actual. No deben suponerse conjuntos idénticos. Evidencia: `ReportReadRepository.ORIGIN_SCOPE`, `findVisibleNewDebts`, `OwnerScope.ownedPochi`.
6. **NO ENCONTRADO:** política explícita sobre fechas futuras, pago anterior a deuda, moneda y manejo de deuda parcialmente pagada que deba anularse. Evidencia: validadores y operaciones de `DriverDebtServiceImpl`.
7. **INFERENCIA:** la lista ejecuta `paidAmount` por cada deuda mapeada, además de la consulta paginada; su impacto real depende de volumen y configuración y no fue medido. Evidencia: `DriverDebtServiceImpl.findAll` y `DriverDebtPaymentRepository.sumAmountByDriverDebtId`.
8. **NO ENCONTRADO:** evidencia de esquema desplegado, transacciones reales o resultados de pruebas; el análisis se limita al repositorio inspeccionado.

## 10. Consideraciones para el futuro frontend

- **CONFIRMADO EN CÓDIGO:** consumir el `Page` y filtros reales; no suponer búsqueda por Pochi ni edición/eliminación. Los pagos llegan como lista completa ordenada. Evidencia: `DriverDebtController.findAll`/`findPayments`.
- **CONFIRMADO EN CÓDIGO:** distinguir `amount`, `paidAmount`, `remainingAmount` y `status`; no presentar automáticamente el saldo de `CANCELLED` como cobrable. Evidencia: `DriverDebtMapper.toResponse`, `DriverDebtServiceImpl.cancel`.
- **CONFIRMADO EN CÓDIGO:** creación y pagos requieren montos positivos de máximo 8 enteros y 2 decimales; cancelación necesita motivo. El backend sigue siendo la autoridad para saldo y concurrencia. Evidencia: DTO y `DriverDebtServiceImpl.registerPayment`/`cancel`.
- **CONFIRMADO EN CÓDIGO:** mostrar operaciones de escritura solo para ADMIN y contemplar `400`, `401`, `403`, `404` y `409`, incluyendo conflicto de cierre; una consulta OWNER puede resultar `404` por alcance. Evidencia: secciones 4 y 7.
- **CONFIRMADO EN CÓDIGO:** tras registrar un pago la respuesta no incluye nuevo saldo o estado; para obtenerlos existe el detalle de deuda. Una consulta posterior refleja el estado disponible en ese momento, sujeto a otros movimientos. Evidencia: `DriverDebtController.registerPayment`/`findById`.
- **REQUIERE DECISIÓN:** presentación de deudas sin liquidación, importes de canceladas y discrepancias entre consulta y reporte; no se define aquí una solución de interfaz.

## 11. Preguntas que requieren decisión funcional

1. **REQUIERE DECISIÓN:** ¿pueden existir deudas sin liquidación y, de ser así, cómo se determina su propietario y su inclusión en reportes y semanas cerradas?
2. **REQUIERE DECISIÓN:** ¿debe coincidir siempre el conductor de la deuda con el de la liquidación? ¿Pueden existir varias deudas para una misma liquidación?
3. **REQUIERE DECISIÓN:** ¿una diferencia de liquidación debe generar o sugerir deuda, o la creación manual actual es intencional? ¿Cómo se determina el importe?
4. **REQUIERE DECISIÓN:** ¿cómo debe representarse el saldo de una deuda cancelada y debe poder cancelarse una deuda parcialmente pagada? ¿Se requiere reversión de pagos?
5. **REQUIERE DECISIÓN:** ¿son válidos pagos anteriores a la fecha de deuda o fechas futuras? ¿Qué moneda y reglas de redondeo corresponden?
6. **REQUIERE DECISIÓN:** ¿qué operaciones deben ser idempotentes ante reintentos y cómo identificar un pago duplicado legítimo frente a uno accidental?
7. **REQUIERE DECISIÓN:** ¿el historial debe seguir al propietario actual del Pochi o al propietario histórico de la operación, especialmente después de una transferencia?
8. **REQUIERE DECISIÓN:** ¿es correcta la regla actual que bloquea cancelación por la fecha original, pero permite pagos en semanas abiertas posteriores a una deuda de semana cerrada?
