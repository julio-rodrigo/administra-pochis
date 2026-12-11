# Análisis backend: importe esperado de Settlement

**Incremento:** 07 — Settlements Management  
**Fecha:** 2026-12-10  
**Alcance:** análisis complementario de Settlement Rules y su uso desde Settlements. Sin cambios de código ni repetición de la inspección general.

## Conclusión ejecutiva

- **No existe un endpoint** que acepte Pochi, cantidad de turnos y fecha y devuelva la regla aplicable.
- **Sí existe lógica reutilizable en backend:** `SettlementRuleService.resolveApplicableRule(pochiId, shiftCount, date)`, que ya utiliza `SettlementServiceImpl.create()`.
- El listado de reglas acepta `pochiId`, `shiftCount` y `validOn`, pero no hace la resolución de prioridad y fallback que ejecuta el servicio.
- El frontend podría intentar calcularlo consultando el listado, pero tendría que duplicar la regla Pochi-específica > general y resolver el problema de paginación para las reglas generales.
- **Recomendación:** exponer una operación de consulta que delegue en el método de servicio existente y mapear la regla resultante con `SettlementRuleMapper.toResponse()`. El backend permanece como fuente de verdad y no se duplica la selección.
- Actualmente los endpoints de Settlement Rules requieren rol `ADMIN`. La creación de Settlements también es solo para `ADMIN`, por lo que ambos flujos tienen el mismo alcance de rol en la configuración vigente.
- La respuesta previa es una vista; Settlements recalcula al guardar. Si se modifica una regla entre preview y POST, el importe definitivo será el que devuelva el POST.

## Comportamiento actual

### Endpoints de Settlement Rules

Base: `/api/settlement-rules`.

| Método | Ruta | Comportamiento relevante |
|---|---|---|
| `GET` | `/api/settlement-rules` | Lista paginada; filtros opcionales `pochiId`, `shiftCount`, `validOn`. Default: 20 elementos, orden `validFrom DESC`. |
| `GET` | `/api/settlement-rules/{id}` | Devuelve una regla por ID. |
| `POST` | `/api/settlement-rules` | Crea regla. |
| `PUT` | `/api/settlement-rules/{id}` | Actualiza los campos de la regla. |
| `PATCH` | `/api/settlement-rules/{id}` | Actualiza únicamente `validTo`. |

No hay operación HTTP de resolución aplicable. El método equivalente vive en la interfaz/implementación de servicio, no en el controller.

**Fuentes:** [`SettlementRuleController.java`](../../backend/src/main/java/com/administrapochi/controllers/SettlementRuleController.java), [`SettlementRuleService.java`](../../backend/src/main/java/com/administrapochi/services/SettlementRuleService.java), [`SettlementRuleServiceImpl.java`](../../backend/src/main/java/com/administrapochi/services/SettlementRuleServiceImpl.java).

### Uso desde Settlement

Al crear, `SettlementServiceImpl` valida las asignaciones seleccionadas y llama:

`resolveApplicableRule(pochiId, assignments.size(), assignmentDate)`

El importe de la regla se almacena como `Settlement.expectedAmount`; no se recibe desde el cliente. Los cambios posteriores a Settlement validan contra el `expectedAmount` guardado y no vuelven a resolver ni recalcularlo.

**Fuentes:** [`SettlementServiceImpl.java`](../../backend/src/main/java/com/administrapochi/services/SettlementServiceImpl.java), [`Settlement.java`](../../backend/src/main/java/com/administrapochi/models/entities/Settlement.java).

## Resolución de reglas confirmada

El método `SettlementRuleServiceImpl.resolveApplicableRule()` aplica estos pasos:

1. Si se proporcionó `pochiId`, verifica que el Pochi exista.
2. Busca regla específica para ese Pochi y `shiftCount`, vigente en la fecha (`validFrom <= date` y `validTo IS NULL OR validTo >= date`).
3. Si existe regla específica aplicable, devuelve la primera; el query ordena `validFrom DESC`.
4. Si no existe, busca regla general (`pochi IS NULL`) con igual cantidad de turnos y vigencia.
5. Si no encuentra ninguna, lanza `NoApplicableSettlementRuleException`; no devuelve cero ni selecciona una regla fuera de vigencia.

Los límites de vigencia son inclusivos. El servicio de reglas valida rangos y solapamientos por ámbito (`pochiId` + `shiftCount`), y excluye la regla actual al validar un update. El repositorio implementa consultas separadas para reglas específicas, generales y detección de solapamiento.

**Fuentes:** [`SettlementRuleServiceImpl.java`](../../backend/src/main/java/com/administrapochi/services/SettlementRuleServiceImpl.java), [`SettlementRuleRepository.java`](../../backend/src/main/java/com/administrapochi/repositories/SettlementRuleRepository.java).

### Dependencias de cálculo

El importe esperado depende de:

- **Pochi:** determina si aplica una regla específica; si no, se usa la general.
- **Cantidad de turnos/asignaciones:** `assignments.size()`; el servicio valida que sean uno o dos turnos distintos.
- **Fecha de trabajo:** determina vigencia histórica.

No se usa el ID del conductor ni la identidad del turno para seleccionar la tarifa una vez validado el grupo; el resolver recibe el Pochi, el conteo y la fecha. Al crear un Settlement, las asignaciones deben pertenecer al mismo conductor, Pochi y fecha y tener shifts distintos.

## DTOs disponibles

`SettlementRuleResponse` expone `id`, `pochiId`, `pochiEconomicNumber`, `shiftCount`, `amount`, `validFrom`, `validTo`, `createdAt` y `updatedAt`.

Los DTOs de escritura describen altas/actualizaciones completas: `pochiId` opcional (NULL representa regla general), `shiftCount` de 1–2, `amount` positivo con hasta dos decimales, `validFrom` requerido y `validTo` opcional. El PATCH recibe solo `validTo`.

**No existe DTO de resultado de resolución**, pero el resolver retorna una entidad `SettlementRule` y `SettlementRuleMapper.toResponse()` ya permite mapearla al DTO de respuesta existente.

**Fuentes:** [`SettlementRuleResponse.java`](../../backend/src/main/java/com/administrapochi/models/dtos/settlementrules/SettlementRuleResponse.java), [`SettlementRuleCreateRequest.java`](../../backend/src/main/java/com/administrapochi/models/dtos/settlementrules/SettlementRuleCreateRequest.java), [`SettlementRuleUpdateRequest.java`](../../backend/src/main/java/com/administrapochi/models/dtos/settlementrules/SettlementRuleUpdateRequest.java), [`SettlementRuleValidToUpdateRequest.java`](../../backend/src/main/java/com/administrapochi/models/dtos/settlementrules/SettlementRuleValidToUpdateRequest.java), [`SettlementRuleMapper.java`](../../backend/src/main/java/com/administrapochi/models/mappers/SettlementRuleMapper.java).

## Vigencias e integridad histórica

- La consulta de aplicación compara fecha contra `validFrom` y `validTo` inclusivamente; `validTo = null` significa sin fecha de cierre.
- Crear y actualizar reglas rechaza intervalos inválidos y solapamientos del mismo Pochi/general y `shiftCount`.
- El endpoint de actualización completa permite cambiar importe y fechas; no se observa inmutabilidad automática de reglas históricas. El PATCH de `validTo` sí permite cerrar el intervalo de una regla.
- El `expectedAmount` ya persistido en un Settlement es una copia histórica: la actualización de Settlement conserva ese campo y no vuelve a consultar Settlement Rules.
- Preview y creación son dos operaciones separadas. Delegar ambas a la misma resolución garantiza la misma regla de negocio, pero no congela los datos entre llamadas si un administrador modifica reglas en ese intervalo. La respuesta del POST es el importe finalmente registrado.

## Permisos de consulta

**Confirmado en `SecurityConfiguration`:**

- Los `GET` de `/api/settlement-rules` y `/api/settlement-rules/{id}` no están en la lista de lecturas permitidas a ambos roles. La regla general para `/api/settlement-rules/**` exige `ADMIN`; por tanto, hoy también la lectura de reglas es solo para ADMIN.
- `POST`, `PUT`, `PATCH` y otros métodos de Settlements están sujetos a `ADMIN`; los `GET` de Settlements se permiten a `ADMIN` y `OWNER`.
- El controller de reglas no define una excepción de seguridad que amplíe el permiso de lectura.

Si una futura decisión funcional permite a `OWNER` crear Settlements, no podrá consultar por HTTP las reglas con el permiso actual. La operación de preview debería respetar el mismo modelo de autorización acordado para crear Settlements; no se debe exponer lectura de reglas globales a OWNER por inferencia.

**Fuente:** [`SecurityConfiguration.java`](../../backend/src/main/java/com/administrapochi/configurations/SecurityConfiguration.java).

## Alternativas evaluadas

| Alternativa | Viabilidad y cambios | Compatibilidad | Evaluación |
|---|---|---|---|
| **A. Reutilizar exclusivamente endpoints existentes** | El frontend consulta `GET /api/settlement-rules` con `shiftCount` y `validOn`; para reglas específicas puede además enviar `pochiId`. Luego tendría que seleccionar regla específica y hacer fallback a general. Sin cambios backend. | Sin cambios de contrato. | **Posible, no recomendada.** El filtro `pochiId` excluye reglas generales. Sin `pochiId`, el endpoint mezcla reglas generales y específicas, está paginado y no aplica prioridad. El cliente debe implementar la selección/fallback y paginar para garantizar que encuentra la general. Duplica negocio y puede divergir del resolver. Solo ADMIN puede hacer estas lecturas hoy. |
| **B. Exponer la resolución existente** | Añadir operación de consulta en `SettlementRuleController` que delegue en `SettlementRuleService.resolveApplicableRule()` y mapee con `SettlementRuleMapper.toResponse()`. El método de servicio, repositorio y lógica de prioridad/vigencia ya existen. No es necesario añadir DTO si se devuelve `SettlementRuleResponse`. | Endpoint nuevo y aditivo; no cambia contratos actuales. Seguridad actual ADMIN es coherente con Settlements de escritura ADMIN. | **Recomendada.** Reutiliza el resolver real, evita duplicar fallback y devuelve la misma regla que consume el POST. Para soportar un rol de escritura distinto en el futuro, revisar conjuntamente permisos de preview y create. |
| **C. Ampliar el GET de listado** | Se podrían ampliar sus filtros o alterar la semántica para que resuelva la regla aplicable. El GET actual ya filtra por Pochi, cantidad y vigencia, pero no implementa prioridad/fallback; para completarlo habría que agregar resolución y cambiar cómo responde esa consulta. | Agregar filtros sería compatible; cambiar resultado/semántica del listado puede romper consumidores que esperan `Page<SettlementRuleResponse>`. | **No recomendada.** No simplifica frente a B y mezcla una operación de resolución singular con un listado paginado. Si se cambia para delegar al resolver, equivale a introducir otra operación con semántica distinta en el GET. |

## Recomendación final

Usar **B**: una consulta HTTP de preview, de solo lectura, que invoque directamente `SettlementRuleService.resolveApplicableRule(pochiId, shiftCount, date)` y retorne la regla aplicable mapeada con el DTO existente. No agregar lógica de selección al frontend ni modificar el método que ya usa la creación.

Componentes que requerirían cambio en una implementación posterior:

1. `SettlementRuleController`: exponer la operación de consulta y validar los parámetros requeridos.
2. `SecurityConfiguration`: mantener el acceso ADMIN, consistente con los permisos actuales de escritura de Settlements; ampliar solo si se acuerda un rol distinto.
3. Pruebas del controller/servicio para regla específica, fallback general, fechas inclusivas y ausencia de regla.

No se requiere cambio a `SettlementRuleService`, `SettlementRuleServiceImpl`, `SettlementRuleRepository` ni `SettlementRuleMapper` para la lógica de resolución o mapeo: ya contienen lo necesario. El POST de Settlement sigue recalculando con el resolver y su respuesta debe considerarse definitiva si cambian las reglas entre preview y creación.

**Estado:** análisis completado. No se modificó código ni se creó endpoint/DTO.
