# Inspección: Pochi Daily Status Management

**Alcance:** lectura estática del backend, esquema versionado y pruebas. No se ejecutaron pruebas ni se modificó código. El estado de la base de datos desplegada no se verificó.

## A. Resumen ejecutivo

**Implementado y confirmado por código:**

- Hay cinco operaciones CRUD para estados diarios, con unicidad por Pochi y fecha.
- `DAY_OFF` admite asignaciones; `UNION_REST` y `NOT_WORKED` las prohíben. Los tres bloquean la creación de liquidaciones y cargos administrativos para esa fecha.
- ADMIN puede operar el módulo; OWNER solo puede consultar estados de sus Pochis actuales.
- Un cierre semanal protegido impide crear, modificar o eliminar estados del Pochi y fecha incluidos en su snapshot.

**Regla de los cinco días:** **no implementada** en el flujo de registro inspeccionado. No se comprueba que un conductor haya conservado el mismo Pochi ni trabajado cinco días completos. La documentación describe `DAY_OFF` como descanso por trabajar la semana completa, pero no especifica ese umbral de cinco días. [PochiDailyStatusServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/PochiDailyStatusServiceImpl.java#L159), [pochi_daily_status.md](../backend-modules/pochi_daily_status.md#L91).

## B. Endpoints y contratos

Base: `/api/pochi-daily-statuses`. [PochiDailyStatusController.java](../../backend/src/main/java/com/administrapochi/controllers/PochiDailyStatusController.java#L29)

| Operación | Parámetros / body | Respuesta exitosa | Errores relevantes |
|---|---|---|---|
| `POST /` | `PochiDailyStatusCreateRequest` | `201`, `PochiDailyStatusResponse` | `400`, `404` Pochi inexistente, `409` conflicto |
| `GET /{id}` | `id`: entero | `200`, `PochiDailyStatusResponse` | `400` parámetro inválido, `404` inexistente o no visible |
| `GET /` | Filtros y paginación abajo | `200`, `Page<PochiDailyStatusResponse>` | `400` filtros inválidos |
| `PUT /{id}` | `id`; `PochiDailyStatusUpdateRequest` | `200`, `PochiDailyStatusResponse` | `400`, `404`, `409` |
| `DELETE /{id}` | `id` | `204`, sin body | `404`, `409` por cierre protegido |

También aplican `401` por autenticación y `403` por autorización o CSRF, según la solicitud. Los errores de negocio se representan como `ProblemDetail`; en validaciones de campos se agrega `errors`. [ApiExceptionHandler.java](../../backend/src/main/java/com/administrapochi/exceptions/ApiExceptionHandler.java#L145), [SecurityConfiguration.java](../../backend/src/main/java/com/administrapochi/configurations/SecurityConfiguration.java#L146).

### DTOs

- **Create:** `pochiId: Integer` obligatorio y positivo; `statusDate: LocalDate` obligatorio; `status` obligatorio; `comment: String` opcional, máximo 500 caracteres. [PochiDailyStatusCreateRequest.java](../../backend/src/main/java/com/administrapochi/models/dtos/pochidailystatuses/PochiDailyStatusCreateRequest.java#L12)
- **Update:** `statusDate`, `status`, `comment`, con las mismas reglas correspondientes; no permite cambiar el Pochi. [PochiDailyStatusUpdateRequest.java](../../backend/src/main/java/com/administrapochi/models/dtos/pochidailystatuses/PochiDailyStatusUpdateRequest.java#L11)
- **Response:** `id`, `pochiId`, `pochiIdentifier`, `statusDate`, `status`, `comment`, `createdBy`, `createdAt`, `updatedBy`, `updatedAt`. `pochiIdentifier` corresponde al número económico. [PochiDailyStatusResponse.java](../../backend/src/main/java/com/administrapochi/models/dtos/pochidailystatuses/PochiDailyStatusResponse.java#L10), [PochiDailyStatusMapper.java](../../backend/src/main/java/com/administrapochi/models/mappers/PochiDailyStatusMapper.java#L13).

**Listado:** filtros opcionales `pochiId`, `status`, `statusDate`, `dateFrom`, `dateTo` y `Pageable` (`page`, `size`, `sort`). Por defecto: 20 elementos, orden descendente por `statusDate` e `id`. Los límites del rango son inclusivos; `statusDate` no puede combinarse con el rango, `dateFrom` no puede ser posterior a `dateTo` y `pochiId` debe ser positivo. [PochiDailyStatusServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/PochiDailyStatusServiceImpl.java#L81).

## C. Modelo de datos

**Implementado:** entidad `PochiDailyStatus`, tabla `pochi_daily_status`. [PochiDailyStatus.java](../../backend/src/main/java/com/administrapochi/models/entities/PochiDailyStatus.java#L32)

| Campo | Tipo Java | Restricción relevante |
|---|---|---|
| `id` | `Integer` | Identidad, clave primaria |
| `pochi` | `Pochi` | Obligatorio, relación muchos-a-uno; no editable |
| `statusDate` | `LocalDate` | Obligatorio |
| `status` | enum como texto | `DAY_OFF`, `UNION_REST`, `NOT_WORKED`; obligatorio |
| `comment` | `String` | Nullable, máximo 500 |
| `createdBy`, `createdAt` | `User`, `LocalDateTime` | Obligatorios, no editables |
| `updatedBy`, `updatedAt` | `User`, `LocalDateTime` | Opcionales |

- La unicidad es **`pochi_id + status_date`**, no por conductor ni turno.
- No hay relación directa del estado con conductor o asignación. OWNER se relaciona indirectamente mediante el propietario actual del Pochi.
- El esquema SQL versionado declara claves foráneas, valores permitidos y comentario no vacío para `NOT_WORKED`. **No determinado:** que el esquema desplegado coincida con ese archivo. [administrapochi_schema_v1.sql](../../SQL/administrapochi_schema_v1.sql#L430).
- La fecha de negocio no contiene hora. Las auditorías usan `LocalDateTime.now()`; el SQL versionado declara columnas de auditoría con zona horaria. **No determinado:** la interpretación exacta de zona horaria en el despliegue.

## D. Reglas por estado

| Estado | Asignación mismo Pochi/fecha | Liquidación / cargo administrativo | Comentario |
|---|---|---|---|
| `DAY_OFF` | Permitida, no obligatoria | Crear cualquiera de los dos queda bloqueado | Opcional |
| `UNION_REST` | Prohibida | Bloqueados | Opcional |
| `NOT_WORKED` | Prohibida | Bloqueados | Obligatorio y no blanco |

**Confirmado:** el servicio recorta espacios del comentario y convierte comentarios vacíos o blancos a `null`; valida longitud antes de normalizar. No verifica que el texto explique realmente la causa. [PochiDailyStatusServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/PochiDailyStatusServiceImpl.java#L159).

**Fechas:** el servicio no establece un límite de pasado o futuro para estados diarios. Se permiten retroactivos si superan las demás validaciones, incluido el bloqueo de cierre. No se encontró una validación de elegibilidad del conductor para `DAY_OFF`.

## E. Integraciones existentes

### Assignments

**Confirmado:**

- Puede existir cualquier estado sin asignación. Solo `DAY_OFF` puede coexistir con una.
- La validación funciona en ambos sentidos: al crear o actualizar el estado y al crear o actualizar una asignación.
- Si una asignación cambia de Pochi o fecha, se valida el **destino**; el estado existente no se mueve ni se recalcula. Cambiar o eliminar la asignación puede dejar un `DAY_OFF` sin asignación.
- La validación de estado es por Pochi y fecha, no por conductor. Las reglas propias de asignaciones sí controlan conflictos por conductor/fecha/turno y Pochi/fecha/turno, además de referencias y cierres.

[PochiDailyStatusPolicy.java](../../backend/src/main/java/com/administrapochi/services/PochiDailyStatusPolicy.java#L31), [PochiAssignmentServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/PochiAssignmentServiceImpl.java#L160).

### Settlements

**Confirmado:**

- Ninguno de los tres estados requiere liquidación: **todos impiden crearla**, incluso `DAY_OFF` con asignación.
- Si ya existe una liquidación o cargo administrativo para el Pochi y fecha, se rechaza crear o actualizar el estado hacia esa fecha.
- Esto se valida en ambos sentidos de creación y se coordina mediante bloqueo pesimista del Pochi. No equivale a afirmar que los datos históricos o externos ya sean consistentes.

[PochiDailyStatusServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/PochiDailyStatusServiceImpl.java#L173), [SettlementServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/SettlementServiceImpl.java#L69), [PochiRepository.java](../../backend/src/main/java/com/administrapochi/repositories/PochiRepository.java#L15).

### Weekly Closing

**Confirmado:** [WeeklyClosingServiceImpl.toResponse](../../backend/src/main/java/com/administrapochi/services/WeeklyClosingServiceImpl.java#L346) evalúa cada día de los siete por Pochi del snapshot:

- Sin asignación ni estado: `MISSING_ACTIVITY`.
- `DAY_OFF`, con o sin asignación: día resuelto, sin exigir liquidación.
- `UNION_REST` o `NOT_WORKED` sin asignación: día resuelto.
- Con asignaciones y sin `DAY_OFF`: exige que **cada asignación** esté cubierta por una liquidación; de lo contrario, `MISSING_SETTLEMENT`.
- El cierre administrativo rechaza una semana incompleta.

Si datos históricos incompatibles contienen `UNION_REST` o `NOT_WORKED` **con asignaciones**, el cálculo no reporta esa incompatibilidad como tal: exige liquidación para esas asignaciones; si todas están cubiertas, considera el día resuelto.

**Bloqueo:** `ADMIN_CLOSED` y `OWNER_CLOSED` protegen movimientos del Pochi incluido en el snapshot y fechas dentro de la semana; `OPEN` no aplica ese bloqueo. En una actualización se comprueban tanto la fecha original como la nueva. La reapertura deja de bloquear por ese cierre, salvo que otro cierre aplicable siga protegiendo el día. [WeeklyClosingMovementLockPolicy.java](../../backend/src/main/java/com/administrapochi/services/WeeklyClosingMovementLockPolicy.java#L14), [WeeklyClosingRepository.java](../../backend/src/main/java/com/administrapochi/repositories/WeeklyClosingRepository.java#L40).

## F. Permisos ADMIN / OWNER

| Operación | ADMIN | OWNER |
|---|---|---|
| `GET /` | Todos los registros | Solo Pochis cuyo propietario actual sea ese OWNER |
| `GET /{id}` | Cualquier registro | Solo propio; otro propietario recibe `404` |
| `POST /`, `PUT /{id}`, `DELETE /{id}` | Permitidas, sujetas a validaciones y CSRF | `403` |

La restricción de lectura se aplica en servicio mediante `OwnerScope`; no depende del creador del estado. Tras transferir un Pochi, cambia la visibilidad de sus registros históricos. Las escrituras se restringen declarativamente a ADMIN; no se identificó un control adicional de propiedad en esos métodos. [SecurityConfiguration.java](../../backend/src/main/java/com/administrapochi/configurations/SecurityConfiguration.java#L156), [OwnerScope.java](../../backend/src/main/java/com/administrapochi/services/OwnerScope.java#L15).

## G. Validaciones y restricciones

**Confirmado:**

- Se puede editar fecha, estado y comentario; la nueva fecha vuelve a pasar validaciones de duplicado, asignaciones y operaciones financieras.
- Se puede eliminar físicamente el estado si la fecha no está protegida por cierre.
- Duplicados y conflictos cruzados producen `409`; faltantes y valores inválidos, `400`.
- No se verifica que el Pochi esté activo en el servicio de estados; sí debe existir.
- No se verifica trabajo completo, continuidad del Pochi ni elegibilidad individual del conductor.

[PochiDailyStatusServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/PochiDailyStatusServiceImpl.java#L115).

## H. Pruebas existentes

**Inspeccionadas, no ejecutadas:**

- [PochiDailyStatusControllerTest.java](../../backend/src/test/java/com/administrapochi/controllers/PochiDailyStatusControllerTest.java#L41): creación, campos inválidos, errores y eliminación.
- [PochiDailyStatusServiceImplTest.java](../../backend/src/test/java/com/administrapochi/services/PochiDailyStatusServiceImplTest.java#L86): estados, comentarios, duplicados, conflictos financieros, edición y bloqueos de cierre.
- [PochiDailyStatusPolicyTest.java](../../backend/src/test/java/com/administrapochi/services/PochiDailyStatusPolicyTest.java#L50): compatibilidad de asignaciones y bloqueo financiero.
- [PochiAssignmentServiceImplTest.java](../../backend/src/test/java/com/administrapochi/services/PochiAssignmentServiceImplTest.java#L270) y [SettlementServiceImplTest.java](../../backend/src/test/java/com/administrapochi/services/SettlementServiceImplTest.java#L95): integración con estados.
- [WeeklyClosingServiceImplTest.java](../../backend/src/test/java/com/administrapochi/services/WeeklyClosingServiceImplTest.java#L435): liquidaciones faltantes, `DAY_OFF` con y sin asignación y estados sin asignación.
- [OwnerScopeIntegrationTest.java](../../backend/src/test/java/com/administrapochi/controllers/OwnerScopeIntegrationTest.java#L262): visibilidad por propietario actual y transferencia.

## I. Riesgos funcionales identificados

1. **Confirmado:** el frontend no puede confiar en que un `DAY_OFF` haya cumplido la regla solicitada de cinco días: el backend no la valida.
2. **Confirmado:** el estado afecta al Pochi completo y no identifica conductor ni turno. Si hay dos conductores asignados, `DAY_OFF` exime de liquidación al día completo para el cierre.
3. **Confirmado:** cambiar o eliminar una asignación no actualiza automáticamente el estado; una corrección puede cambiar la interpretación del día.
4. **Confirmado por lógica estática:** datos históricos incompatibles no reciben una alerta específica en el cálculo de cierre. **No determinado:** si existen tales datos en producción.
5. **No determinado:** zona horaria efectiva de auditoría y esquema de base de datos realmente desplegado.

## J. Preguntas pendientes para frontend

1. ¿La regla de cinco días debe ser requisito obligatorio antes de permitir `DAY_OFF`, y cómo se define «día completo»?
2. ¿Cómo debe presentarse `DAY_OFF` cuando hay dos turnos o conductores distintos, considerando que el estado actual cubre todo el Pochi?
3. ¿Debe advertirse al usuario que cambiar una asignación no cambia el estado diario?
4. ¿Qué tratamiento visual se espera para fechas futuras, retroactivas y semanas protegidas?
5. ¿Cómo debe explicarse a OWNER la desaparición de historial tras una transferencia de Pochi?
