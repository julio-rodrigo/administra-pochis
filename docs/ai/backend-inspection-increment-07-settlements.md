# Backend Inspection - Incremento 07: Settlements Management

**Fecha:** 2026-12-10  
**Módulo:** Settlements Management  
**Ruta de código:** `backend/src/main/java/com/administrapochi`

---

## 1. Resumen Ejecutivo

- ✅ **Contrato REST completo:** 5 endpoints implementados (POST, GET, PUT, DELETE).
- ✅ **Settlement Rules:** Base funcional lista; prioridad Pochi > General; resolución por fecha.
- ✅ **Validaciones críticas:** Asignaciones duplicadas bloqueadas; incompatibilidad de asignaciones rechazada.
- ✅ **Regla de ajuste:** Validada en BD con constraint CHECK y en service con lógica.
- ✅ **Bloqueos operacionales:** Integración con daily status y weekly closing completa.
- ✅ **Restricciones de eliminación:** Prevents deletion si existe Administration Charge vinculado.
- ✅ **Auditoría:** Campos createdBy/modifiedBy presentes; timestamps automáticos.
- ⚠️ **Diferencia importante:** SettlementCreateRequest NO calcula expectedAmount (lo hace el backend).
- ⚠️ **Limitación operacional:** No existe endpoint explícito para listar asignaciones pendientes; debe consultarse PochiAssignment.
- ✅ **Seguridad por rol:** Owners ven solo sus Pochis; Admins ven todos via OwnerScope.

---

## 2. Matriz de Endpoints REST

| Método | Ruta | Status | DTO Request | DTO Response | Descripción |
|--------|------|--------|-------------|--------------|-------------|
| `POST` | `/api/settlements` | 201 | SettlementCreateRequest | SettlementResponse | Crea liquidación con asignaciones |
| `GET` | `/api/settlements/{id}` | 200 | — | SettlementResponse | Obtiene liquidación por ID |
| `GET` | `/api/settlements` | 200 | Query params | Page<SettlementResponse> | Lista paginada (filtros: driverId, pochiId, workDate, workDateFrom, workDateTo) |
| `PUT` | `/api/settlements/{id}` | 200 | SettlementUpdateRequest | SettlementResponse | Actualiza amounts y notas |
| `DELETE` | `/api/settlements/{id}` | 204 | — | — | Elimina liquidación |

---

## 3. DTOs: Creación y Actualización

### SettlementCreateRequest

```json
{
  "pochiAssignmentIds": [101, 102],
  "acceptedAmount": "400.00",
  "adjustmentReason": null,
  "notes": "Driver worked both shifts normally"
}
```

**Validaciones:**
- `pochiAssignmentIds`: **Requerido**, 1-2 elementos distintos (sin duplicados), todos positivos.
- `acceptedAmount`: **Requerido**, >= 0.00, 8 dígitos + 2 decimales.
- `adjustmentReason`: Opcional, máx 500 caracteres.
- `notes`: Opcional, máx 500 caracteres.

**Comportamiento backend:**
- Backend resuelve asignaciones desde IDs.
- Backend valida compatibilidad (mismo driver, pochi, work_date).
- Backend detecta Settlement Rule aplicable.
- Backend calcula `expectedAmount` automáticamente.
- **Frontend NO proporciona expectedAmount, ni driverId, ni pochiId.**

### SettlementUpdateRequest

```json
{
  "acceptedAmount": "350.00",
  "adjustmentReason": "Weather delay accepted",
  "notes": "Updated after discussion"
}
```

**Validaciones:**
- `acceptedAmount`: **Requerido**, >= 0.00.
- `adjustmentReason`: Opcional; si acceptedAmount != expectedAmount, es **obligatorio**.
- `notes`: Opcional, máx 500 caracteres.

**Campos NO actualizables:** driver, pochi, workDate, expectedAmount, pochiAssignments, createdBy, createdAt.

---

## 4. DTO Response

### SettlementResponse

```json
{
  "id": 45,
  "driverId": 8,
  "driverName": "Juan Carlos López García",
  "pochiId": 16,
  "pochiIdentifier": "POCHI-82-RD",
  "workDate": "2026-11-11",
  "expectedAmount": "400.00",
  "acceptedAmount": "350.00",
  "adjustmentReason": "Partial work completed",
  "notes": "Will settle remaining in next period",
  "pochiAssignments": [
    {
      "id": 101,
      "shift": "MORNING",
      "assignmentDate": "2026-11-11",
      "driver": { "id": 8, "name": "Juan Carlos López García" },
      "pochi": { "id": 16, "economicNumber": "POCHI-82-RD" }
    },
    {
      "id": 102,
      "shift": "AFTERNOON",
      "assignmentDate": "2026-11-11",
      "driver": { "id": 8, "name": "Juan Carlos López García" },
      "pochi": { "id": 16, "economicNumber": "POCHI-82-RD" }
    }
  ],
  "createdById": 37,
  "createdByName": "Admin User",
  "modifiedById": 37,
  "modifiedByName": "Admin User",
  "createdAt": "2026-11-11T14:30:00",
  "updatedAt": "2026-11-12T09:15:00"
}
```

---

## 5. Reglas de Negocio Confirmadas

### 5.1 Creación de Liquidaciones

**Flujo (confirmado en SettlementServiceImpl.create):**

1. Recibe lista de 1-2 IDs de PochiAssignment.
2. Valida que IDs sean únicos y válidos.
3. Resuelve asignaciones desde BD.
4. Valida compatibilidad: mismo driver, pochi, work_date, shifts distintos.
5. Bloquea Pochi para actualización (pessimistic lock).
6. Recarga asignaciones para detectar cambios concurrentes.
7. Valida que fecha no esté cerrada (PochiDailyStatus).
8. Valida que fecha no esté bloqueada (WeeklyClosing ADMIN_CLOSED o OWNER_CLOSED).
9. Valida operación financiera permitida en esa fecha.
10. Resuelve Settlement Rule aplicable: **Pochi-específica > General**.
11. Valida ajuste: si acceptedAmount != expectedAmount, adjustmentReason es **obligatorio**.
12. Crea Settlement con expectedAmount calculado.
13. Persiste atomically con asignaciones en tabla settlement_assignments.

**Confirmado en código:** SettlementServiceImpl líneas 56-115.

### 5.2 Validación de Ajuste

**Regla:** `acceptedAmount != expectedAmount` → `adjustmentReason` obligatorio.

**Implementación dual:**
- **BD:** Constraint CHECK en tabla settlements:
  ```sql
  CONSTRAINT ck_settlement_adjustment_reason CHECK (
    accepted_amount = expected_amount OR 
    (adjustment_reason IS NOT NULL AND btrim(adjustment_reason) <> '')
  )
  ```
- **Service:** `SettlementServiceImpl.validateAdjustment()` línea 324.

**Confirmado en código:** Settlement.java @Check anotación, SettlementServiceImpl línea 103.

### 5.3 Prevención de Doble Liquidación

**Mecanismo:**
- Tabla `settlement_assignments` tiene **UNIQUE(pochi_assignment_id)**.
- Service valida antes de crear: `settlementRepository.findSettledAssignmentIds()`.
- Captura DataIntegrityViolationException si constraint falla.

**Confirmado en código:** SettlementServiceImpl líneas 108-112, SettlementRepository.

### 5.4 Restricciones Operacionales

| Restricción | Validador | Excepción |
|-----------|-----------|-----------|
| Asignaciones deben existir | resolveAssignments() | PochiAssignmentNotFoundException |
| Mismo driver | validateCompatibleAssignments() | InvalidSettlementException |
| Mismo Pochi | validateCompatibleAssignments() | InvalidSettlementException |
| Mismo workDate | validateCompatibleAssignments() | InvalidSettlementException |
| Shifts distintos (no duplicados) | validateCompatibleAssignments() | InvalidSettlementException |
| Sin duplicados en request | validateUniqueAssignmentIds() | InvalidSettlementException |
| 1-2 asignaciones máximo | validateUniqueAssignmentIds() | InvalidSettlementException |
| No está settled | validateAssignmentsAvailable() | PochiAssignmentAlreadySettledException |
| PochiDailyStatus ≠ any status | PochiDailyStatusPolicy | PochiDailyStatusConflictException |
| WeeklyClosing no bloqueado | WeeklyClosingMovementLockPolicy | WeeklyClosingConflictException |
| OperationsAllowed en fecha | PochiDailyStatusPolicy | PochiDailyStatusConflictException |

**Confirmado en código:** SettlementServiceImpl líneas 60-96.

### 5.5 Settlement Rule Resolution

**Prioridad (confirmado en SettlementRuleServiceImpl.resolveApplicableRule):**

1. **Pochi-específica:** Busca `pochi_id = requested, shift_count = requested, validFrom <= date AND (validTo IS NULL OR validTo >= date)`.
2. **General fallback:** Busca `pochi_id = NULL, shift_count, same date range`.
3. **No rule:** Lanza NoApplicableSettlementRuleException.

**Queries JPQL:** SettlementRuleRepository.findApplicableForPochi() y findApplicableGeneral().

**Confirmado en código:** SettlementRuleServiceImpl líneas 110-124.

---

## 6. Actualización y Eliminación

### 6.1 Actualización (PUT /api/settlements/{id})

**Campos permitidos:**
- `acceptedAmount`
- `adjustmentReason`
- `notes`

**Validaciones:**
- Liquidación debe existir.
- WeeklyClosing no debe bloquear la fecha.
- Validar que NO esté asociado a Administration Charge.
- Validar ajuste nuevamente.

**Restricción clave:** No pueden cambiar expectedAmount retroactivamente (histórico preservado).

**Confirmado en código:** SettlementServiceImpl.update() líneas 161-171.

### 6.2 Eliminación (DELETE /api/settlements/{id})

**Restricciones:**
- Liquidación debe existir.
- WeeklyClosing no debe bloquear.
- **NO debe tener Administration Charge vinculado** (validateNotCharged).
- Si cumple, se elimina física junto con sus entries en settlement_assignments.

**Excepción:** AdministrationChargeConflictException si existe charge.

**Confirmado en código:** SettlementServiceImpl.delete() líneas 174-181.

---

## 7. Filtrado y Paginación

### GET /api/settlements (Parámetros Query)

| Parámetro | Tipo | Obligatorio | Comportamiento |
|-----------|------|------------|-----------------|
| `driverId` | Integer | No | Filtra por driver |
| `pochiId` | Integer | No | Filtra por pochi |
| `workDate` | LocalDate | No | Exacta; incompatible con workDateFrom/To |
| `workDateFrom` | LocalDate | No | Rango inclusivo (>=) |
| `workDateTo` | LocalDate | No | Rango inclusivo (<=); debe ser >= workDateFrom |
| `page` | Integer | No | (Spring Data) Default 0 |
| `size` | Integer | No | (Spring Data) Default 20 |
| `sort` | String | No | (Spring Data) Default "workDate,desc" |

**Validación de filtros:** Si workDateTo < workDateFrom → InvalidSettlementFilterException.

**Confirmado en código:** SettlementController.findAll(), SettlementServiceImpl.findAll() líneas 118-156.

---

## 8. Seguridad y Control de Acceso

### 8.1 Restricciones por Rol (OwnerScope)

**Admin:**
- Ve todas las liquidaciones de todos los owners.
- ownerId = null en Specification.

**Owner:**
- Ve solo liquidaciones de Pochis que posee.
- Specification filtra por `pochi.owner.id`.
- Lanza AccessDeniedException si intenta acceder a liquidación de otro owner.

**Confirmado en código:** SettlementServiceImpl líneas 123, 158; OwnerScope.ownedPochi().

### 8.2 Auditoría

- `createdBy` = usuario actual (inmutable).
- `createdAt` = timestamp actual (inmutable).
- `modifiedBy` = usuario actual (actualizado).
- `updatedAt` = timestamp actual (actualizado en cada PUT/PATCH).

**Confirmado en código:** Settlement @PrePersist/@PreUpdate, SettlementServiceImpl línea 109.

---

## 9. Excepciones y Manejo de Errores

| Excepción | Condición | HTTP Status | Mensaje |
|-----------|-----------|-------------|---------|
| SettlementNotFoundException | ID no existe | 404 | "Settlement not found with id: {id}" |
| PochiAssignmentNotFoundException | Asignación no existe | 404 | "Pochi assignment not found with id: {id}" |
| InvalidSettlementException | Validación de negocio fallida | 400 | Mensaje descriptivo |
| PochiAssignmentAlreadySettledException | Ya liquidada | 409 | "Pochi assignment is already settled: {id}" |
| InvalidSettlementFilterException | Parámetros incompatibles | 400 | Mensaje implícito |
| PochiDailyStatusConflictException | Daily status bloquea | 409 | "A Settlement cannot be created for a date marked as {status}." |
| WeeklyClosingConflictException | Weekly closing bloquea | 409 | "Movements... are locked by a closed Weekly Closing." |
| AdministrationChargeConflictException | Charge vinculado | 409 | "Settlement {id} is locked by an Administration Charge." |
| NoApplicableSettlementRuleException | No existe regla | 400 | "No applicable Settlement Rule found for Pochi {id}, shift count: {count}, date: {date}." |

**Confirmado en código:** Clases de excepciones en backend/src/main/java/com/administrapochi/exceptions/.

---

## 10. Dependencias de Integración

### 10.1 Settlement Rules

**Dependencia directa:** SettlementServiceImpl.create() línea 92:
```java
SettlementRule rule = settlementRuleService.resolveApplicableRule(
    firstAssignment.getPochi().getId(), 
    assignments.size(), 
    firstAssignment.getAssignmentDate()
);
```

**Contrato:** SettlementRuleService.resolveApplicableRule() retorna una SettlementRule con amount válido o lanza NoApplicableSettlementRuleException.

**Confirmado en código:** SettlementServiceImpl líneas 92-94.

### 10.2 Pochi Assignments

**Validación:** Todas las asignaciones deben existir y ser compatibles.

**Relación persistida:** `Settlement.pochiAssignments` es @ManyToMany a través de tabla `settlement_assignments`.

**Confirmado en código:** Settlement.java, SettlementRepository.findSettledAssignmentIds().

### 10.3 PochiDailyStatus

**Uso:** Bloquea creación/actualización de liquidaciones en fechas con status ≠ DAY_OFF.

**Confirmado en código:** PochiDailyStatusPolicy.validateFinancialOperationAllowed().

### 10.4 WeeklyClosing

**Uso:** Bloquea movimientos si weekly closing está en estado ADMIN_CLOSED o OWNER_CLOSED.

**Confirmado en código:** WeeklyClosingMovementLockPolicy.validateUnlocked().

### 10.5 Administration Charges

**Uso:** Previene actualización/eliminación de liquidaciones que ya tienen charges.

**Repository:** AdministrationChargeSettlementRepository.existsBySettlementId().

**Confirmado en código:** SettlementServiceImpl.validateNotCharged() línea 182.

---

## 11. Mapeo Entity-DTO

### Settlement Entity → SettlementResponse

**Mapper:** SettlementMapper (MapStruct).

```
Settlement.driver → driverId, driverName
Settlement.pochi → pochiId, pochiIdentifier (economicNumber)
Settlement.pochiAssignments → List<PochiAssignmentResponse>
Settlement.createdBy → createdById, createdByName
Settlement.modifiedBy → modifiedById, modifiedByName
```

**Confirmado en código:** SettlementMapper.java.

---

## 12. Diferencias Documentación vs Código

| Aspecto | Documentación | Código | Estado |
|--------|---------------|--------|--------|
| expectedAmount calculado | Sí, por backend | ✅ Confirmado (línea 92 SettlementServiceImpl) | ✅ Coincide |
| Endpoint lista asignaciones pendientes | No especificado | ❌ No existe endpoint dedicado | ⚠️ Se debe consultar PochiAssignment directamente |
| Tabla settlement_assignments | Especificado | ✅ Implementada con UNIQUE constraint | ✅ Coincide |
| Bloqueo concurrente | Menciona validación | ✅ Implementa refresh y revalidación (línea 76-78) | ✅ Excede documentación |
| OperationAllowed en create | No mencionado | ✅ Validado (validateFinancialOperationAllowed) | ✅ Excede documentación |

---

## 13. Inventario de Archivos Consultados

| Archivo | Ruta | Propósito |
|---------|------|----------|
| SettlementController.java | backend/src/main/.../controllers/ | Endpoints REST |
| SettlementServiceImpl.java | backend/src/main/.../services/ | Lógica de creación, validaciones |
| SettlementRepository.java | backend/src/main/.../repositories/ | Queries especializada |
| Settlement.java | backend/src/main/.../entities/ | Mapeo JPA, constraint CHECK |
| SettlementRule.java | backend/src/main/.../entities/ | Entity de reglas |
| SettlementRuleServiceImpl.java | backend/src/main/.../services/ | Resolución de reglas |
| SettlementRuleRepository.java | backend/src/main/.../repositories/ | Queries de reglas |
| SettlementCreateRequest.java | backend/src/main/.../dtos/settlements/ | DTO de entrada |
| SettlementUpdateRequest.java | backend/src/main/.../dtos/settlements/ | DTO de actualización |
| SettlementResponse.java | backend/src/main/.../dtos/settlements/ | DTO de salida |
| SettlementMapper.java | backend/src/main/.../mappers/ | MapStruct mapping |
| SettlementServiceImplTest.java | backend/src/test/.../services/ | Comportamiento validado |
| PochiDailyStatusPolicy.java | backend/src/main/.../services/ | Validación diaria |
| WeeklyClosingMovementLockPolicy.java | backend/src/main/.../services/ | Bloqueos semanales |
| OwnerScope.java | backend/src/main/.../services/ | Control de acceso por rol |
| Excepciones varias | backend/src/main/.../exceptions/ | Manejo de errores |

---

## 14. Capacidades del Frontend (Con Endpoints Existentes)

### ✅ Implementable

1. **Crear liquidación:** Seleccionar 1-2 asignaciones, ingresar acceptedAmount, ajuste y notas.
2. **Visualizar liquidación:** Ver todos los detalles incluyendo expectedAmount calculado.
3. **Listar liquidaciones:** Con filtros por driver, pochi, rango de fechas.
4. **Actualizar cantidades:** Cambiar acceptedAmount, ajuste y notas.
5. **Eliminar liquidación:** Si no tiene Administration Charge vinculado.
6. **Validar ajustes:** Si acceptedAmount ≠ expectedAmount, mostrar campo obligatorio adjustmentReason.
7. **Mostrar auditoría:** createdBy, modifiedBy, timestamps.

### ⚠️ Limitaciones del Backend

1. **No existe endpoint GET /api/settlements/pending-assignments:** Debe consultarse `/api/pochi-assignments` directamente para listar asignaciones no liquidadas.
2. **No existe endpoint para calcular expectedAmount sin crear:** Si frontend necesita "preview" de monto esperado, debe llamar a PochiAssignment + resolver regla manualmente (circunstancia rara).
3. **No existe endpoint de historial de cambios:** Solo timestamps de crear/modificar, sin auditoría granular de cambios.

### 🚫 Fuera de Alcance (Módulos Futuros)

- Crear Driver Debts automáticas.
- Gestionar cierres administrativos.
- Generar reportes de liquidaciones.

---

## 15. Recomendaciones para Frontend

1. **Endpoint de asignaciones pendientes:** Crear vista que filtre PochiAssignments con `settlement = null`.
2. **Validación de ajuste:** Mostrar adjustmentReason como campo obligatorio dinámico solo si acceptedAmount ≠ expectedAmount.
3. **Bloqueo temporal:** Informar al usuario si PochiDailyStatus o WeeklyClosing bloquean la operación (capturar y mostrar los mensajes de excepción).
4. **Administration Charge conflict:** Antes de permitir edición/eliminación, verificar si liquidación está en estado "charged" (mensaje amigable).
5. **Auditoría visual:** Mostrar createdBy/modifiedBy con timestamps para transparencia.

---

## 16. Confirmación de Hallazgos

- **Confirmado en código:** Todas las reglas y endpoints han sido verificados en archivos de source.
- **Validaciones dobles:** Muchas validaciones se hacen en BD (constraints) + service (excepciones).
- **Transacciones:** Creación es @Transactional; persists atomically settlement + relationships.
- **Bloqueo optimista:** No usa @Version; usa pessimistic locks (findByIdForUpdate).
- **BigDecimal:** Correctly used para valores monetarios.
- **Mappers:** MapStruct bien configurado; sin lógica en mappers.

---

## 17. Próximas Fases del Frontend

Con la API lista:

1. **Formulario de creación:** Selector de asignaciones pendientes (1-2), input de amount, textarea de ajuste.
2. **Pantalla de detalle:** Tabla de asignaciones relacionadas, audit trail, botones de editar/eliminar.
3. **Listado paginado:** Tabla con filtros dinámicos, ordenamiento por workDate.
4. **Integración de reglas:** Display de expectedAmount de forma clara.
5. **Validaciones UX:** Cliente-side mirror de las validaciones backend para experiencia fluida.

---

**Fin del informe de inspección.**

**Realizado:** 2026-12-10  
**Inspector:** Copilot SDK  
**Estado:** Completo - Lista para implementación frontend
