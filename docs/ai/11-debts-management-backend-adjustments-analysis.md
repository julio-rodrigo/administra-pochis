# Incremento 11: análisis complementario de ajustes para deudas y pagos

## 1. Resumen ejecutivo

Este análisis contrasta las decisiones recibidas con el código vigente y con las inspecciones previas de [backend](./11-deb-management-backend-inspection.md) y [frontend](./11-debts-management-frontend-inspection.md). **NO VERIFICADO:** esquema o contenido de una base desplegada, cantidades de registros históricos y resultados de pruebas. No se ejecutó SQL ni pruebas, y no se modificaron backend, frontend ni SQL.

- **CONFIRMADO EN CÓDIGO:** la deuda no tiene OWNER propio; OWNER consulta mediante el propietario **actual** del Pochi de la liquidación y no ve deudas independientes. `DriverDebtServiceImpl.create` tampoco compara conductores ni propietarios. Evidencia: [DriverDebt.java](../../backend/src/main/java/com/administrapochi/models/entities/DriverDebt.java), `create`, `findAll` y `findVisibleDebt` en [DriverDebtServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/DriverDebtServiceImpl.java).
- **CONFIRMADO EN CÓDIGO:** `cancel` solo admite `PENDING` sin pagos y devuelve el resultado con pagado cero. El bloqueo pesimista de deuda ya protege pago/cancelación; tras permitir pagos históricos, debe conservarse la suma real. Evidencia: `DriverDebtServiceImpl.cancel`/`registerPayment`, [DriverDebtRepository.java](../../backend/src/main/java/com/administrapochi/repositories/DriverDebtRepository.java).
- **CONFIRMADO EN CÓDIGO:** las consultas de reportes excluyen pagos de deudas actualmente `CANCELLED`, y las deudas sin liquidación no entran en los `JOIN` de detalle ni de totales. El ensamblador agrupa por Pochi y accede directamente a `settlement.pochi`. Evidencia: `findPayments`, `findVisiblePayments`, `sumPayments`, `sumVisiblePayments` en [ReportReadRepository.java](../../backend/src/main/java/com/administrapochi/repositories/ReportReadRepository.java); `assemble` en [WeeklyReportAssembler.java](../../backend/src/main/java/com/administrapochi/services/WeeklyReportAssembler.java).
- **BLOQUEOS PARA UNA IMPLEMENTACIÓN CORRECTA:** definir cómo determinar el OWNER histórico de la operación de liquidación, cómo resolver registros antiguos ambiguos y qué semántica aplicar a semanas cerradas para movimientos sin Pochi y para la cancelación parcial. El esquema versionado no resuelve por sí solo todos esos casos.
- **RECOMENDACIÓN — orden:** acordar semántica histórica y cierres; analizar datos y preparar una incorporación controlada de OWNER; ajustar modelo/servicios/seguridad y reportes en coordinación; después integrar sugerencia/frontend y validar. Detalle y dependencias en la sección 15.

## 2. Decisiones funcionales recibidas

**DECISIÓN APROBADA:** conductor y OWNER histórico son obligatorios; la liquidación es opcional, y si existe su conductor y el OWNER correspondiente deben ser coherentes. ADMIN crea manualmente, registra pagos y cancela; OWNER consulta únicamente su información histórica. La sugerencia desde liquidación es opcional, requiere confirmación explícita de ADMIN y no crea ni modifica automáticamente registros.

**DECISIÓN APROBADA:** múltiples pagos parciales o totales son ingresos de la semana de `paymentDate`. Se puede cancelar `PENDING` o `PARTIALLY_PAID` con motivo, pero no `PAID` ni `CANCELLED`. Se conservan importe original, pagos y auditoría; no hay devoluciones, nuevos pagos, eliminación ni reversión. En `CANCELLED`, saldo matemático = original menos pagos y saldo cobrable = cero. Los pagos anteriores siguen siendo ingresos y no se crean ingresos adicionales por cancelar.

**REQUIERE DECISIÓN:** estas reglas no precisan qué instante o evidencia determina el OWNER «correspondiente a la operación» cuando el Pochi ha cambiado de propietario, ni la fecha financiera de cancelación o su efecto sobre reportes ya cerrados.

## 3. Estado actual de BD y backend

- **CONFIRMADO EN CÓDIGO:** `driver_debts` contiene `driver_id` obligatorio y `settlement_id` nullable, sin `owner_id`; `driver_debt_payments` apunta a deuda, no a OWNER. Los pagos tienen importe positivo y fecha; deuda tiene auditoría de cancelación. Evidencia: tablas en [administrapochi_schema_v1.sql](../../SQL/administrapochi_schema_v1.sql#L180), entidades [DriverDebt.java](../../backend/src/main/java/com/administrapochi/models/entities/DriverDebt.java) y [DriverDebtPayment.java](../../backend/src/main/java/com/administrapochi/models/entities/DriverDebtPayment.java).
- **CONFIRMADO EN CÓDIGO:** OWNER es un `User` con `UserRole.OWNER`; `Pochi.owner` y `WeeklyClosing.owner` referencian `users`. El SQL limita `users.role` a roles conocidos, pero una FK a `users` por sí sola no prueba que el usuario referenciado sea OWNER. `PochiServiceImpl.findOwner` solo busca por ID, sin validar rol en ese método. Evidencia: [User.java](../../backend/src/main/java/com/administrapochi/models/entities/User.java), [Pochi.java](../../backend/src/main/java/com/administrapochi/models/entities/Pochi.java), [WeeklyClosing.java](../../backend/src/main/java/com/administrapochi/models/entities/WeeklyClosing.java), [PochiServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/PochiServiceImpl.java#L134), [SQL](../../SQL/administrapochi_schema_v1.sql#L573).
- **CONFIRMADO EN CÓDIGO:** `Settlement` almacena `driver`, `pochi` y `workDate`, no OWNER histórico; `PochiServiceImpl.update` puede cambiar el propietario. Los snapshots `weekly_closing_pochis` vinculan cierre y Pochi, no un historial completo de propiedad con vigencias. Evidencia: [Settlement.java](../../backend/src/main/java/com/administrapochi/models/entities/Settlement.java), [PochiServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/PochiServiceImpl.java#L76), [SQL](../../SQL/administrapochi_schema_v1.sql#L605).
- **CONFIRMADO EN CÓDIGO:** el SQL versionado comprueba estados, importes positivos y metadatos de cancelación, pero esos checks no consultan pagos ni prohíben que una deuda cancelada tenga pagos. La prohibición actual es de servicio. Evidencia: [SQL](../../SQL/administrapochi_schema_v1.sql#L210), `DriverDebtServiceImpl.cancel`.
- **NO VERIFICADO:** que dicho SQL coincida con alguna instalación; existencia de deudas independientes, transferencias, registros contradictorios o historial externo en datos reales.

## 4. Cambios necesarios en modelo de datos

| Tema | Estado y análisis |
|---|---|
| OWNER obligatorio | **CAMBIO REQUERIDO:** agregar una relación directa de deuda a OWNER, por ejemplo `driver_debts.owner_id` con FK a `users.id`, primero incorporada de forma compatible con la carga histórica y finalmente obligatoria. En JPA, `DriverDebt` necesita la relación `User`; impedir cambios posteriores por las rutas de aplicación. **RECOMENDACIÓN:** `updatable = false` expresa la intención en JPA, pero no garantiza inmutabilidad frente a SQL directo. Evidencia: [DriverDebt.java](../../backend/src/main/java/com/administrapochi/models/entities/DriverDebt.java), `WeeklyClosing.owner` en [WeeklyClosing.java](../../backend/src/main/java/com/administrapochi/models/entities/WeeklyClosing.java). |
| Rol e integridad | **CAMBIO REQUERIDO:** validar existencia y rol OWNER del usuario al crear. **RIESGO:** una FK normal solo garantiza existencia; `UserServiceImpl.update` permite actualizar entidad y `delete` desactiva, por lo que rol/actividad y acceso futuro requieren política explícita. No se propone introducir triggers ni un esquema nuevo sin decisión. Evidencia: [UserServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/UserServiceImpl.java#L57), `PochiServiceImpl.findOwner`. |
| Índices | **RECOMENDACIÓN:** evaluar índice por `owner_id` y, según consultas efectivas, compuesto con `debt_date` y/o estado; conservar índices existentes de deuda y fecha de pago. **NO VERIFICADO:** planes de ejecución y volumen; no afirmar que un índice compuesto concreto sea necesario antes de medir. Evidencia: [SQL](../../SQL/administrapochi_schema_v1.sql#L1033), `DriverDebtServiceImpl.findAll`. |
| Pagos y cancelación | **CONFIRMADO EN CÓDIGO:** FK de pago a deuda conserva relación; no hay campo de OWNER en pago ni restricción SQL actual que impida pagos previos a cancelación. **RECOMENDACIÓN:** reutilizar el OWNER inmutable de deuda para atribuir sus pagos; no duplicarlo en cada pago sin necesidad demostrada. Evidencia: [SQL](../../SQL/administrapochi_schema_v1.sql#L1306), `DriverDebtPayment.driverDebt`. |
| Saldos | **RECOMENDACIÓN:** conservar `remainingAmount = amount - SUM(pagos)` y derivar saldo cobrable al leer (`0` si `CANCELLED`, saldo matemático en otro caso), sin persistir otra columna por defecto. **RIESGO:** consumidores deben distinguir ambos conceptos; confirmar forma de API. Evidencia: `DriverDebtMapper.toResponse`, `DriverDebtPaymentRepository.sumAmountByDriverDebtId`. |
| Conductor y OWNER de liquidación | **CAMBIO REQUERIDO:** comprobar coincidencias en transacción de creación. **RIESGO:** ni una FK simple a usuario ni el modelo de liquidación registran quién era OWNER en la fecha de origen; las reglas sobre evidencia histórica necesitan decisión. Evidencia: `DriverDebtServiceImpl.create`, `Settlement`, `Pochi`. |

## 5. Cambios necesarios en contratos REST y DTOs

**CONFIRMADO EN CÓDIGO:** `DriverDebtController` tiene alta/lista/detalle, alta/listado de pagos y cancelación; no hay edición ni eliminación. `DriverDebtCreateRequest` contiene `driverId`, `settlementId` opcional, `amount`, `description` y `debtDate`; `DriverDebtResponse` contiene importe, `paidAmount`, `remainingAmount` y estado, pero no OWNER ni saldo cobrable. Evidencia: [DriverDebtController.java](../../backend/src/main/java/com/administrapochi/controllers/DriverDebtController.java), [DriverDebtCreateRequest.java](../../backend/src/main/java/com/administrapochi/models/dtos/driverdebts/DriverDebtCreateRequest.java), [DriverDebtResponse.java](../../backend/src/main/java/com/administrapochi/models/dtos/driverdebts/DriverDebtResponse.java).

- **CAMBIO REQUERIDO:** el alta debe permitir determinar un OWNER obligatorio también sin liquidación. **RECOMENDACIÓN:** un `ownerId` explícito obligatorio en el request es una opción simple y uniforme; para deuda vinculada el servidor debe validarlo o derivarlo según la política aprobada. **REQUIERE DECISIÓN:** contrato exacto, compatibilidad de clientes y uso o no de campo opcional cuando hay liquidación. No existe ese campo actualmente.
- **CAMBIO REQUERIDO:** exponer o definir de forma inequívoca el saldo cobrable y mantener el significado actual de `remainingAmount`. **RECOMENDACIÓN:** añadir un campo calculado, por ejemplo `collectibleAmount`, y OWNER identificable en la respuesta; nombre y compatibilidad deben acordarse. Alternativa: cálculo documentado por el cliente, con mayor riesgo de interpretaciones divergentes.
- **CONFIRMADO EN CÓDIGO:** `registerPayment` responde con `DriverDebtPaymentResponse`, no con la deuda actualizada; `findPayments` devuelve lista. **RECOMENDACIÓN:** conservar rutas y respuestas existentes salvo campos adicionales acordados; recuperar detalle tras pago cuando se requiera saldo. Evidencia: `DriverDebtController.registerPayment`/`findPayments`, [DriverDebtPaymentResponse.java](../../backend/src/main/java/com/administrapochi/models/dtos/driverdebts/DriverDebtPaymentResponse.java).
- **REQUIERE DECISIÓN:** si ADMIN necesita filtro `ownerId` en listado y si el saldo cobrable debe aparecer también en reportes. No se presentan como endpoints ya existentes.
- **RIESGO:** obligar un campo nuevo rompe clientes antiguos que crean deuda; un despliegue coordinado y comunicación del cambio son necesarios. No existe contrato que permita suponer un OWNER por defecto.

## 6. Cambios necesarios en servicios y validaciones

La tabla cubre los puntos solicitados. Las pruebas propuestas son escenarios, no resultados. Referencias principales: [DriverDebtServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/DriverDebtServiceImpl.java), [DriverDebtRepository.java](../../backend/src/main/java/com/administrapochi/repositories/DriverDebtRepository.java), [DriverDebtMapper.java](../../backend/src/main/java/com/administrapochi/models/mappers/DriverDebtMapper.java).

| Punto | Actual → requerido; ajuste mínimo recomendado | Riesgo y prueba necesaria |
|---|---|---|
| A. Crear con OWNER | **CONFIRMADO EN CÓDIGO:** `create` no lo recibe ni guarda. **CAMBIO REQUERIDO:** resolver usuario OWNER y asignarlo tanto en deudas independientes como vinculadas; validar ID y rol. | **RIESGO:** escoger automáticamente un actor o propietario actual puede asignar mal. **PRUEBAS:** OWNER ausente/inexistente/rol incorrecto; alta independiente y vinculada. |
| B. Conductor-liquidación | **CONFIRMADO EN CÓDIGO:** `create` busca ambos sin comparación. **CAMBIO REQUERIDO:** comparar IDs y rechazar divergencia antes de guardar. | **RIESGO:** datos históricos ya divergentes; no corregirlos silenciosamente. **PRUEBAS:** iguales, diferentes y liquidación inexistente. |
| C. OWNER-liquidación | **CONFIRMADO EN CÓDIGO:** `create` bloquea Pochi para cierre, pero no determina propietario histórico. **CAMBIO REQUERIDO:** validar OWNER contra evidencia de la operación bajo la política decidida. | **RIESGO:** OWNER actual puede diferir del de `workDate`; leerlo antes del bloqueo puede sufrir carrera con `PochiServiceImpl.update`. **PRUEBAS:** coincidencia, divergencia, transferencia, evidencia ambigua y transferencia concurrente. |
| D. Consultas por OWNER | **CONFIRMADO EN CÓDIGO:** `findAll` usa `OwnerScope.ownedPochi`; `findVisibleDebt` busca por `settlement.pochi.owner`. **CAMBIO REQUERIDO:** filtrar directamente por OWNER histórico de deuda. ADMIN conserva visibilidad total. | **RIESGO:** fuga cruzada o exclusión de independientes durante transición. **PRUEBAS:** lista paginada, detalle, dos OWNER, deuda sin liquidación y transferencia. |
| E. Pagos visibles | **CONFIRMADO EN CÓDIGO:** `findPayments` primero llama `findVisibleDebt`, luego lista ordenada. **CAMBIO REQUERIDO:** reutilizar esa comprobación con el nuevo OWNER histórico; no filtrar por actor del pago. | **RIESGO:** búsqueda directa de pagos sin validar deuda. **PRUEBAS:** pagos propios, ajenos y de deuda independiente/cancelada; `404` según contrato actual. |
| F. Cancelación parcial | **CONFIRMADO EN CÓDIGO:** `cancel` rechaza cualquier historial y todo estado distinto de `PENDING`. **CAMBIO REQUERIDO:** aceptar exactamente `PENDING` y `PARTIALLY_PAID`; seguir rechazando `PAID`/`CANCELLED`. | **RIESGO:** estados y sumas inconsistentes previamente existentes; no interpretar inconsistencia como permiso automático. **PRUEBAS:** los cuatro estados, motivo vacío/largo y parcial real. |
| G. Preservación | **CONFIRMADO EN CÓDIGO:** `cancel` cambia estado y auditoría sin borrar pagos, pero pasa `ZERO` al mapper. **CAMBIO REQUERIDO:** no borrar ni modificar pagos y devolver la suma real; conservar importe y registrar actor/fecha/motivo. | **RIESGO:** respuesta incorrecta inmediatamente después de cancelar si se deja `ZERO`. **PRUEBAS:** importe original, pagos, auditoría y saldos antes/después, incluyendo repetición. |
| H. Pago posterior | **CONFIRMADO EN CÓDIGO:** `registerPayment` rechaza `CANCELLED` y `PAID` después de adquirir lock. **RECOMENDACIÓN:** mantener esa protección y transacción sin reversión ni borrado. | **RIESGO:** orden concurrente pago/cancelación y política de cierre pueden cambiar qué conflicto se observa. **PRUEBAS:** pago posterior y carrera con cancelación en ambos órdenes. |
| I. Ambos saldos | **CONFIRMADO EN CÓDIGO:** mapper calcula solo saldo matemático; servicio agrega pagos. **CAMBIO REQUERIDO:** exponer explícitamente el cobrable derivado según estado, sin alterar `remainingAmount`. | **RIESGO:** un pagado falso tras cancelación o saldo negativo por datos anómalos. **PRUEBAS:** pendiente, parcial, pagada y cancelada con/sin pagos; confirmar comportamiento de inconsistencias. |
| J. Seguridad | **CONFIRMADO EN CÓDIGO:** reglas HTTP permiten GET a ambos roles y reservan escritura a ADMIN; servicios de escritura no comprueban rol directamente. **CAMBIO REQUERIDO:** aislar lecturas históricas en lista, detalle y pagos y conservar el control HTTP. | **RIESGO:** un filtro en UI o sobre `createdBy` no asegura aislamiento; llamadas internas tienen distinto perímetro. **PRUEBAS:** ADMIN, OWNER propio/ajeno, anónimo, CSRF y pagos de deuda independiente. |

**RIESGO DE CONCURRENCIA:** `registerPayment` y `cancel` adquieren lock de deuda y luego Pochi cuando existe liquidación; `closeByAdmin` adquiere lock de cierre y luego Pochis ordenados. Cualquier nuevo bloqueo OWNER/cierre necesita un orden común y pruebas de interbloqueo, no solo una consulta de estado. Evidencia: `DriverDebtServiceImpl.validateDebtMovementUnlocked`, `WeeklyClosingServiceImpl.closeByAdmin`/`lockSnapshotPochis`.

## 7. Cambios necesarios en seguridad OWNER

**CONFIRMADO EN CÓDIGO:** `SecurityConfiguration.securityFilterChain` ya permite los GET de deudas y pagos a ADMIN/OWNER y reserva las escrituras de `/api/driver-debts/**` para ADMIN; conserva CSRF. `OwnerScope.ownerId` devuelve `null` para ADMIN y el ID del usuario para OWNER. Evidencia: [SecurityConfiguration.java](../../backend/src/main/java/com/administrapochi/configurations/SecurityConfiguration.java#L140), [OwnerScope.java](../../backend/src/main/java/com/administrapochi/services/OwnerScope.java).

**CAMBIO REQUERIDO:** cambiar el predicado de lista y la búsqueda de detalle a `debt.owner.id`; `findPayments` debe seguir llamando a la búsqueda visible. Una transferencia posterior de Pochi no debe cambiar la deuda ni exponer pagos al nuevo propietario. No se requiere asumir cambios de rutas HTTP para cumplirlo. Evidencia actual: `DriverDebtServiceImpl.findAll`/`findVisibleDebt`/`findPayments`, `DriverDebtRepository.findByIdAndSettlementPochiOwnerId`.

**RIESGO:** reportes y cierres tienen una política de visibilidad distinta, basada en Pochis de propiedad actual; cambiar solo los endpoints de deudas no garantiza acceso histórico coherente en reportes. Debe preservarse el aislamiento de información de otros módulos, sin abrir todo un cierre mixto al nuevo o antiguo propietario. Evidencia: `ReportReadRepository.findVisibleWeek`/`findVisibleHistory`, `ReportAccess.resolve`, `ReportsService.detail` y `OwnerScope.hasExclusiveClosingMetadata`.

## 8. Impacto en reportes financieros

### Situación actual y cambios

| Consulta o componente | Hallazgo / impacto |
|---|---|
| `ReportReadRepository.findPayments`, `findVisiblePayments` | **CONFIRMADO EN CÓDIGO:** filtran `p.paymentDate` por semana, pero excluyen `d.status <> CANCELLED` y exigen `JOIN d.settlement origin`. **CAMBIO REQUERIDO:** incluir pagos existentes aunque la deuda esté cancelada y asociarlos por OWNER histórico de deuda, no por propiedad actual del Pochi. |
| `sumPayments`, `sumVisiblePayments` | **CONFIRMADO EN CÓDIGO:** repiten el filtro de cancelada y origen obligatorio en totales de historial. **CAMBIO REQUERIDO:** misma semántica de inclusión y OWNER que en detalle; si solo se cambia detalle, historial y `pending-owner-close` diferirán. |
| `findNewDebts`, `findVisibleNewDebts` | **CONFIRMADO EN CÓDIGO:** usan fecha de deuda, excluyen canceladas por estado actual y exigen liquidación. **CAMBIO REQUERIDO:** incluir deudas independientes por OWNER; **REQUIERE DECISIÓN:** si una deuda creada y después cancelada debe seguir apareciendo en `newDriverDebts` de la semana original, ya que las decisiones de ingresos solo fijan el tratamiento de pagos. |
| `findUnresolvedPayments` | **CONFIRMADO EN CÓDIGO:** informa pagos sin origen o con múltiples OWNERs históricos del Pochi; también excluye deudas canceladas. `ReportsService.detail` genera advertencias solo para ADMIN. **CAMBIO REQUERIDO:** ajustar detección para el nuevo OWNER y evitar avisar como «sin propietario» un pago independiente con OWNER válido; no silenciar casos históricos aún no resueltos. |
| `ReportsService.detail`/`list` | **CONFIRMADO EN CÓDIGO:** detalle y resumen histórico se alimentan de consultas distintas; los candidatos de reporte OWNER se seleccionan por snapshots de Pochis actualmente propios. **CAMBIO REQUERIDO:** revisar ambas rutas y selección/autorización para que deudas y pagos del OWNER histórico puedan consultarse sin exponer movimientos de otros OWNERs. |
| `WeeklyReportAssembler.assemble`/`addOriginPochi` | **CONFIRMADO EN CÓDIGO:** agrupa y suma por Pochi, dereferencia `debt.settlement.pochi` y calcula total global sumando resúmenes por Pochi. **CAMBIO REQUERIDO:** tratar movimientos independientes en un ámbito explícito de OWNER, sin inventar Pochi; decidir forma de detalle/DTO y sumar exactamente una vez. Cambiar solo el `JOIN` provocaría acceso nulo o pérdida del movimiento. |
| `ReportsMapper.toDebt`/`toPayment`/`toOrigin` | **CONFIRMADO EN CÓDIGO:** `toOrigin(null)` devuelve `null`; el mapper ignora `balanceBeforePayment` y `balanceAfterPayment`. El ensamblador calcula `currentBalance` de deuda con suma de todos los pagos consultados, no un saldo congelado al fin de semana. **RIESGO:** no describir esos campos como saldos históricos de fecha de pago. |

Evidencia: [ReportReadRepository.java](../../backend/src/main/java/com/administrapochi/repositories/ReportReadRepository.java#L24), [ReportsService.java](../../backend/src/main/java/com/administrapochi/services/ReportsService.java#L61), [WeeklyReportAssembler.java](../../backend/src/main/java/com/administrapochi/services/WeeklyReportAssembler.java#L33), [ReportsMapper.java](../../backend/src/main/java/com/administrapochi/models/mappers/ReportsMapper.java#L46), [WeeklyReportResponse.java](../../backend/src/main/java/com/administrapochi/models/dtos/reports/WeeklyReportResponse.java).

### Fórmulas y atribución

**CONFIRMADO EN CÓDIGO:** `WeeklyReportAssembler.totals` calcula `grossReceived = acceptedSettlements + debtPaymentsReceived` y `totalToOwner = grossReceived - administrationCharges - expenses`; `newDriverDebts` se muestra separado y no se suma ni resta en esa fórmula. `ReportsService.historyEntry` aplica la misma composición de total a su resumen. No se recomienda alterar las fórmulas, sino corregir fuentes y particiones. Evidencia: [WeeklyReportAssembler.java](../../backend/src/main/java/com/administrapochi/services/WeeklyReportAssembler.java#L184), [ReportsService.java](../../backend/src/main/java/com/administrapochi/services/ReportsService.java#L163).

**RECOMENDACIÓN:** para cada pago, atribuir exactamente una vez al cierre cuyo OWNER coincide con el OWNER histórico de su deuda y cuya semana incluye `paymentDate`; conservar el Pochi de origen solo como dimensión informativa si existe. Deudas independientes deben aparecer en un conjunto separado de movimientos sin Pochi o equivalente explícito, y entrar una sola vez en el total general. No sumar simultáneamente el movimiento en ese conjunto y en un Pochi.

**REQUIERE DECISIÓN:** `WeeklyReportResponse` solo tiene listas de movimientos dentro de `PochiWeeklyReportResponse`; decidir cómo representar independientes y el contrato compatible con consumidores. **RIESGO:** OWNER sin Pochi no puede crear cierre con la lógica actual, y los reportes requieren un cierre existente; la relación OWNER por sí sola no garantiza un reporte semanal para ese caso. Evidencia: [WeeklyReportResponse.java](../../backend/src/main/java/com/administrapochi/models/dtos/reports/WeeklyReportResponse.java#L15), `WeeklyClosingServiceImpl.create`, `ReportsService.detail`.

**CONFIRMADO EN CÓDIGO:** `ORIGIN_SCOPE` prioriza snapshot de semana de trabajo de liquidación cuando identifica un solo OWNER; sin snapshot usa el propietario actual. En consultas visibles además se exige propietario actual del Pochi. **RIESGO:** después de transferencia cambian visibilidad y potencialmente atribución; aplicar nuevo OWNER histórico puede corregir atribución, pero cambiará salidas históricas frente al comportamiento actual. Evidencia: `ReportReadRepository.ORIGIN_OWNERS`/`ORIGIN_SCOPE` y consultas `findVisible*`.

**PRUEBAS NECESARIAS:** pagos de deudas canceladas en diferentes semanas, independencia, transferencia, suma exactamente una vez, igualdad entre resumen general y desglose más independientes, detalle frente a historial, aislamiento OWNER, `origin=null`, ausencia de pago adicional al cancelar y análisis de semántica histórica de `newDriverDebts`.

## 9. Impacto en Weekly Closing

**CONFIRMADO EN CÓDIGO:** `DriverDebtServiceImpl.create` y `validateDebtMovementUnlocked` bloquean el Pochi de liquidación y llaman `WeeklyClosingMovementLockPolicy.validateUnlocked`. La consulta `existsProtectedMovementForPochiAndDate` verifica snapshots con fecha inclusiva y estado `ADMIN_CLOSED` u `OWNER_CLOSED`. Se usa `debtDate` para alta y cancelación, `paymentDate` para pago. Sin liquidación el método retorna sin validación. Evidencia: [DriverDebtServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/DriverDebtServiceImpl.java), [WeeklyClosingMovementLockPolicy.java](../../backend/src/main/java/com/administrapochi/services/WeeklyClosingMovementLockPolicy.java), [WeeklyClosingRepository.java](../../backend/src/main/java/com/administrapochi/repositories/WeeklyClosingRepository.java#L41).

**CONFIRMADO EN CÓDIGO:** `closeByAdmin` bloquea primero la fila de cierre y después Pochis del snapshot; existe prueba PostgreSQL condicionada que cubre movimiento/cierre en ambos órdenes y pago en semana abierta posterior. La cancelación parcial hoy se rechaza por el historial de pagos, además de la validación previa de cierre. Evidencia: `WeeklyClosingServiceImpl.closeByAdmin`/`lockSnapshotPochis`, [WeeklyClosingConcurrencyPostgresTest.java](../../backend/src/test/java/com/administrapochi/services/WeeklyClosingConcurrencyPostgresTest.java#L135).

**CAMBIO REQUERIDO:** la identidad OWNER hace posible localizar una semana del propietario para una deuda independiente, pero no la bloquea automáticamente ni proporciona coordinación con el cierre. Para garantizar que un movimiento y el cierre no se crucen hace falta un protocolo compartido de serialización; una mera consulta «está cerrado» tiene carrera. Un cierre inexistente tampoco ofrece una fila que bloquear. No se modifica Weekly Closing en esta fase.

**REQUIERE DECISIÓN:**

1. ¿Se bloquean alta, pago y cancelación de deudas independientes por OWNER y fecha aunque no exista Pochi? ¿Qué pasa si no existe cierre para esa semana?
2. ¿La cancelación se controla por `debtDate`, fecha efectiva de cancelación u otra fecha? El contrato actual no recibe fecha de cancelación financiera, solo registra `cancelledAt`.
3. ¿Debe poder cancelarse una deuda parcial originada en semana cerrada sin reabrirla, si no se alteran ingresos? Si sí, ¿cómo evitar que `newDriverDebts` histórico cambie por el estado actual?
4. Después de una transferencia, ¿se protege por cierre del OWNER histórico, por snapshot de Pochi, por ambos o por otra regla?

**RIESGO:** los reportes se calculan de datos vivos, no se identificó un snapshot monetario congelado. Permitir un nuevo pago retroactivo en semana cerrada o filtrar pagos por estado actual puede alterar ingresos históricos; incluso sin cambiar pagos, cancelar actualmente haría desaparecer `newDriverDebts`. **PRUEBAS NECESARIAS:** cierre primero/movimiento primero para independiente y vinculada, pago en semana abierta posterior, cancelación parcial, transferencia, inexistencia de cierre y bloqueo sin deadlocks.

## 10. Integración con liquidaciones

**CONFIRMADO EN CÓDIGO:** `SettlementResponse` entrega `id`, `driverId`, `pochiId`, `workDate`, `expectedAmount`, `acceptedAmount`; no entrega OWNER. `PochiResponse.ownerId` se obtiene consultando el Pochi y representa su relación actual, no necesariamente la histórica. Evidencia: [SettlementResponse.java](../../backend/src/main/java/com/administrapochi/models/dtos/settlements/SettlementResponse.java), [PochiResponse.java](../../backend/src/main/java/com/administrapochi/models/dtos/pochis/PochiResponse.java), [PochiServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/PochiServiceImpl.java#L45).

**RECOMENDACIÓN:** el frontend puede detectar `acceptedAmount < expectedAmount` con los datos actuales y ofrecer navegación opcional al formulario, precargando `settlementId`, `driverId` y, si se decide, diferencia editable. `SettlementForm` y `SettlementDetailPage` muestran los importes; la sugerencia no debe ejecutar un POST ni modificar liquidación. Evidencia: [SettlementDetailPage.tsx](../../frontend/src/features/settlements/pages/SettlementDetailPage.tsx), [settlementMoney.ts](../../frontend/src/features/settlements/utils/settlementMoney.ts), [settlement.types.ts](../../frontend/src/features/settlements/types/settlement.types.ts).

**REQUIERE DECISIÓN:** cómo presentar/determinar OWNER histórico. Con el contrato actual se puede precargar OWNER **actual** desde Pochi, pero no demostrar que sea el correspondiente a una operación anterior. Si la política permite resolverlo en servidor con evidencia existente, no es necesariamente preciso crear otro endpoint; si no hay evidencia suficiente, un endpoint por sí solo tampoco resolvería la ambigüedad. El request y el servicio de deuda sí requieren cambio para el OWNER obligatorio.

**CONFIRMADO EN CÓDIGO:** `readCreationContext` solo admite Pochi y fecha, y `safeReturnTo` restringe rutas de retorno; no existe contexto de deuda o liquidación en ese helper. Evidencia: [navigationContext.ts](../../frontend/src/lib/navigationContext.ts). **PRUEBAS NECESARIAS:** ADMIN con diferencia negativa/igual/positiva, confirmación opcional, edición de monto, ausencia de POST automático, preselección correcta, OWNER no autorizado y OWNER histórico ambiguo.

## 11. Estrategia para datos históricos

**NO VERIFICADO:** cantidad y distribución de deudas reales, existencia de respaldos, historial externo y coincidencia del esquema desplegado. No se han ejecutado consultas de datos. No se puede afirmar que haya registros problemáticos; sí que el esquema admite casos cuya atribución no está determinada.

**RECOMENDACIÓN — secuencia controlada, sin ejecutar en esta fase:**

1. Inventariar esquema real y obtener respaldo verificable; comparar versión de aplicación y SQL antes de cualquier intervención.
2. Clasificar deudas: con liquidación y evidencia histórica inequívoca; sin liquidación; snapshots con propietarios contradictorios; sin snapshot; conductor distinto del de liquidación; y relaciones a usuarios con rol/estado discutible. Separar también deudas con pagos.
3. Usar OWNER de snapshot solo cuando la evidencia y la política aprobada lo respalden; un único snapshot no demuestra necesariamente la propiedad exacta en ausencia de reglas de vigencia. El OWNER actual del Pochi puede ser candidato, **no prueba histórica**. `createdBy` no es evidencia de propiedad. Evidencia: `ReportReadRepository.ORIGIN_SCOPE`, `PochiServiceImpl.update`, `DriverDebt.createdBy`.
4. Resolver casos ambiguos mediante revisión y asignación explícita autorizada, registrando procedencia; no asignar ADMIN, un OWNER por defecto ni deducirlo de un conductor. No eliminar registros ni pagos.
5. Incorporar relación de forma temporalmente nullable, poblar únicamente asociaciones aprobadas, comprobar conteos/FKs/rol y conciliación de deuda y pagos antes/después; solo después exigir `NOT NULL` y desplegar el contrato obligatorio de forma coordinada. Conservar evidencia de revisión y procedimiento de recuperación.
6. Mientras existan registros no resueltos, **RIESGO:** un `NOT NULL` prematuro fallará o incentivará atribuciones inventadas; una compatibilidad temporal debe evitar fuga de datos y reportar explícitamente exclusiones. **REQUIERE DECISIÓN:** ventana operativa, criterio de acceso y responsable de resolución. No se propone ni ejecuta script SQL.

## 12. Pruebas necesarias

**CONFIRMADO EN CÓDIGO:** existen pruebas unitarias de servicio y mapper, seguridad/alcance en integración, reportes con repositorio simulado y concurrencia PostgreSQL condicionada. Referencias: [DriverDebtServiceImplTest.java](../../backend/src/test/java/com/administrapochi/services/DriverDebtServiceImplTest.java), [DriverDebtMapperTest.java](../../backend/src/test/java/com/administrapochi/mappers/DriverDebtMapperTest.java), [OwnerScopeIntegrationTest.java](../../backend/src/test/java/com/administrapochi/controllers/OwnerScopeIntegrationTest.java), [BusinessRoleSecurityTest.java](../../backend/src/test/java/com/administrapochi/controllers/BusinessRoleSecurityTest.java), [ReportsServiceTest.java](../../backend/src/test/java/com/administrapochi/services/ReportsServiceTest.java), [WeeklyClosingConcurrencyPostgresTest.java](../../backend/src/test/java/com/administrapochi/services/WeeklyClosingConcurrencyPostgresTest.java).

**CAMBIO REQUERIDO — actualizar pruebas existentes:**

- `DriverDebtServiceImplTest.cancellationRequiresReasonAndNoPaymentHistory` y `rejectsCancellationAfterAnyPaymentRecord`: ajustar la expectativa anterior para parcial, conservar rechazo a pagada/cancelada y comprobar respuesta con suma real.
- `OwnerScopeIntegrationTest.ownerQueriesAndReportTotalsFollowCurrentPochiOwnership` y `specialFinancialRulesDoNotInferOwnershipFromActors`: actualizar expectativas de deuda por OWNER histórico, sin cambiar accidentalmente la política de otros recursos.
- `ReportsServiceTest.aggregatesHistoricalRecordsAndShowsTheirTraceabilityWithoutCountingTwice`: adaptar representación y reconciliación de agregados sin duplicar; sus mocks no verifican JPQL real.
- `DriverDebtMapperTest` y fixtures de deuda: agregar OWNER y ambos saldos. Ajustar fixtures SQL de `WeeklyClosingConcurrencyPostgresTest` al nuevo esquema y conservar las carreras existentes.

**PRUEBAS NECESARIAS — nuevas o ampliadas:**

1. Alta con OWNER válido/ausente/inexistente/no OWNER; independiente y vinculada; conductor y OWNER iguales/distintos; transferencia y evidencia ambigua.
2. Lista, detalle y pagos propios/ajenos para dos OWNER, ADMIN y anónimo; independiente y transferencia del Pochi; intentos de escritura OWNER y CSRF.
3. Pagos parciales, total, sobrepago; cancelación parcial con motivo, importes y auditoría intactos; saldo matemático/cobrable; rechazo de pago posterior y de `PAID`/`CANCELLED`.
4. Consulta real sobre PostgreSQL de detalle e historial de reportes: pago de deuda cancelada en su `paymentDate`, semanas múltiples, independiente, OWNER histórico, sin duplicados por asociaciones, ningún ingreso nuevo por cancelar, reconciliación de total y desglose; evitar depender solo de mocks.
5. Carreras pago/pago, pago/cancelación en ambos órdenes, movimiento/cierre con y sin Pochi y alta/transferencia; evaluar lock order, sobrepago y ausencia de deadlock.
6. Ensayo controlado sobre copia sintética de datos históricos: sin OWNER determinable, múltiples snapshots, rol inválido, deuda sin liquidación, discrepancia de conductor, conciliación de conteos y pagos y falla segura antes de obligatoriedad.
7. Sugerencia frontend solo ADMIN, únicamente déficit, editable y con confirmación; sin creación automática, navegación y manejo de OWNER sin evidencia.

**NO VERIFICADO:** ejecución, resultado o cobertura real de pruebas. No se ejecutaron.

## 13. Riesgos y dependencias

| Riesgo | Evidencia / consecuencia |
|---|---|
| Atribución histórica desconocida | `Settlement` no captura OWNER; `Pochi.owner` cambia. Asignar propietario actual a toda deuda histórica puede trasladar deuda e ingresos a otra persona. Evidencia: `Settlement`, `PochiServiceImpl.update`. |
| Cierre sin Pochi | `WeeklyClosingServiceImpl.create` exige al menos un Pochi; `WeeklyReportAssembler` agrupa por Pochi. Un OWNER válido no basta para tener reporte o serialización de independientes. |
| Acceso a reportes tras transferencia | `findVisibleWeek`/`findVisibleHistory` seleccionan por propietario actual; cambiar solo el predicado del pago no asegura que OWNER histórico alcance el cierre ni evita exponer información ajena. |
| Reescritura de historia visible | `findNewDebts` excluye estado actual cancelado; `sumPaidByDebt` no corta por fecha de semana; reportes son reconstruidos. Debe decidirse qué campos son históricos y cuáles actuales. |
| Doble conteo | Detalle agrupa por Pochi y el global suma esos grupos; añadir independientes o unir asociaciones sin partición única puede duplicar importes. Verificación requiere pruebas con consultas reales. |
| Carrera de cierre | La protección actual usa Pochi como lock compartido; un simple chequeo por OWNER sin protocolo de cierre/ausencia de fila no serializa. El orden de locks debe ser consistente. |
| Compatibilidad | Nuevo OWNER obligatorio y nueva representación de reportes cambian contratos; coordinar clientes y esquema. `remainingAmount` existente no debe reinterpretarse como cobrable. |
| Despliegue de datos | `NOT NULL` sin resolver históricos detiene el despliegue; default inventado compromete propiedad e ingresos. No se conocen datos desplegados. |
| Duplicados y reintentos | No se encontró idempotencia de creación/pago; un lock y validación de saldo no distinguen todo reintento de un pago legítimo. Evidencia: `DriverDebtServiceImpl.create`/`registerPayment`. |

## 14. Decisiones técnicas pendientes

1. **REQUIERE DECISIÓN:** fuente autoritativa del OWNER de liquidación: snapshot de semana de trabajo, evidencia externa u otra regla, incluyendo falta de snapshot y transferencias. ¿Se permite OWNER actual como fallback solo tras aprobación?
2. **REQUIERE DECISIÓN:** forma de resolver y auditar datos históricos sin evidencia; política temporal de acceso y condición para exigir `NOT NULL`.
3. **REQUIERE DECISIÓN:** `ownerId` explícito o derivado en alta vinculada; obligatoriedad, validación de rol/actividad y tratamiento de OWNER cuyo rol cambie o sea desactivado.
4. **REQUIERE DECISIÓN:** semántica y sincronización de cierre para independientes y cancelaciones, fecha efectiva, ausencia de cierre y cruces con transferencias.
5. **REQUIERE DECISIÓN:** representación de movimientos sin Pochi en `WeeklyReportResponse`, compatibilidad de clientes y reporte de OWNER sin cierre o sin Pochi.
6. **REQUIERE DECISIÓN:** visibilidad de reportes históricos de deuda por OWNER sin revelar movimientos/metadata de otros propietarios de un cierre compartido.
7. **REQUIERE DECISIÓN:** tratamiento histórico de `newDriverDebts` al cancelar, significado temporal de saldos en reportes y si se requieren cambios al DTO de reporte.
8. **REQUIERE DECISIÓN:** nombre y ubicación del saldo cobrable calculado; necesidad de filtro ADMIN por OWNER e idempotencia de solicitudes.

## 15. Propuesta de implementación por bloques

**RECOMENDACIÓN, pendiente de aprobación; no es manifiesto ni ejecución:**

1. **Acordar semántica y preparar datos:** resolver las decisiones de OWNER, reportes y cierres; inventariar datos reales de forma autorizada y diseñar reconciliación/recuperación. Bloquea la obligatoriedad fiable.
2. **Incorporar OWNER histórico:** relación, validaciones de creación y plan de carga histórica controlado; no imponer obligatoriedad antes de resolver registros. Coordinar versión de clientes y BD.
3. **Ajustar servicios y seguridad:** coincidencia conductor/OWNER, alcance histórico de consultas y pagos, cancelación parcial, preservación de pagos y saldo cobrable. Mantener locks y verificar protocolo acordado para cierres.
4. **Ajustar reportes y cerrar brechas de concurrencia:** detalle e historial, independientes, pagos cancelados, autorización y reconciliación por OWNER/semana. Coordinar con el bloque anterior para no liberar una cancelación parcial que haga desaparecer ingresos; la protección de cierres independientes depende de la decisión y puede requerir cambios coordinados en cierre.
5. **Integrar experiencia frontend:** formulario compartido y sugerencia opcional desde liquidación, según contratos y OWNER acordados; sin creación automática ni edición/eliminación/reversión.
6. **Validar antes de liberar:** pruebas financieras, aislamiento, migración sobre datos sintéticos, PostgreSQL y concurrencia; revisar conciliación y compatibilidad. Ninguna prueba se ejecutó en esta inspección.
