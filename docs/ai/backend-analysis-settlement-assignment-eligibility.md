# Análisis backend: elegibilidad de Pochi Assignments para Settlements

**Incremento:** 07 — Settlements Management  
**Fecha:** 2026-12-10  
**Alcance:** análisis complementario del código vigente sobre filtros, relación entre asignaciones y liquidaciones y alternativas para seleccionar asignaciones disponibles. No se modificó código.

## Conclusión

**Recomendación: Alternativa A — usar los endpoints existentes.** Para la combinación seleccionada de fecha, Pochi y conductor:

1. Consultar asignaciones con `GET /api/pochi-assignments?assignmentDate=...&pochiId=...&driverId=...`.
2. Consultar liquidaciones con `GET /api/settlements?workDate=...&pochiId=...&driverId=...`.
3. Reunir los `id` de `pochiAssignments` en las liquidaciones de la respuesta y excluir de la selección las asignaciones con esos IDs.

Los filtros de cada endpoint se combinan con AND y la respuesta Settlement contiene las asignaciones relacionadas. Las restricciones existentes limitan a un máximo de dos asignaciones (los turnos `MORNING` y `AFTERNOON`) para una misma combinación de fecha, Pochi y conductor; ambas consultas son paginadas, con tamaño predeterminado 20. Por tanto, en el flujo de selección acotado a esa combinación, no se necesita recorrer un historial completo.

La lista indica disponibilidad observada al consultarla, no reserva la asignación. El POST de Settlement sigue siendo autoridad y valida de nuevo; si otra operación liquida la asignación antes de guardar, el frontend debe refrescar la lista y mostrar el conflicto.

## Comportamiento actual confirmado

### Endpoint y composición de filtros

`GET /api/pochi-assignments` acepta `assignmentDate`, `startDate`, `endDate`, `driverId`, `pochiId`, `shift` y los parámetros `Pageable`. La fecha exacta no se puede combinar con rango; `endDate` no puede ser anterior a `startDate`. El service construye una `Specification` agregando cada filtro no nulo mediante AND, incluida la restricción de alcance por Pochi del rol Owner. La paginación predeterminada es 20, ordenada por `assignmentDate DESC`.

El controller no tiene filtro de Settlement. El endpoint de liquidaciones sí acepta `workDate`, `workDateFrom`, `workDateTo`, `driverId` y `pochiId`; también combina los filtros presentes con AND y aplica alcance por Owner. `workDate` exacta no se combina con rango. Su tamaño predeterminado es 20, orden `workDate DESC`.

**Fuentes:** [`PochiAssignmentController.java`](../../backend/src/main/java/com/administrapochi/controllers/PochiAssignmentController.java), [`PochiAssignmentServiceImpl.java`](../../backend/src/main/java/com/administrapochi/services/PochiAssignmentServiceImpl.java), [`SettlementController.java`](../../backend/src/main/java/com/administrapochi/controllers/SettlementController.java), [`SettlementServiceImpl.java`](../../backend/src/main/java/com/administrapochi/services/SettlementServiceImpl.java), [`OwnerScope.java`](../../backend/src/main/java/com/administrapochi/services/OwnerScope.java).

### Datos de asignación y relación

- `PochiAssignmentResponse` devuelve `id`, `assignmentDate`, `shift`, `pochiId`, `pochiIdentifier`, `driverId`, `driverName`, `notes` y auditoría. No incluye estado de liquidación ni un `settlementId`.
- `PochiAssignment` no tiene campo ni relación JPA hacia `Settlement`.
- La relación está definida del otro lado: `Settlement.pochiAssignments` es `@ManyToMany` por la tabla `settlement_assignments`.
- Esa tabla declara `UNIQUE(pochi_assignment_id)`: una asignación no puede pertenecer a más de un Settlement.
- `PochiAssignment` declara unicidad por `(assignment_date, pochi_id, shift)` y `(assignment_date, driver_id, shift)`. `Shift` solo define `MORNING` y `AFTERNOON`, de modo que para la misma fecha, Pochi y conductor existen como máximo dos asignaciones distintas.
- `SettlementResponse` incluye `pochiAssignments: List<PochiAssignmentResponse>`, así que los IDs ya liquidados pueden observarse al consultar Settlement.

**Fuentes:** [`PochiAssignment.java`](../../backend/src/main/java/com/administrapochi/models/entities/PochiAssignment.java), [`PochiAssignmentResponse.java`](../../backend/src/main/java/com/administrapochi/models/dtos/pochiassignments/PochiAssignmentResponse.java), [`Settlement.java`](../../backend/src/main/java/com/administrapochi/models/entities/Settlement.java), [`SettlementResponse.java`](../../backend/src/main/java/com/administrapochi/models/dtos/settlements/SettlementResponse.java), [`Shift.java`](../../backend/src/main/java/com/administrapochi/models/enums/Shift.java).

### Comprobación interna y elegibilidad al crear

- `SettlementRepository.findSettledAssignmentIds(ids)` devuelve los IDs que ya aparecen en la relación Settlement–Assignment. `SettlementServiceImpl.validateAssignmentsAvailable()` lo usa antes de guardar.
- `SettlementRepository.findByPochiAssignmentIds(ids)` recupera settlements y asignaciones para un grupo de IDs; ya es consumido por `AdministrationChargeServiceImpl`.
- Ninguna de esas consultas tiene ruta HTTP propia; son capacidades internas, no contratos accesibles directamente desde el frontend.
- El service valida que el request tenga una o dos IDs distintas, que todas existan, que coincidan conductor/Pochi/fecha y que los turnos sean distintos.
- La restricción UNIQUE de la tabla de relación es la protección final ante concurrencia. Si falla al persistir, el service traduce la violación reconocida a `PochiAssignmentAlreadySettledException`.
- También se valida que la fecha no esté bloqueada por Weekly Closing, que no exista estado diario que impida la operación financiera y que haya Settlement Rule aplicable para la cantidad de asignaciones y fecha.
- Al actualizar o eliminar una asignación, `SettlementPochiAssignmentReferencePolicy` comprueba si está referenciada por una liquidación o por un cargo administrativo; el service rechaza la mutación de asignaciones referenciadas. Esto protege datos históricos, pero no sustituye el filtro de elegibilidad del selector.

**Fuentes:** [`SettlementRepository.java`](../../backend/src/main/java/com/administrapochi/repositories/SettlementRepository.java), [`SettlementServiceImpl.java`](../../backend/src/main/java/com/administrapochi/services/SettlementServiceImpl.java), [`PochiAssignmentServiceImpl.java`](../../backend/src/main/java/com/administrapochi/services/PochiAssignmentServiceImpl.java), [`SettlementPochiAssignmentReferencePolicy.java`](../../backend/src/main/java/com/administrapochi/services/SettlementPochiAssignmentReferencePolicy.java), [`PochiDailyStatusPolicy.java`](../../backend/src/main/java/com/administrapochi/services/PochiDailyStatusPolicy.java), [`WeeklyClosingMovementLockPolicy.java`](../../backend/src/main/java/com/administrapochi/services/WeeklyClosingMovementLockPolicy.java).

## Alternativas evaluadas

| Alternativa | Viabilidad y cambios | Compatibilidad | Eficiencia | Riesgos |
|---|---|---|---|---|
| **A. Usar solo endpoints existentes** | Viable. Consultar asignaciones y settlements por la misma fecha, Pochi y conductor; excluir IDs presentes en `SettlementResponse.pochiAssignments`. No requiere cambios backend; el cliente debe consumir también `/api/settlements`. | Sin cambios de contrato. | Dos lecturas paginadas y pequeñas para la combinación seleccionada; las restricciones de unicidad y los dos turnos acotan el resultado. | Es una fotografía no reservada; puede quedar obsoleta por concurrencia. La selección solo debe habilitar guardar tras cargar ambas consultas correctamente. |
| **B. Filtro opcional de Settlement en `GET /api/pochi-assignments`** | Viable. Extender controller y service con el filtro y aplicar la exclusión en consulta de base de datos. El repositorio ya ofrece `JpaSpecificationExecutor`; se puede añadir un `NOT EXISTS` correlacionado con `Settlement.pochiAssignments` en la Specification o una consulta equivalente. Añadir pruebas del filtro y combinaciones. | Aditiva si el filtro es opcional; clientes actuales mantienen el resultado de hoy si no lo envían. | Una llamada de asignaciones con estado ya resuelto en base de datos; es más eficiente y general para listados amplios. | La asociación es unidireccional desde Settlement, por lo que la condición correlacionada requiere cuidado. Filtrar después de paginar sería incorrecto; debe aplicarse antes de obtener el Page. |
| **C. Agregar información de liquidación al DTO de asignación** | Viable para mostrar un indicador o referencia. Requiere extender `PochiAssignmentResponse` y adaptar mapping/servicio para resolver estado; para evitar N+1, consultar en lote los IDs asociados en la página, reutilizando `findSettledAssignmentIds`. | Campo JSON aditivo, usualmente compatible con consumidores existentes; sí exige actualizar tipos/consumidores frontend. | Una consulta de estado por página, si se hace por lote; una consulta por fila sería ineficiente. No reduce por sí misma el conjunto o el coste de todas las páginas. | Devuelve información derivada del vínculo Settlement, pero el consumidor aún debe filtrar. La respuesta puede quedar obsoleta antes del POST. |
| **D. Endpoint especializado de asignaciones disponibles** | Viable si el flujo requiere una consulta de elegibilidad como operación propia. Requiere controller/service y consulta de repositorio que filtre por fecha, Pochi, conductor y relación ausente; podría reutilizar `PochiAssignmentResponse`. | Nuevo contrato, sin romper endpoints actuales. | Una consulta especializada puede resolver y paginar los candidatos en base de datos; resulta eficiente para listas amplias. | Es más superficie/API que A o B para una selección ya acotada; duplicaría parámetros/reglas si no se apoya en mecanismos compartidos. |

## Recomendación técnica

Empezar con **A**. El frontend ya conoce de antemano la fecha, el Pochi y el conductor, y las dos APIs existentes permiten consultar exactamente ese grupo. La respuesta de Settlements contiene los IDs de las asignaciones asociadas, y la unicidad de asignación por turno limita el conjunto del grupo a dos; esto evita traer todo el historial y no requiere cambio de backend.

Implementar el selector como una consulta combinada: mostrar candidatos solo cuando ambas respuestas se hayan cargado; excluir IDs liquidadas; representar carga/error por separado; y volver a consultar tras conflictos de creación. El backend mantiene la validación definitiva y la integridad concurrente.

Si luego se necesita una bandeja general, filtrable y paginada de asignaciones pendientes sin seleccionar antes un grupo concreto, reconsiderar **B** (un filtro opcional del listado, aplicado en base de datos). **C** solo añade datos al DTO y no resuelve el filtrado. **D** queda para una necesidad funcional diferenciada que justifique un recurso propio.

## Archivos potencialmente involucrados si se cambia el backend

La recomendación A no requiere cambios backend. Si se aprobara otra alternativa:

- **B:** [`PochiAssignmentController.java`](../../backend/src/main/java/com/administrapochi/controllers/PochiAssignmentController.java), [`PochiAssignmentService.java`](../../backend/src/main/java/com/administrapochi/services/PochiAssignmentService.java), [`PochiAssignmentServiceImpl.java`](../../backend/src/main/java/com/administrapochi/services/PochiAssignmentServiceImpl.java), y pruebas del service/controller; usar Specification/repository para excluir en base de datos.
- **C:** [`PochiAssignmentResponse.java`](../../backend/src/main/java/com/administrapochi/models/dtos/pochiassignments/PochiAssignmentResponse.java), [`PochiAssignmentMapper.java`](../../backend/src/main/java/com/administrapochi/models/mappers/PochiAssignmentMapper.java), `PochiAssignmentServiceImpl` y [`SettlementRepository.java`](../../backend/src/main/java/com/administrapochi/repositories/SettlementRepository.java) para consulta en lote, con pruebas.
- **D:** controller y service nuevos o extensión explícita del módulo Assignments, consulta en repositorio (posiblemente [`PochiAssignmentRepository.java`](../../backend/src/main/java/com/administrapochi/repositories/PochiAssignmentRepository.java)), además de pruebas y contrato/DTO solo si la respuesta no puede reutilizar el existente.

**Estado:** análisis completado. Sin cambios de código ni implementación.
