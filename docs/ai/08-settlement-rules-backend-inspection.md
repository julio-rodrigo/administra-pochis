# Incremento 08 - Inspección del módulo Settlement Rules

**Propósito:** Inspección técnica y funcional del módulo Settlement Rules para diseño del frontend administrativo.  
**Fechas:** Incrementos 01–07 completados. Este inspecciona solo lectura.  
**Autorización:** No se modificó código ni configuración.

---

## 1. Resumen Ejecutivo

- **Status:** Module completamente implementado y operativo.
- **Propósito:** Define y resuelve montos de liquidación esperados (esperado, no final) basados en Pochi, turnos y fecha.
- **Endpoints existentes:** 6 (POST, GET by ID, GET list, PUT, PATCH validTo, GET resolve).
- **Seguridad:** Solo ADMIN; `/api/settlement-rules/**` requiere `hasRole("ADMIN")`.
- **Integración activa:** SettlementServiceImpl ya invoca `resolveApplicableRule()` en creación de Settlements.
- **Restricciones clave:** No permite reglas superpuestas por scope (pochi_id + shiftCount); preserva historial; validTo debe ser ≥ validFrom.
- **DTOs:** Separadas por operación (Create, Update, ValidTo, Response); `SettlementRuleResponse` incluye `pochiId` y `pochiEconomicNumber`.
- **Excepciones:** 4 específicas; todas mapeadas a ProblemDetail (404/409/400 según tipo).
- **Validaciones:** DatabaseConstraints garantizan shiftCount ∈ {1,2}, amount > 0, rangos fechas coherentes.
- **Mapper:** MapStruct; maneja relación Pochi lazy; servicio resuelve Pochi antes de mapeo.

---

## 2. Contrato REST Confirmado

| Método | Endpoint | Parámetros | Validaciones HTTP | DTO Entrada | DTO Salida | Códigos HTTP | Notas |
|--------|----------|-----------|------------------|-------------|-----------|-------------|-------|
| **POST** | `/api/settlement-rules` | Body JSON | `@Valid` en request | `SettlementRuleCreateRequest` | `SettlementRuleResponse` | 201 (creado), 400 (validación), 409 (solapamiento), 404 (Pochi no existe) | Crea nueva regla. Valida solapamiento antes de guardar. |
| **GET** | `/api/settlement-rules/{id}` | `{id}` path | — | — | `SettlementRuleResponse` | 200 (OK), 404 (no encontrado) | Obtiene regla por ID; sin filtros opcionales. |
| **GET** | `/api/settlement-rules` | `?pochiId`, `?shiftCount`, `?validOn`, `?page`, `?size`, `?sort` | Pagination `@PageableDefault(size=20, sort=validFrom DESC)` | — | `Page<SettlementRuleResponse>` | 200 (OK) | Lista paginada con filtros opcionales. |
| **PUT** | `/api/settlement-rules/{id}` | `{id}` path, Body JSON | `@Valid` en request | `SettlementRuleUpdateRequest` | `SettlementRuleResponse` | 200 (OK), 400, 404, 409 | Actualiza todos los campos. Valida solapamiento excluyendo la regla actual. |
| **PATCH** | `/api/settlement-rules/{id}` | `{id}` path, Body JSON | `@Valid` en request (solo validTo requerido) | `SettlementRuleValidToUpdateRequest` | `SettlementRuleResponse` | 200 (OK), 400, 404, 409 | Cierra validez. Preserva otros campos. Valida validTo ≥ validFrom y solapamiento. |
| **GET** | `/api/settlement-rules/resolve` | `?pochiId` (opt.), `?shiftCount` (req.), `?date` (req.) | Min/Max shiftCount, ISO date format | — | `SettlementRuleResponse` | 200 (OK), 404 (no rule applies), 400 (bad params) | Read-only. Implementa Step 1→2→3 de resolución. No es reserva. |

**Autenticación:** Todas requieren `authenticated()`.  
**Autorización:** Todas requieren `hasRole("ADMIN")`. OWNER no tiene acceso.

---

## 3. DTOs y Validaciones

### SettlementRuleCreateRequest
```java
// com.administrapochi.models.dtos.settlementrules
Integer pochiId;              // nullable; valida existencia en service
@NotNull Integer shiftCount;  // 1–2 (@Min(1), @Max(2))
@NotNull BigDecimal amount;   // @DecimalMin(0.00, exclusive), @Digits(8,2)
@NotNull LocalDate validFrom; // inclusive start
LocalDate validTo;            // inclusive end; nullable (open-ended)
// @AssertTrue: validTo == null || !validTo.isBefore(validFrom)
```

### SettlementRuleUpdateRequest
Idéntica a CreateRequest (mismo scope de campos).

### SettlementRuleValidToUpdateRequest
```java
@NotNull LocalDate validTo;  // Solo este campo
```

### SettlementRuleResponse
```java
Integer id;                 // PK
Integer pochiId;            // null = general rule
String pochiEconomicNumber; // mapped from Pochi.economicNumber
Integer shiftCount;
BigDecimal amount;
LocalDate validFrom;
LocalDate validTo;
LocalDateTime createdAt;    // set on insert
LocalDateTime updatedAt;    // set on insert/update
```

**Confirmado:** `pochiEconomicNumber` es field en response; mapeado por `SettlementRuleMapper.toResponse()` desde `pochi.economicNumber`.

---

## 4. Modelo y Reglas de Negocio

### 4.1 Tipos de Reglas

| Tipo | Criterio | Prioridad | Ejemplo | Confirmado en Código |
|------|----------|-----------|---------|-------------------|
| **General** | `pochi_id IS NULL` | Fallback | `shiftCount=2 → $400` | Sí; `findApplicableGeneral()` |
| **Pochi-Específica** | `pochi_id = :id` | Prioritaria | `Pochi 82 + shiftCount=2 → $350` | Sí; `findApplicableForPochi()` antes que general |

### 4.2 Resolución (GET /resolve)

Implementa 3 pasos con lógica transaccional en `SettlementRuleServiceImpl.resolveApplicableRule()`:

1. **Búsqueda específica:** Si `pochiId != null`, busca:  
   ```
   pochi.id = :pochiId
   AND shiftCount = :shiftCount
   AND validFrom ≤ date
   AND (validTo IS NULL OR validTo ≥ date)
   ```
   Si encuentra, retorna primera (by validFrom DESC).

2. **Fallback general:** Si paso 1 vacío, busca:  
   ```
   pochi IS NULL
   AND shiftCount = :shiftCount
   AND validFrom ≤ date
   AND (validTo IS NULL OR validTo ≥ date)
   ```
   Si encuentra, retorna primera.

3. **Sin regla:** Lanza `NoApplicableSettlementRuleException`.

**Comportamiento con pochiId omitido:** `resolveApplicableRule(null, shiftCount, date)` salta paso 1 y busca solo general.

### 4.3 Vigencia y Solapamientos

| Concepto | Implementación | Confirmado |
|----------|-------------------|-----------|
| **Vigencia inclusiva** | `validFrom ≤ date` AND `(validTo IS NULL OR validTo ≥ date)` | Sí; tests verifican límites |
| **Null validTo** | Representa "abierto indefinidamente" (sin cierre de vigencia) | Sí; queries con `IS NULL` |
| **Solapamiento previsto** | Detecta antes de INSERT/UPDATE; usa scope (pochi_id, shiftCount) | Sí; `existsOverlappingGeneralRule()`, `existsOverlappingPochiRule()` |
| **Exclusión en PATCH/PUT** | Overlap check excluye la regla siendo modificada (`excludedId != null`) | Sí; `@Param("excludedId")` |
| **Ejemplo solapamiento rechazado** | General 2-shifts $400 (2026-01-01 → null) + nueva 2-shifts $450 (2026-12-01 → null) | Sí; `SettlementRuleOverlapException` |

**Consulta overlap (general):**
```sql
SELECT CASE WHEN COUNT(rule) > 0 THEN true ELSE false END
FROM SettlementRule rule
WHERE rule.pochi IS NULL
  AND rule.shiftCount = :shiftCount
  AND (:excludedId IS NULL OR rule.id <> :excludedId)
  AND (:validTo IS NULL OR rule.validFrom <= :validTo)
  AND (rule.validTo IS NULL OR rule.validTo >= :validFrom)
```

---

## 5. Restricciones Financieras

### 5.1 Precisión Monetaria

| Aspecto | Configuración | Confirmado |
|--------|--------------|-----------|
| Tipo de dato | `BigDecimal(precision=10, scale=2)` | Sí; en entity |
| Rango válido | 0.01 — 99,999,999.99 | Sí; @DecimalMin(0.00, exclusive), @Digits(8,2) |
| Validación | `amount > 0.00` | Sí; ambos DTO y DB constraint |
| Validaciones frac. | Exactamente 2 decimales | Sí; @Digits(integer=8, fraction=2) |

### 5.2 Relación con Settlements

| Comportamiento | Implementación | Confirmado |
|---|---|---|
| **Expected ≠ Final** | SettlementRule solo define `expectedAmount`; Settlement aceptado por admin puede diferir | Sí; SettlementServiceImpl.create() resuelve rule, construye Settlement con `expectedAmount` y `acceptedAmount` |
| **Preview no es reserva** | GET /resolve es read-only; si rule cambia entre preview y creación, Settlement usa rule actual | Sí; servicio re-resuelve en create() |
| **No asignación automática** | Settlement Rules NO decide a qué Pochi asignar; solo provee monto esperado | Sí; servicio no tiene lógica de asignación automática |
| **No deuda** | Settlement Rules no son deudas driver; ambas son módulos separados | Confirmado en documentación |

### 5.3 Preservación Histórica

| Operación | Comportamiento | Confirmado |
|---|---|---|
| **Cambio de rate** | Se cierra regla anterior con PATCH validTo, se crea nueva regla | No hay endpoint DELETE; PATCH es el mecanismo |
| **Validación en PATCH** | `validTo >= validFrom`; `validTo >= VALID_TO.plusDays(1) → new rule` | Sí; `InvalidSettlementRuleDateRangeException` |
| **Hard-delete** | No existe DELETE HTTP; sin soft-delete explícito (no hay `is_deleted` field) | Confirmado; controller no expone DELETE |

---

## 6. Seguridad y Permisos

### 6.1 Reglas de Acceso (SecurityConfiguration.java:175)

```java
.requestMatchers("/api/settlement-rules", "/api/settlement-rules/**")
  .hasRole("ADMIN")
```

| Rol | POST | GET/{id} | GET list | PUT | PATCH | GET resolve |
|-----|------|----------|----------|-----|-------|------------|
| ADMIN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| OWNER | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Anónimo | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |

### 6.2 Alcance de Datos

**Confirmado:** No hay filtrado por propietario (OwnerScope) en SettlementRuleService. Todas las reglas son visibles/modificables por cualquier ADMIN.

**Restricción a considerar para frontend:** Un OWNER no ve interfaces de Settlement Rules. Solo ADMIN.

---

## 7. Excepciones y Códigos HTTP

| Excepción | Condición | Código HTTP | Formato | Handler |
|-----------|-----------|------------|---------|---------|
| `SettlementRuleNotFoundException` | Rule ID no existe en DB | 404 | ProblemDetail | `ApiExceptionHandler.handleSettlementRuleNotFound()` |
| `NoApplicableSettlementRuleException` | No rule matches en resolve (pasos 1→2→3) | 404 | ProblemDetail | Same (line 47) |
| `SettlementRuleOverlapException` | CREATE/PUT/PATCH causa solapamiento en scope | 409 CONFLICT | ProblemDetail | `ApiExceptionHandler.handleDriverConflict()` (line 148) |
| `InvalidSettlementRuleDateRangeException` | `validTo < validFrom` | 400 | ProblemDetail | `ApiExceptionHandler.handleDriverDateValidation()` (line 177) |
| `PochiNotFoundException` | Provided pochiId doesn't exist | 404 | ProblemDetail | `ApiExceptionHandler.handlePochiNotFound()` (line 29) |
| MethodArgumentNotValidException | DTO validation (@NotNull, @Min/@Max, @Digits, etc.) | 400 | ProblemDetail + field errors | `ApiExceptionHandler.handleValidation()` (line 191) |

**Confirmado:** Todos los handlers devuelven `ProblemDetail`:
```java
private static ProblemDetail problem(HttpStatus status, String detail) {
    ProblemDetail problem = ProblemDetail.forStatus(status);
    problem.setDetail(detail);
    return problem;
}
```

---

## 8. Integración con Settlements

### 8.1 Punto de Integración

**Archivo:** `SettlementServiceImpl.java:49` (inyección)  
**Uso:** `SettlementServiceImpl.create()` línea 86

```java
SettlementRule rule = settlementRuleService.resolveApplicableRule(
    firstAssignment.getPochi().getId(),
    assignments.size(),
    firstAssignment.getAssignmentDate()
);
```

**Flujo:**
1. Admin recibe asignaciones de Pochi + turno + fecha en request de creación de Settlement.
2. SettlementServiceImpl resuelve la regla aplicable.
3. Si falla resolución (NoApplicableSettlementRuleException → 404), creación de Settlement aborta.
4. Si éxito, usa `rule.getAmount()` como `expectedAmount` en Settlement.
5. Admin proporciona `acceptedAmount` que puede diferir de `expectedAmount` si acepta cantidad diferente.

### 8.2 Comportamiento en Cambio de Reglas

| Escenario | Comportamiento | Confirmado |
|-----------|---|---|
| Regla se modifica entre preview (GET /resolve) y creación | Settlement usa regla resuelta en creación, no preview | Sí; sin cache; re-resolve en cada create() |
| Regla se elimina (soft/hard) entre preview y creación | 404 en creación; Settlement no se crea | Sí; `findApplicableForPochi()`/`findApplicableGeneral()` retorna vacío → `NoApplicableSettlementRuleException` |
| Regla específica se elimina, fallback a general | Creación de Settlement continúa con general | Sí; lógica Step 1→2 |

---

## 9. Diferencias entre Documentación y Código

| Aspecto | Documentación | Código | Hallazgo |
|--------|---|---|---|
| **DELETE endpoint** | "No should NOT hard-delete" | No existe DELETE HTTP | Confirmado; no hay endpoint. PATCH validTo es el cierre. |
| **Soft-delete** | "Do not invent soft-delete unless convention exists" | No `is_deleted` field en entity | Confirmado; sin soft-delete. Hard-delete imposible vía API. |
| **Mapper asignación Pochi** | "Service layer should resolve Pochi, don't create fake/detached entity" | Service resuelve, mapper ignora (`@Mapping(target="pochi", ignore=true)`) | Perfectamente alineado. |
| **Timestamps** | "Use existing project's conventions" | `@PrePersist`, `@PreUpdate` en entity | Confirmado; sigue convención. |
| **Ordering en lista** | No especificado explícitamente | `@PageableDefault(sort="validFrom", direction=DESC)` | Práctico; más recientes primero. |
| **Response pochiEconomicNumber** | Sugerencia en section 18.1 | Incluido en `SettlementRuleResponse` | Confirmado; `@Mapping(target="pochiEconomicNumber", source="pochi.economicNumber")` |

**Ninguna discrepancia crítica.**

---

## 10. Riesgos y Limitaciones

| Riesgo | Probabilidad | Mitigación | Frontend |
|--------|---|---|---|
| **Admin crea regla sin Pochi, crea solapamiento** | Media | Validación en PATCH/PUT excluye rule actual; overlap antes de persist | Mostrar error 409 con mensaje claro |
| **User intenta resolver regla inexistente (Pochi no existe)** | Media | PochiNotFoundException en resolve; 404 ProblemDetail | GET /resolve devuelve 404 si Pochi no existe |
| **User proporciona fecha futura sin regla aplicable** | Media | NoApplicableSettlementRuleException → 404 | Frontend debe manejar: "No hay regla vigente para esta fecha" |
| **Admin modifica validTo causando solapamiento** | Baja | PATCH valida antes de save; SettlementRuleOverlapException | Formulario PATCH debe validar; backend rechaza |
| **BigDecimal precision perso por JSON serialization** | Baja | Spring boot serializa BigDecimal nativamente; no trunca | Verificar cliente maneja 2 decimales |
| **Concurrencia: dos admins crean regla simultáneamente** | Baja | DB constraints + logical overlap check; unique constraint ausente pero query previene | Raro; refresh en concurrencia alta |
| **validTo sin validFrom (NULL validFrom)** | Baja | DTO requiere `@NotNull validFrom`; DTO requiere validación | Imposible vía API |

---

## 11. Decisiones Pendientes para el Frontend

### 11.1 Formulario de Creación

- [ ] ¿Permitir crear Pochi-específica si no existe la general? (Negocio decide)
- [ ] ¿Pre-llenar validFrom con hoy o dejar vacío?
- [ ] ¿Mostrar validTo como "abierto indefinidamente" (NULL) o "sin fecha final" UI?
- [ ] ¿En la lista, mostrar `pochiEconomicNumber` junto a `pochiId`?

### 11.2 Formulario de Actualización

- [ ] ¿Permitir cambiar pochiId de una regla existente? (Implica re-overlap check en nuevo scope)
- [ ] ¿PUT actualiza TODO o solo campos modificados?
  - Código: TODO (mapper mapea request fields a entity)
  - Recomendación: Formulario debe requerir todos los campos si POST PUT

### 11.3 PATCH validTo (Cierre de Vigencia)

- [ ] ¿Mostrar como botón "Cerrar vigencia" o campo editable?
- [ ] ¿Validar validTo ≥ hoy antes de enviar? (Backend fuerza ≥ validFrom)
- [ ] ¿Permitir PATCH si ya tiene validTo? (Sí; sobrescribe)

### 11.4 GET /resolve Preview

- [ ] ¿Invocar automáticamente al seleccionar Pochi + turno + fecha en Settlement?
- [ ] ¿Mostrar expectedAmount calculada como "Monto esperado (referencia)"?
- [ ] ¿Permitir override manual del acceptedAmount?

### 11.5 Filtros en GET list

- [ ] ¿Implementar todos los 3 filtros (pochiId, shiftCount, validOn)?
- [ ] ¿Comportamiento de filtro validOn: show rules vigentes SOLO hoy, o desde hoy?
  - Código: Incluye reglas que aplican en la fecha (`validFrom ≤ date AND ...`)
  
### 11.6 Mensajes de Error

- [ ] Template para 404 (rule not found): "Regla no encontrada con ID: {id}"
- [ ] Template para 404 (no applicable rule): "No hay regla vigente para Pochi {id}, {shiftCount} turnos, fecha {date}."
- [ ] Template para 409 (overlap): "Ya existe una regla para este Pochi y cantidad de turnos en el período seleccionado."
- [ ] Template para 400 (bad date): "La fecha de fin debe ser igual o posterior a la de inicio."

---

## 12. Archivos Inspeccionados

| Ruta | Tipo | Responsabilidad | Confirmado |
|------|------|---|---|
| `backend/src/main/java/.../models/entities/SettlementRule.java` | Entity | JPA mapping, indexes, timestamps | ✓ |
| `backend/src/main/java/.../models/dtos/settlementrules/SettlementRuleCreateRequest.java` | DTO | Validación de entrada (creación) | ✓ |
| `backend/src/main/java/.../models/dtos/settlementrules/SettlementRuleUpdateRequest.java` | DTO | Validación de entrada (actualización) | ✓ |
| `backend/src/main/java/.../models/dtos/settlementrules/SettlementRuleValidToUpdateRequest.java` | DTO | Validación de PATCH | ✓ |
| `backend/src/main/java/.../models/dtos/settlementrules/SettlementRuleResponse.java` | DTO | Respuesta HTTP | ✓ |
| `backend/src/main/java/.../models/mappers/SettlementRuleMapper.java` | Mapper | MapStruct entity ↔ DTO | ✓ |
| `backend/src/main/java/.../repositories/SettlementRuleRepository.java` | Repository | JPA queries (overlap, resolve) | ✓ |
| `backend/src/main/java/.../services/SettlementRuleService.java` | Interface | Contrato de servicio | ✓ |
| `backend/src/main/java/.../services/SettlementRuleServiceImpl.java` | Implementation | Lógica de negocio (creación, resolución, validaciones) | ✓ |
| `backend/src/main/java/.../controllers/SettlementRuleController.java` | Controller | Endpoints REST | ✓ |
| `backend/src/main/java/.../exceptions/SettlementRuleNotFoundException.java` | Exception | Error regla no existe | ✓ |
| `backend/src/main/java/.../exceptions/SettlementRuleOverlapException.java` | Exception | Error solapamiento | ✓ |
| `backend/src/main/java/.../exceptions/InvalidSettlementRuleDateRangeException.java` | Exception | Error rango fechas | ✓ |
| `backend/src/main/java/.../exceptions/NoApplicableSettlementRuleException.java` | Exception | Error sin regla aplicable | ✓ |
| `backend/src/main/java/.../configurations/SecurityConfiguration.java` | Config | Regla de acceso ADMIN | ✓ |
| `backend/src/main/java/.../exceptions/ApiExceptionHandler.java` | Handler | Mapeo de excepciones a ProblemDetail | ✓ |
| `backend/src/test/java/.../services/SettlementRuleServiceImplTest.java` | Test | Cobertura de lógica (resolución, overlap, fechas) | ✓ |
| `backend/src/test/java/.../controllers/SettlementRuleControllerTest.java` | Test | Cobertura de endpoints (resolve, error) | ✓ |
| `backend/src/test/java/.../models/dtos/.../SettlementRuleRequestValidationTest.java` | Test | Validación de DTOs | ✓ |
| `docs/backend-modules/settlement_rules.md` | Doc | Especificación funcional (referencia) | ✓ |

---

## 13. Conclusión

El módulo **Settlement Rules** está **completamente implementado y operativo**. 

**Para el Incremento 08 (frontend administrativo):**

1. **Endpoints disponibles y estables:** 6 operaciones CRUD + resolve.
2. **Seguridad confirmada:** Solo ADMIN; sin alcance por propietario.
3. **Validaciones fuertes:** DTOs, overlap check, rangos fechas, precisión monetaria.
4. **Integración activa:** SettlementServiceImpl ya consume resolveApplicableRule().
5. **Sin sorpresas:** Código alineado con documentación funcional.

**Puntos de atención para diseño de UI:**
- Formulario de creación: validar overlap antes de enviar (backend la rechaza).
- PATCH validTo: solo para "cerrar" vigencia (no abrir).
- GET /resolve: usar en preview de expectedAmount (no es reserva).
- Filtros: considerar UX para validOn (¿hoy?, ¿rango?).
- Mensajes de error: mapear códigos HTTP 409/404/400 a textos de negocio claros.

No se modificó código durante esta inspección. ✓

