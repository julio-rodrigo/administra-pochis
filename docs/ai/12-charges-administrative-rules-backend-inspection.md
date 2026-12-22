# Incremento 12 — Inspección Backend: Administrative Charges & Administrative Rules

**Alcance:** inspección de solo lectura de código del backend, sus pruebas y esquema declarativo disponible en el repositorio. No se modificó código ni se ejecutaron pruebas o migraciones. No se consultó una base de datos operativa.

**Terminología:** el código denomina al cobro `AdministrationCharge` y a sus reglas `AdministrationFeeRule`. En este informe se usa Pochi/pochi; no se usa terminología de vehículos.

## 1. Resumen ejecutivo

- **IMPLEMENTADO — Cobros:** existe un flujo REST para crear y consultar cobros administrativos. La creación es una operación explícita, ligada a un pochi, una fecha, sus asignaciones y una o más liquidaciones (`Settlement`).
- **IMPLEMENTADO — Importe:** la regla aplicable sugiere un importe por uno o dos turnos. El solicitante puede proporcionar un importe distinto si incluye una nota no vacía. Se conservan en el cobro tanto el importe sugerido como el registrado.
- **IMPLEMENTADO — Reglas:** `AdministrationFeeRule` permite reglas globales y específicas por Pochi, vigencia inclusiva, importes por uno o dos turnos, actualización y desactivación.
- **PARCIAL — Acceso:** ADMIN puede usar las operaciones existentes. OWNER puede consultar cobros propios; no puede crearlos ni administrar reglas. La API de reglas está limitada a ADMIN.
- **IMPLEMENTADO — Protección financiera:** no se crea un cobro si ya hay uno para el mismo Pochi/fecha, si no hay asignaciones con Settlement, si la fecha está bloqueada por cierre semanal o si existe un Pochi Daily Status que impide la operación. Un Settlement ya asociado queda protegido contra actualización y eliminación.
- **NO IMPLEMENTADO — Mantenimiento de cobros:** no hay endpoint ni operación de servicio para editar o cancelar/eliminar un cobro.
- **PARCIAL — Historia de reglas:** el cobro conserva valores financieros y el ID de la regla aplicada; la regla se puede actualizar en el mismo registro, por lo que sus datos originales no quedan versionados como una copia inmutable.
- **IMPLEMENTADO — Reporte semanal:** los cobros aparecen por fecha del cobro en el reporte y se restan junto con los gastos del total a entregar al propietario. No son movimientos de deuda ni se suman al Settlement.
- **REQUIERE DECISIÓN FUNCIONAL:** si un cobro debe poder cancelarse/ajustarse después del registro, qué debe ocurrir con cobros de fechas cerradas reabiertas, y qué información de la regla aplicada debe conservarse históricamente.

## 2. Componentes existentes

| Componente | Ubicación | Responsabilidad y relaciones |
|---|---|---|
| `AdministrationCharge` | `backend/src/main/java/com/administrapochi/models/entities/AdministrationCharge.java` | Entidad `administration_charges`. Relaciona un `Pochi`, una `AdministrationFeeRule` y el usuario creador; conserva fecha, turnos, importe sugerido, importe registrado, nota y fecha de creación. Tiene colección de vínculos a Settlement. |
| `AdministrationChargeSettlement`, `AdministrationChargeSettlementId` | `backend/src/main/java/com/administrapochi/models/entities/AdministrationChargeSettlement.java`, `AdministrationChargeSettlementId.java` | Entidad puente `administration_charge_settlements`, clave compuesta cobro/Settlement. Permite vincular un cobro a los Settlement asociados a sus asignaciones. |
| `AdministrationChargeRepository` | `backend/src/main/java/com/administrapochi/repositories/AdministrationChargeRepository.java` | Busca existencia por Pochi/fecha, cobros por ID con datos relacionados y páginas filtradas; soporta especificaciones. Proporciona búsqueda por propietario actual del Pochi. |
| `AdministrationChargeSettlementRepository` | `backend/src/main/java/com/administrapochi/repositories/AdministrationChargeSettlementRepository.java` | Comprueba Settlement y asignaciones ya vinculados a un cobro y carga los Settlement asociados. |
| `AdministrationChargeService`, `AdministrationChargeServiceImpl` | `backend/src/main/java/com/administrapochi/services/AdministrationChargeService.java`, `AdministrationChargeServiceImpl.java` | Crea y consulta cobros; valida asignaciones, turnos, estados diarios, cierre, importe y asociación financiera. Obtiene el usuario creador autenticado. |
| `AdministrationChargeController` | `backend/src/main/java/com/administrapochi/controllers/AdministrationChargeController.java` | Publica POST de creación y GET por ID/listado paginado. |
| DTOs de cobro | `backend/src/main/java/com/administrapochi/models/dtos/administrationcharges/AdministrationChargeCreateRequest.java`, `AdministrationChargeResponse.java`, `AdministrationChargeSettlementSummary.java` | Request acepta Pochi, fecha, importe opcional y nota opcional. Response incluye importes, regla, creador y resumen de Settlement relacionados. |
| `AdministrationChargeMapper` | `backend/src/main/java/com/administrapochi/models/mappers/AdministrationChargeMapper.java` | Convierte cobro y vínculos a response; deriva `adjusted` comparando importe registrado y sugerido. |
| `AdministrationFeeRule` | `backend/src/main/java/com/administrapochi/models/entities/AdministrationFeeRule.java` | Entidad `administration_fee_rules`. `pochi == null` representa regla global; almacena importes, rango de vigencia, activa y timestamps. |
| `AdministrationFeeRuleRepository` | `backend/src/main/java/com/administrapochi/repositories/AdministrationFeeRuleRepository.java` | Consulta reglas aplicables globales o por Pochi y detecta traslapes por ámbito. |
| `AdministrationFeeRuleService`, `AdministrationFeeRuleServiceImpl` | `backend/src/main/java/com/administrapochi/services/AdministrationFeeRuleService.java`, `AdministrationFeeRuleServiceImpl.java` | Crea, actualiza, consulta, resuelve y desactiva reglas; valida montos, fechas y traslapes. |
| `AdministrationFeeRuleController` | `backend/src/main/java/com/administrapochi/controllers/AdministrationFeeRuleController.java` | Publica POST/PUT/GET y PATCH de desactivación de reglas. |
| DTOs y mapper de regla | `backend/src/main/java/com/administrapochi/models/dtos/administrationfeerules/AdministrationFeeRuleCreateRequest.java`, `AdministrationFeeRuleUpdateRequest.java`, `AdministrationFeeRuleResponse.java`, `models/mappers/AdministrationFeeRuleMapper.java` | Definen parámetros de alta/cambio y representación de regla; la actualización conserva el ámbito Pochi/global existente. |
| Políticas y excepciones relacionadas | `backend/src/main/java/com/administrapochi/services/WeeklyClosingMovementLockPolicy.java`, `PochiDailyStatusPolicy.java`; `exceptions/ApiExceptionHandler.java` | Protegen movimientos en semanas cerradas y validan bloqueos de operación diaria; traducen excepciones de cobro/regla a respuestas HTTP. |
| Reportes | `backend/src/main/java/com/administrapochi/services/ReportsService.java`, `WeeklyReportAssembler.java`, `repositories/ReportReadRepository.java`, `models/mappers/ReportsMapper.java`, `models/dtos/reports/WeeklyReportResponse.java` | Leen cobros por Pochi y fecha, los presentan en el detalle diario y los incluyen en los totales del reporte semanal. |

No se encontró una entidad o servicio separado denominado `AdministrativeRule`; la entidad de reglas de cobro se llama `AdministrationFeeRule`.

## 3. Contratos REST

Las rutas no tienen anotaciones de autorización en los controllers. El control de rol efectivo procede de `SecurityConfiguration.securityFilterChain`; por ello, el rol indicado abajo describe la configuración vigente, no una política del controller.

### Cobros

Base: `/api/administration-charges`

| Método y ruta | Rol | Request → Response | Validaciones y errores | Operación financiera |
|---|---|---|---|---|
| `POST /api/administration-charges` | ADMIN | `AdministrationChargeCreateRequest` → `AdministrationChargeResponse` (`201`) | Bean Validation: `pochiId` positivo, `chargeDate` requerido, `amount` positivo y hasta 8 enteros/2 decimales, nota de hasta 500 caracteres. Servicio: Pochi inexistente 404; importe/turnos/nota/regla inválidos 400; cobro diario duplicado, Settlement asociado, Pochi Daily Status o cierre semanal en conflicto 409; regla inexistente/aplicable 404. | Crea un registro inmutable por API con importe calculado o ajuste documentado y vínculos a Settlement. |
| `GET /api/administration-charges/{id}` | ADMIN y OWNER | Sin request DTO; `AdministrationChargeResponse` (`200`) | Cobro no encontrado o fuera del ámbito del OWNER: 404. | Solo consulta. |
| `GET /api/administration-charges` | ADMIN y OWNER | Filtros opcionales `pochiId`, `chargeDate`, `chargeDateFrom`, `chargeDateTo`, `createdById`, `adjusted`; `Pageable` → `Page<AdministrationChargeResponse>` (`200`) | Filtros con ID no positivo, rango invertido o fecha puntual combinada con rango: 400. | Solo consulta. OWNER recibe cobros de Pochis bajo su propiedad actual. |

Orden por defecto: `chargeDate DESC`, tamaño de página 20. La validación también rechaza filtros de fechas contradictorios.

### Reglas (`AdministrationFeeRule`)

Base: `/api/administration-fee-rules`. Todas las rutas son solo ADMIN.

| Método y ruta | Request → Response | Validaciones y errores | Efecto |
|---|---|---|---|
| `POST /api/administration-fee-rules` | `AdministrationFeeRuleCreateRequest` → `AdministrationFeeRuleResponse` (`201`) | `oneShiftAmount`, `twoShiftsAmount` y `validFrom` requeridos; importes ≥ 0 con hasta 8 enteros/2 decimales; valida `validTo >= validFrom`, Pochi existente y traslape. Validación: 400; Pochi inexistente: 404; traslape: 409. | Crea regla global si `pochiId` es null, específica si se informa; `active` por defecto true. |
| `PUT /api/administration-fee-rules/{id}` | `AdministrationFeeRuleUpdateRequest` → `AdministrationFeeRuleResponse` (`200`) | Ambos importes, `validFrom` y `active` requeridos; las demás validaciones incluyen rango, relación de importes y traslape. Error: 400/404/409. | Actualiza en sitio importes, rango y estado; no cambia el ámbito Pochi/global. |
| `GET /api/administration-fee-rules/{id}` | Sin DTO → `AdministrationFeeRuleResponse` (`200`) | Regla inexistente: 404. | Solo consulta. |
| `GET /api/administration-fee-rules` | Query params opcionales `pochiId`, `global`, `active`, `validOn` → lista de `AdministrationFeeRuleResponse` (`200`) | `pochiId` no positivo o combinación `global=true` y `pochiId`: 400. | Solo consulta; ordena por vigencia descendente e ID ascendente. |
| `GET /api/administration-fee-rules/applicable?pochiId=…&date=…` | Sin body → `AdministrationFeeRuleResponse` (`200`) | Parámetros requeridos/inválidos: 400; Pochi o regla aplicable inexistente: 404; varias reglas aplicables del mismo ámbito: 409. | Resuelve sin crear cobro. |
| `PATCH /api/administration-fee-rules/{id}/deactivate` | Sin body → `AdministrationFeeRuleResponse` (`200`) | Regla inexistente: 404. | Marca `active=false`; operación idempotente. |

No existe DELETE de reglas. La regla también puede desactivarse mediante `PUT` estableciendo `active=false`.

### Errores HTTP transversales observados

`ApiExceptionHandler` traduce `InvalidAdministrationChargeException` y `InvalidAdministrationFeeRuleException` a 400; excepciones de cobro/regla no encontrado y ausencia de regla aplicable a 404; conflictos de cobro/regla traslapada y bloqueos semanales a 409. Spring Security responde 401 para no autenticado y 403 para rol no autorizado. Los errores de Bean Validation incluyen un mapa `errors` por campo.

## 4. Modelo de datos

- `administration_charges` tiene referencias no nulas a `pochi_id`, `administration_fee_rule_id` y `created_by`, además de `charge_date`, `shift_count`, `suggested_amount`, `amount`, `note` y `created_at` (`AdministrationCharge`).
- Pochi, regla, cantidades, fecha y creador están marcados `updatable=false` en la entidad. La clase sí genera setters, pero el servicio/API no ofrece actualización del cobro.
- `administration_charge_settlements` usa clave compuesta cobro/Settlement y referencias obligatorias a ambos registros (`AdministrationChargeSettlement` e ID embebido).
- La regla tiene Pochi nullable, importes por uno/dos turnos, `validFrom`, `validTo` nullable, `active`, `createdAt` y `updatedAt` (`AdministrationFeeRule`).
- El cobro preserva su propio importe sugerido y registrado, pero la referencia a la regla es una FK al registro vivo: no se copian al cobro el rango ni los importes originales de la regla.
- No existe un campo de estado, cancelación, fecha de cancelación o motivo de cancelación en `AdministrationCharge`.

**Evidencia de esquema disponible:** se revisaron las entidades JPA, `backend/src/test/resources/h2-init.sql` y los recursos de backend. El SQL de pruebas solo declara `persistent_logins`; no contiene DDL de cobros/reglas. No se encontraron migraciones Flyway/Liquibase ni esquema SQL de producción en esos recursos; `application-example.properties` establece `spring.jpa.hibernate.ddl-auto=validate`. Por tanto, no es posible confirmar desde este repositorio las restricciones DDL reales ni el estado de una base desplegada. No se hizo conexión ni consulta a una base operativa.

## 5. Reglas financieras

### Creación y cálculo

`AdministrationChargeServiceImpl.create` solo crea cobros mediante la invocación explícita de POST; no se observó proceso programado/evento automático de creación. El flujo:

1. Rechaza un cobro existente con el mismo `pochiId` y `chargeDate`.
2. Bloquea el Pochi para operación concurrente con `PochiDailyStatusPolicy.lockPochi`, valida que la fecha no esté protegida por cierre semanal y valida que no exista estado diario que impida operación financiera.
3. Obtiene las asignaciones del mismo Pochi y fecha. Debe haber una o dos, con turnos distintos; dos turnos requieren MORNING y AFTERNOON.
4. Cada asignación debe tener Settlement y ningún Settlement puede estar ya asociado a otro cobro.
5. Resuelve la regla por Pochi y `chargeDate`. Una asignación produce `oneShiftAmount`; dos producen `twoShiftsAmount`.
6. El importe sugerido debe ser positivo para poder crear cobro. Si el request omite `amount`, se usa ese importe; si lo especifica, debe ser positivo y su diferencia respecto del sugerido requiere nota no vacía. La nota se recorta y se limita a 500 caracteres.
7. Guarda el cobro y después sus vínculos en la misma transacción; un error de integridad en esos guardados se traduce a conflicto 409.

Las reglas aceptan importes cero, pero un cobro no, así que una regla aplicable con cero en el tramo correspondiente no permite completar el cobro. No se valida que un importe ajustado esté limitado por el importe sugerido; la única condición adicional es documentar el ajuste con nota.

### Fechas, estados, edición e historia

- `chargeDate` es la fecha operativa/financiera del cobro; selecciona regla y asignaciones, gobierna bloqueo semanal y determina la semana del reporte.
- `createdAt` es timestamp técnico de creación. No se identificó una fecha de liquidación separada en el cobro.
- El único indicador derivado es `adjusted = amount != suggestedAmount`. No hay estados persistidos.
- No se permite editar, cancelar o borrar el cobro por REST/servicio. El registro tampoco contiene flujo de reversa.
- El cobro conserva los importes finalmente usados aunque la regla se modifique después; sin embargo, sus detalles históricos de configuración no se congelan íntegramente (ver sección 6).

## 6. Administrative Rules

### Parámetros y vigencia

`AdministrationFeeRule` define:

- ámbito: `pochiId` nullable (global si es null, específica si refiere a un Pochi);
- `oneShiftAmount` y `twoShiftsAmount`, ambos no negativos y con dos turnos mayor o igual que uno;
- `validFrom` requerido y `validTo` opcional, inclusivos en ambos extremos;
- `active`, por defecto true, y timestamps de creación/actualización.

`AdministrationFeeRuleRepository.findApplicableForPochi` y `findApplicableGlobalRule` consultan solo reglas activas y con `validFrom <= date <= validTo` (o sin `validTo`). `AdministrationFeeRuleServiceImpl.resolveApplicableRuleEntity` busca primero la regla específica; si no hay una aplicable, recurre a la global. Si hay más de una aplicable en el ámbito consultado, responde con conflicto; no elige simplemente la más reciente.

### Traslapes, cambios y efectos en cobros previos

- Al crear/actualizar, `validateNoOverlap` prohíbe rangos superpuestos dentro del mismo ámbito (misma regla global o mismo Pochi). Un traslape entre una regla global y una específica se permite; la específica prevalece.
- Las consultas de traslape del repositorio no filtran por `active`. Por lo tanto, también una regla desactivada participa en el bloqueo de nuevos rangos superpuestos del mismo ámbito.
- La regla se puede actualizar en sitio, incluidos sus valores y vigencia. Se puede desactivar; al desactivar una específica, la resolución puede caer a la regla global.
- No hay evidencia de que actualizar/desactivar una regla modifique los importes ya guardados en `AdministrationCharge`. Tampoco se versionan los valores y vigencia originales de la regla: el cobro referencia el ID y mantiene `suggestedAmount`/`amount`, pero el response no devuelve un snapshot de parámetros de regla.
- Las reglas específicas se vinculan al ID de Pochi, no a su OWNER. La propiedad del Pochi no forma parte del criterio de resolución.

## 7. Relaciones con otros módulos

### Pochis y OWNER

- La asociación de cobro con Pochi es directa y obligatoria.
- El OWNER se obtiene indirectamente de `charge.pochi.owner`; `OwnerScope.ownedPochi` aplica la propiedad actual del Pochi en las consultas de cobros.
- `OwnerScopeIntegrationTest.operationalResourcesAndCountsUseCurrentOwnershipAtQueryTime` verifica que, al cambiar el propietario de un Pochi, los cobros pasan a ser visibles para el nuevo OWNER y dejan de aparecer para el anterior.
- No se almacena propietario histórico ni snapshot del OWNER en `AdministrationCharge`. Un cambio de OWNER, por tanto, cambia el ámbito de consulta de los cobros asociados al Pochi.

### Settlements y asignaciones

- Un cobro está relacionado con uno o dos Settlement vía `AdministrationChargeSettlement`; son los Settlement asociados con las asignaciones del día del cobro.
- `SettlementServiceImpl.update` y `delete` rechazan cambios si el Settlement está vinculado a un cobro (`validateNotCharged`).
- `SettlementPochiAssignmentReferencePolicy.isReferenced` considera el Settlement asociado a un cobro y bloquea la edición/borrado de la asignación referenciada.
- El importe del cobro no altera `Settlement.expectedAmount` ni `acceptedAmount`; reportes mantienen Settlement y cobro como partidas separadas.

### Weekly Closing y Reopen

- `AdministrationChargeServiceImpl.create` invoca `WeeklyClosingMovementLockPolicy.validateUnlocked` para el Pochi y `chargeDate`. La política protege movimientos en estados `ADMIN_CLOSED` y `OWNER_CLOSED`.
- `WeeklyClosingServiceImpl.reopen` solo reabre un cierre `ADMIN_CLOSED`, registra razón/auditoría y cambia el estado a `OPEN`. La política dejaría de considerarlo bloqueado mientras esté abierto.
- Reopen no modifica ni elimina cobros ya existentes. Como no hay edición/cancelación del cobro y la regla de unicidad diaria permanece, reabrir no equivale a revertir un cargo.
- Hay una prueba de rechazo de creación cuando el mock de política bloquea la fecha; no se identificó una prueba de integración que pruebe el ciclo cobro → cierre → reopen → intento de movimiento.

### Reports

- `ReportReadRepository.findCharges` filtra por Pochi del snapshot del cierre y `chargeDate BETWEEN weekStart AND weekEnd`.
- `WeeklyReportAssembler` muestra un cobro diario; incluye la suma de importes de cobros en `administrationCharges`. El resumen calcula `grossReceived = acceptedSettlements + debtPaymentsReceived` y `totalToOwner = grossReceived - administrationCharges - expenses`; no agrega el importe del cobro al bruto del Settlement.
- Se usa `chargeDate`, no `createdAt`, para asignar el movimiento a la semana y al día del reporte.
- El ensamblador emite warning `DUPLICATE_SOURCE_DATA` si encuentra más de un cobro en el mismo día y muestra el de menor ID en el detalle diario; el total semanal, sin embargo, suma los cobros cargados. El servicio impide duplicados por Pochi/fecha, pero la divergencia del reporte es relevante si existen datos históricos duplicados.
- Aunque “Reports Management” se menciona como posterior, el backend ya contiene consultas y reporte semanal con representación de cobros; esto no acredita que exista un módulo de administración de reportes más amplio.

### Debts

- No hay referencia de `AdministrationCharge` a `DriverDebt` o `DriverDebtPayment`, ni relación inversa identificada.
- El reporte presenta cobros, deudas nuevas y pagos de deuda como componentes separados. No se encontró dependencia que convierta un cobro administrativo en deuda ni que use cobros como origen de pagos.
- **NO IMPLEMENTADO:** dependencia financiera directa entre cobros administrativos y deudas.

## 8. Permisos ADMIN/OWNER

| Operación | ADMIN | OWNER | Evidencia |
|---|---|---|---|
| Consultar cobros | Permitido, sin filtro de propiedad | Permitido, limitado a Pochis bajo su propiedad actual | `SecurityConfiguration.securityFilterChain`; `AdministrationChargeServiceImpl.findById/findAll`; `OwnerScope`; repositorio `findByIdAndPochiOwnerId`; `OwnerScopeIntegrationTest`. |
| Crear cobros | Permitido | Prohibido por Spring Security (403) | `POST` cae en matcher `/api/administration-charges/**` con `hasRole("ADMIN")`; `BusinessRoleSecurityTest.businessRoutes` incluye el POST. |
| Editar/cancelar cobros | No hay operación expuesta | No hay operación expuesta | `AdministrationChargeController` y `AdministrationChargeService` solo tienen create/find; prueba `hasNoUpdateOrDeleteControllerMappings` y `hasNoUpdateOrDeleteServiceOperations`. |
| Consultar reglas | Permitido | Prohibido por Spring Security (403) | Todas las rutas de fee rules quedan en matcher ADMIN; no existe filtro por OWNER en el servicio. |
| Crear/editar/desactivar reglas | Permitido | Prohibido por Spring Security (403) | `AdministrationFeeRuleController`; `AdministrationFeeRuleServiceImpl`; `SecurityConfiguration`. |

No hay autorización adicional por método dentro de estos servicios. El aislamiento de OWNER para los cobros consultables se implementa en el servicio/repositorio y está cubierto por integración; no existe tal aislamiento de reglas porque OWNER no puede acceder a esas rutas.

## 9. Pruebas existentes

**No se ejecutaron pruebas.** La cobertura se determinó mediante inspección de los archivos existentes.

| Área | Cobertura encontrada | Vacíos observados |
|---|---|---|
| Cálculo y creación del cobro | `AdministrationChargeServiceImplTest`: uno/dos turnos, uso de regla específica/global, creador autenticado, importe por defecto y ajuste con nota. | No se observó prueba de reporte que contraste el cálculo financiero total tras incluir un cobro. |
| Validaciones y vínculos | Pruebas de ausencia/duplicidad de asignación, turnos duplicados/exceso, Settlement requerido/reutilizado, precisión de importe, notas, transacción y error de integridad. | No se observó caso concurrente real intentando crear el mismo cobro en paralelo; la existencia previa y el error de persistencia se simulan por separado. La restricción DDL de unicidad no se pudo verificar. |
| Vigencias y reglas | `AdministrationFeeRuleServiceImplTest`: rangos inclusivos, precedencia específica/global, ausencia de regla, múltiples reglas aplicables, traslapes, validación de montos/rangos, actualización y desactivación/idempotencia. | No se observó prueba que demuestre el efecto sobre cobros ya creados al actualizar/desactivar una regla. Tampoco una prueba explícita de traslape causado por una regla inactiva. |
| Contrato HTTP de cobros | `AdministrationChargeControllerTest`: request validado, response de solo lectura, endpoints GET y ausencia de mappings PUT/PATCH/DELETE. | No se encontró prueba equivalente `AdministrationFeeRuleControllerTest`; la prueba de servicios no sustituye validación de serialización HTTP. |
| Permisos | `BusinessRoleSecurityTest` incluye creación de cobro y regla en rutas ADMIN. `OwnerScopeIntegrationTest` verifica aislamiento de cobros y cambio de propiedad actual. | No se encontró un caso dedicado a cada método GET/PUT/PATCH de reglas para confirmar 403 a OWNER; la configuración general sí las limita. |
| Semanas cerradas | `AdministrationChargeServiceImplTest.rejectsChargeCreationWhenWeeklyClosingLocksPochiDate`. | La política se simula; no se identificó prueba específica de persistencia/cierre/reopen y cobro en ciclo completo. |
| Deudas, integridad y concurrencia | No hay vínculo Charge-Debt observado; el puente y bloqueos de Settlement sí cuentan con pruebas de servicios relacionados. | No se encontró cobertura de concurrencia específica de cobros ni de integridad con PostgreSQL real. |

## 10. Funcionalidades faltantes

- **NO IMPLEMENTADO:** edición, cancelación, eliminación o reversa de cobros.
- **NO IMPLEMENTADO:** endpoints de configuración diferenciados para “Administrative Rules” bajo ese nombre; lo existente es `/api/administration-fee-rules`.
- **NO IMPLEMENTADO:** acceso OWNER para consultar/administrar reglas o para crear cobros.
- **NO IMPLEMENTADO:** historial/versionado inmutable de los parámetros originales de regla ligados a un cobro.
- **NO IMPLEMENTADO:** integración directa con Driver Debts.
- **PARCIAL:** historial de cobro preserva importes y regla referenciada, pero no copia valores/rango de regla; cambios de regla no reescriben los importes guardados.
- **PARCIAL:** se aplica control de cierre al crear, pero el cobro no tiene flujo de modificación/cancelación para después de un Reopen.
- **NO VERIFICABLE EN ESTE REPOSITORIO:** restricciones concretas de producción (índices/unique constraints/foreign keys/checks) y datos actuales de base. No se inspeccionó una base operativa.

## 11. Riesgos y dudas funcionales

1. **Historia de regla incompleta — REQUIERE DECISIÓN FUNCIONAL.** ¿Se requiere reproducir exactamente qué valores, ámbito y vigencia tenía la regla cuando se creó cada cobro? Actualmente solo el importe sugerido/registrado y el ID de regla quedan en el cobro; la regla puede cambiar en sitio.
2. **Ajustes manuales sin rango superior — IMPLEMENTADO, validar intención.** Cualquier importe positivo válido puede sustituir el sugerido si tiene nota, incluso si es mayor; no existe un tope basado en la regla.
3. **Reglas inactivas bloquean rangos nuevos — IMPLEMENTADO.** La detección de traslapes no filtra por `active`. Confirmar si se espera que una regla inactiva permita reutilizar su rango.
4. **OWNER cambia el ámbito de acceso histórico — IMPLEMENTADO.** Los cobros siguen Pochi y consultas usan propietario actual, no propietario al momento de creación/cierre. Confirmar si el acceso histórico debe permanecer con el OWNER original.
5. **Conciliación tras Reopen — REQUIERE DECISIÓN FUNCIONAL.** Reopen vuelve a permitir movimientos para ese periodo, pero no reabre, elimina ni permite modificar el cobro ya creado. Definir si basta con mantener el registro inmutable.
6. **Duplicados heredados afectan vista y suma de reporte — PARCIAL.** El detalle diario presenta uno y advierte, mientras el resumen suma todos. Confirmar el tratamiento deseado para datos preexistentes.
7. **Concurrencia y DDL — REQUIERE VERIFICACIÓN.** El flujo hace una comprobación de existencia antes de guardar y traduce violaciones de integridad, pero no se encontró DDL productivo para confirmar una restricción única efectiva sobre `(pochi_id, charge_date)`. Los tests no validan competencia real entre transacciones.
8. **No se inspeccionó la BD operativa.** Las conclusiones de modelo se basan en entidades y repositorios; nombres reales de constraints, índices, cardinalidad actual y registros históricos requieren acceso de solo lectura a la BD destino.

## 12. Recomendaciones para el diseño

Estas recomendaciones son criterios de diseño derivados de la inspección, **no funcionalidades existentes ni propuesta de contrato REST**:

- Definir explícitamente política de inmutabilidad: si el cobro se corrige, se cancela con motivo o se compensa con otro movimiento; no asumir que editar/borrar es aceptable.
- Decidir si una regla debe quedar congelada/versionada en el cobro, especialmente porque las reglas se actualizan en sitio.
- Resolver la política de traslape con reglas inactivas y el comportamiento esperado al desactivar una regla específica cuando existe regla global.
- Establecer si el OWNER debe poder crear cobros y/o ver configuración de reglas, o si esas acciones permanecen exclusivamente en ADMIN.
- Definir la titularidad y visibilidad histórica del cobro cuando cambia el OWNER del Pochi.
- Acordar cómo se concilia un periodo reabierto con cobros ya registrados y cómo se tratan duplicados históricos en el reporte (detalle y suma).
- Antes de decidir garantías de concurrencia, verificar con acceso de solo lectura el esquema desplegado y sus restricciones; añadir pruebas de integración transaccionales solo cuando exista una base de pruebas aislada, nunca contra datos reales.
- Mantener Charge, Settlement y Debt como conceptos separados salvo que una decisión funcional futura establezca una relación financiera explícita.

