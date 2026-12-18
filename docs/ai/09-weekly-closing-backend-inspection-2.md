# Investigación complementaria: Weekly Closing

**Alcance:** análisis estático. No se modificaron pruebas ni datos; tampoco se ejecutaron pruebas. La restricción PostgreSQL instalada se toma como **dato confirmado por el usuario**, no como una consulta realizada durante esta investigación.

## 1. Resumen ejecutivo

- **CONFIRMADO:** Actualmente un día se considera resuelto con una asignación, aunque esta no tenga liquidación. La nueva regla aprobada todavía **no está implementada**.
- **CONFIRMADO:** Una liquidación puede cubrir una o dos asignaciones compatibles. El importe aceptado puede ser `$0`; si difiere del esperado, requiere justificación.
- **CONFIRMADO:** Existe un caso relevante: `DAY_OFF` puede coexistir con una asignación, pero impide crear su liquidación. La nueva regla no debe ignorar esa asignación.
- **CONFIRMADO:** Gastos, deudas y pagos no están protegidos por Weekly Closing. Por ello, los importes del reporte pueden cambiar después de `ADMIN_CLOSED` o `OWNER_CLOSED`.
- **CONFIRMADO:** Con la restricción PostgreSQL indicada, la reapertura Java es incompatible: conserva campos administrativos que la base exige nulos en `OPEN`.
- **PROPUESTA:** Ajustar la restricción mediante una migración controlada, conservando el comportamiento Java y la auditoría disponible. Esto **no proporciona por sí solo un historial completo** de cierres administrativos.

## 2. Validación actual de asignaciones y liquidaciones

**CONFIRMADO:** `WeeklyClosingServiceImpl.toResponse()` consulta asignaciones y estados diarios por Pochi y fecha. Cualquier asignación cuenta como resolución del día, sin consultar settlements.

`closeByAdmin()` exige esa completitud antes de cambiar el estado, pero no valida cobertura de liquidaciones. Si faltan días, devuelve todos los pares Pochi/fecha mediante `WeeklyClosingIncompleteException`.

Fuentes: [WeeklyClosingServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/WeeklyClosingServiceImpl.java#L98), [PochiAssignmentRepository.java](../../backend/src/main/java/com/administrapochi/repositories/PochiAssignmentRepository.java#L43).

## 3. Diferencias respecto a la nueva regla

| Escenario | Comportamiento actual | Decisión aprobada |
|---|---|---|
| Sin asignación ni estado | Rechaza cierre. | Rechazar. |
| Asignación sin settlement | La asignación resuelve el día. | Rechazar si requiere liquidación. |
| Dos turnos, solo uno liquidado | Las asignaciones resuelven el día. | Rechazar por el turno sin cobertura. |
| Settlement válido de `$0` | Permitido, con justificación si difiere del esperado. | Permitir respetando las reglas existentes. |
| Deuda por faltante | Weekly Closing no la genera. | No generarla automáticamente. |

**PROPUESTA:** Validar independientemente:

1. Días sin actividad ni estado válido.
2. Asignaciones incluidas en el snapshot que no tengan vínculo con settlement.
3. Datos inconsistentes que las reglas existentes no permitan considerar válidos.

La comprobación debe hacerse por **ID de asignación**, no por cantidad de settlements: uno compartido puede cubrir dos turnos.

### Interacción con `DAY_OFF`

**CONFIRMADO:** `DAY_OFF` permite coexistencia con asignaciones, pero `validateFinancialOperationAllowed()` rechaza crear un settlement cuando existe cualquier estado diario. En ese caso, la asignación puede quedar sin forma de liquidarse mientras permanezca el estado.

Esto requiere una decisión funcional antes de implementar la nueva regla; no conviene tratar automáticamente la asignación como liquidada ni eliminar el estado. [PochiDailyStatusPolicy.java](../../backend/src/main/java/com/administrapochi/services/PochiDailyStatusPolicy.java#L30).

## 4. Relación real entre asignaciones, turnos y liquidaciones

**CONFIRMADO:**

- Cada `PochiAssignment` representa un Pochi, conductor, fecha y turno `MORNING` o `AFTERNOON`. `FULL_DAY` en creación produce dos asignaciones.
- Una liquidación referencia una o dos asignaciones diferentes. Si son dos, deben tener el mismo conductor, Pochi y fecha, con turnos distintos.
- También pueden registrarse liquidaciones independientes por turno.
- Una asignación no puede pertenecer a más de un settlement: existe validación de servicio y restricción de unicidad en la relación.
- Una asignación referenciada por settlement o cargo no puede modificarse ni eliminarse mediante el servicio de asignaciones.
- El settlement guarda `expectedAmount` y `acceptedAmount`. No se identificó un estado de settlement `PENDING`, `CANCELLED` o equivalente: se modifica o elimina.
- Su modificación y eliminación se rechazan si ya está asociado a un cargo administrativo; además aplica el bloqueo semanal.
- Para crear un settlement debe existir una regla aplicable para Pochi, fecha y cantidad de turnos.

Fuentes: [SettlementServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/SettlementServiceImpl.java#L56), [Settlement.java](../../backend/src/main/java/com/administrapochi/models/entities/Settlement.java#L35), [SettlementPochiAssignmentReferencePolicy.java](../../backend/src/main/java/com/administrapochi/services/SettlementPochiAssignmentReferencePolicy.java#L12).

**Importe y justificación:** el backend acepta `acceptedAmount >= 0`. Exige motivo cuando el importe aceptado es **distinto**, tanto inferior como superior al esperado; no únicamente cuando es inferior. [SettlementServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/SettlementServiceImpl.java#L241).

## 5. Información disponible para el frontend

| Necesidad | Contrato actual |
|---|---|
| Días sin actividad | **CONFIRMADO:** `unresolvedDays` en Weekly Closing. |
| Asignaciones sin settlement | **PARCIAL:** el reporte contiene asignaciones y settlement asociado, además de advertencias para determinados casos; Weekly Closing no devuelve una lista específica. |
| Settlement incompleto o inválido | **NO ENCONTRADO:** estado general o lista de errores en Weekly Closing. Los DTOs de settlement exponen importes y motivo, pero no una evaluación integral. |

**CONFIRMADO:** El reporte genera `ASSIGNMENT_WITHOUT_SETTLEMENT` para asignaciones consideradas trabajadas. La lógica da prioridad al estado diario; por ello, no debe suponerse que esa advertencia cubre el caso `DAY_OFF` más asignación. [WeeklyReportAssembler.java](../../backend/src/main/java/com/administrapochi/services/WeeklyReportAssembler.java#L112).

**PROPUESTA:** Exponer por separado los días sin actividad y las asignaciones sin liquidación, incluyendo al menos Pochi, fecha, turno e ID de asignación. Sería un contrato nuevo o ampliado; no existe actualmente como respuesta de cierre.

## 6. Bloqueos financieros actuales

La política existente bloquea por **Pochi incluido en snapshot + fecha dentro de semana + estado `ADMIN_CLOSED` u `OWNER_CLOSED`**. No consulta directamente el OWNER actual. El error común es `409`.

| Dominio | Protección actual |
|---|---|
| Assignments | Crear, modificar y eliminar; modificación comprueba origen y destino. |
| Daily Status | Crear, modificar y eliminar. |
| Settlements | Crear, modificar y eliminar. |
| Administration Charges | Crear. No se identificaron edición o eliminación en el servicio inspeccionado. |
| Expenses | No se identificó bloqueo semanal para crear, editar o cancelar. |
| Driver Debts | No se identificó bloqueo semanal para crear o cancelar. |
| Debt Payments | No se identificó bloqueo semanal al registrar pagos. |

Fuentes: [WeeklyClosingMovementLockPolicy.java](../../backend/src/main/java/com/administrapochi/services/WeeklyClosingMovementLockPolicy.java#L14), [ExpenseServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/ExpenseServiceImpl.java#L108), [DriverDebtServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/DriverDebtServiceImpl.java#L119).

## 7. Bloqueos adicionales necesarios

### Expenses

**CONFIRMADO:** El período del gasto es `expenseDate`. El reporte considera gastos activos asociados a Pochis incluidos en el snapshot. La edición puede cambiar fecha, Pochi, importe y tipo; la cancelación lo excluye del reporte. Se permiten fechas retroactivas. Existen gastos sin Pochi; el reporte no los incorpora al total del Pochi y emite una advertencia en el preview administrativo.

**PROPUESTA:** Proteger creación y cancelación según Pochi y fecha; para edición, comprobar tanto la situación anterior como la nueva. Debe decidirse el tratamiento de gastos sin Pochi o compartidos, porque no existe una atribución automática inequívoca al OWNER en el reporte actual.

Fuentes: [UpdateExpenseRequest.java](../../backend/src/main/java/com/administrapochi/models/dtos/expenses/UpdateExpenseRequest.java#L17), [ReportReadRepository.java](../../backend/src/main/java/com/administrapochi/repositories/ReportReadRepository.java#L99).

### Driver Debts

**CONFIRMADO:** Una deuda tiene `debtDate`, importe y settlement opcional. Si tiene settlement, este permite determinar el Pochi y las asignaciones de origen. Se puede crear retroactivamente; solo una deuda `PENDING` sin pagos puede cancelarse.

**PROPUESTA:** Proteger operaciones que alteren la deuda del período cerrado, resolviendo su atribución de forma coherente con el reporte. La política para deudas sin settlement requiere decisión funcional.

### Debt Payments

**CONFIRMADO:** El ingreso se atribuye a la semana de `paymentDate`, mientras que el OWNER/Pochi se relaciona con el origen de la deuda. Hay pagos parciales; el registro comprueba saldo y bloquea la fila de deuda para serializar pagos concurrentes sobre ella.

**PROPUESTA:** Comprobar la **semana del pago**, no rechazarlo solo porque la deuda se originó en una semana cerrada. Así un pago legítimo de deuda antigua puede registrarse en una semana abierta.

## 8. Riesgos de deudas y pagos de períodos anteriores

- **CONFIRMADO:** El reporte atribuye el origen priorizando snapshots de la semana de origen; si no existen, usa propiedad actual. Snapshots históricos conflictivos pueden impedir la atribución.
- **CONFIRMADO:** Crear posteriormente un cierre histórico puede cambiar la atribución que antes dependía de propiedad actual. Una transferencia también puede alterar visibilidad o atribución.
- **CONFIRMADO:** La API admite deudas sin settlement, pero las consultas del reporte hacen `JOIN` con settlement: esas deudas y sus pagos no aparecen por esa vía.
- **CONFIRMADO:** El detalle de la deuda usa la suma de **todos** sus pagos para calcular `currentBalance`. Un pago de una semana posterior puede cambiar el saldo mostrado al consultar la semana de origen, aunque el pago aparezca en la semana posterior.

Fuentes: [ReportReadRepository.java](../../backend/src/main/java/com/administrapochi/repositories/ReportReadRepository.java#L23), [ReportsService.java](../../backend/src/main/java/com/administrapochi/services/ReportsService.java#L76).

## 9. Estabilidad de importes del reporte

**CONFIRMADO:** El reporte y su historial vuelven a consultar datos; no se identificó una fotografía financiera inmutable.

Pueden cambiar por:

- Alta, edición, cambio de fecha/Pochi o cancelación retroactiva de gastos.
- Alta o cancelación retroactiva de deudas y registro retroactivo de pagos.
- Pagos posteriores que cambian el saldo actual mostrado de una deuda anterior.
- Transferencias o creación posterior de snapshots históricos que cambien atribución o visibilidad.
- Carreras entre cierre y movimientos: el cierre bloquea su fila, pero no se identificó coordinación completa de todos los escritores con ese bloqueo.

`totalToOwner` se calcula con settlements aceptados más pagos, menos cargos y gastos; las deudas nuevas se informan, pero no se restan adicionalmente. [WeeklyReportAssembler.java](../../backend/src/main/java/com/administrapochi/services/WeeklyReportAssembler.java#L151).

**PROPUESTA:** Bloqueos coherentes y coordinados pueden proteger importes, pero por sí solos no congelan necesariamente saldos actuales, atribuciones, etiquetas o la representación completa del reporte.

Una **fotografía financiera** es una alternativa, no una obligación establecida:

- **Ventajas:** conserva lo presentado y aceptado, incluso si cambian datos posteriores.
- **Costos/riesgos:** definir momento de captura, detalle y totales, versionado tras reapertura, integridad transaccional y reconciliación con movimientos.
- **Dependencia funcional:** decidir si debe preservarse solo `totalToOwner` o el reporte completo, incluidos saldos y advertencias.

## 10. Diagnóstico PostgreSQL/Java

**CONFIRMADO:** `WeeklyClosingServiceImpl.reopen()`:

1. Bloquea el cierre y exige `ADMIN_CLOSED`.
2. Guarda actor, fecha y motivo de reapertura.
3. Cambia `status` a `OPEN`.
4. Conserva `adminClosedBy` y `adminClosedAt`.
5. Ejecuta las operaciones en una transacción.

[WeeklyClosingServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/WeeklyClosingServiceImpl.java#L216).

La restricción instalada indicada por el usuario exige ambos campos nulos para `OPEN`; por tanto, el cambio de estado con campos conservados viola esa condición. La transacción no debería completar la reapertura ni conservar parcialmente su evento si falla al persistir. **No se ejecutó el caso ni se verificó la respuesta HTTP real.**

- [ScriptV1.sql](../../SQL/ScriptV1.sql#L901) permite campos administrativos en `OPEN`: coincide con Java.
- [administrapochi_clean_baseline.sql](../../SQL/administrapochi_clean_baseline.sql#L408) exige campos nulos: coincide con la restricción instalada reportada.
- **NO ENCONTRADO:** migración posterior que reconcilie ambas definiciones en las áreas revisadas.
- Ambos scripts contienen restricciones adicionales para estado, fechas, cierre del OWNER y motivo de reapertura.

### Auditoría real

**CONFIRMADO:** La reapertura registra quién, cuándo y por qué. **No guarda una copia del actor ni fecha del cierre administrativo anterior** en cada evento. Los campos del cierre representan el último cierre administrativo y se sobrescriben al cerrar de nuevo. [WeeklyClosingReopen.java](../../backend/src/main/java/com/administrapochi/models/entities/WeeklyClosingReopen.java#L22).

## 11. Comparación de soluciones de reapertura

| Aspecto | A: limpiar campos al reabrir | B: ajustar restricción |
|---|---|---|
| Compatibilidad Java | Requiere cambiar servicio. | Compatible con comportamiento actual. |
| Auditoría | Pierde actor y fecha del cierre anterior, pues reapertura no los copia. | Conserva los últimos datos hasta el siguiente cierre. |
| DTO y reportes | En `OPEN`, los campos pasarían a `null`. | Pueden seguir mostrando el último cierre incluso en `OPEN`. |
| Integridad | Mantiene semántica de «cierre vigente». | Debe definir claramente semántica de «último cierre» y evitar pares parcialmente nulos. |
| Migración | Evita cambiar esa restricción, pero cambia comportamiento y documentación esperada. | Requiere migración controlada y verificar datos existentes. |
| Auditoría completa | No la proporciona. | Tampoco la proporciona: un recierre sobrescribe los campos. |

## 12. Recomendación técnica

**PROPUESTA:** Preferir **B**, mediante migración controlada que permita conservar el par de campos en `OPEN`, manteniendo obligatorios ambos en estados cerrados y evitando combinaciones parciales. Es la opción más alineada con Java y con la regla documentada de conservar el último cierre.

Antes de aplicarla: comprobar datos existentes, definir estrategia de despliegue y reversión y probar reapertura/recierre en PostgreSQL. Si se requiere historia completa de cada cierre administrativo, eso necesita una decisión y mecanismo adicionales; B no la crea.

## 13. Pruebas existentes y faltantes

**CONFIRMADO por lectura, no por ejecución:**

- Días faltantes y cierre completo: [WeeklyClosingServiceImplTest.java](../../backend/src/test/java/com/administrapochi/services/WeeklyClosingServiceImplTest.java#L306).
- Settlement para dos turnos y settlement individual: [SettlementServiceImplTest.java](../../backend/src/test/java/com/administrapochi/services/SettlementServiceImplTest.java#L114).
- Justificación y rechazo de importe negativo: [SettlementServiceImplTest.java](../../backend/src/test/java/com/administrapochi/services/SettlementServiceImplTest.java#L249).
- Reapertura, actor, motivo y múltiples eventos; cierre definitivo y transferencia: [WeeklyClosingServiceImplTest.java](../../backend/src/test/java/com/administrapochi/services/WeeklyClosingServiceImplTest.java#L614).
- Bloqueos v1 mediante mocks; visibilidad y cierre OWNER mediante integración: [OwnerScopeIntegrationTest.java](../../backend/src/test/java/com/administrapochi/controllers/OwnerScopeIntegrationTest.java#L340).

**NO ENCONTRADO específicamente:**

1. Cierre rechazado por asignación sin settlement.
2. `$0` aceptado con justificación y `$0` sin motivo cuando corresponde.
3. Cobertura de ambos turnos por un settlement dentro de Weekly Closing.
4. Escenario A completo / B incompleto para la misma semana.
5. Bloqueos de gastos, deudas y pagos por cierre.
6. Pago de deuda antigua en semana abierta bajo la nueva política.
7. Reapertura y recierre contra PostgreSQL con la restricción migrada.
8. Estabilidad de importes y saldos tras operaciones históricas y transferencias.
9. Carreras reales entre cierre, reapertura y movimientos.
10. Caso `DAY_OFF` más asignación pendiente de settlement.

## 14. Cambios backend potencialmente necesarios

**PROPUESTA, sin implementar:**

1. Añadir comprobación de cobertura de settlements a la validación transaccional de cierre.
2. Incorporar bloqueo de gastos, deudas y pagos por período y atribución apropiados, incluyendo origen y destino cuando una edición mueve un gasto.
3. Coordinar transaccionalmente cierre y escritores para evitar cambios concurrentes entre validación y cierre.
4. Resolver atribución de movimientos sin origen inequívoco y transferencias.
5. Migrar la restricción de reapertura y validar PostgreSQL.
6. Si se exige informar pendientes por categoría, ampliar la respuesta o proporcionar una capacidad de lectura apropiada.
7. Si se exige reproducción exacta de lo aceptado, definir y conservar una fotografía o versión financiera.

## 15. Decisiones funcionales pendientes

- Tratamiento de `DAY_OFF` con asignación: cómo corregir la coexistencia sin descartar trabajo ni estados automáticamente.
- Qué asignaciones, si alguna, están exentas de liquidación.
- Tratamiento de gastos compartidos y deudas/pagos sin settlement de origen.
- Política de transferencias y de cierres históricos creados después del movimiento.
- Alcance de lo «definitivo»: solo total, todos los importes, saldos de deuda al corte o reporte completo.
- Regla de corrección después de `OWNER_CLOSED`.
- Necesidad de historial completo de cada cierre administrativo, más allá del último.
- Semántica de los datos administrativos mostrados en un cierre reabierto.

## Conclusión

1. **Asignaciones sin liquidación:** agregar validación por cada asignación del snapshot y rechazar el cierre si no está cubierta por un settlement válido.
2. **Importes definitivos:** ampliar bloqueos por período y OWNER, coordinar concurrencia y resolver atribución e información histórica; determinar si además se requiere fotografía financiera.
3. **Reapertura PostgreSQL:** preferir una migración controlada de la restricción para preservar el último cierre administrativo, sin afirmar que esto resuelve la auditoría completa.
4. **Decisiones necesarias:** especialmente `DAY_OFF` con asignación, gastos compartidos, deudas sin origen, transferencias y alcance exacto de la estabilidad.
5. **Sin cambiar rutas REST:** pueden incorporarse validaciones, bloqueos y migración manteniendo rutas y cuerpos existentes, aunque cambiarán los casos de éxito y error.
6. **Con adaptación frontend:** serían necesarios cambios si se desea mostrar pendientes financieros diferenciados, nuevos errores estructurados o una fotografía financiera.

No se implementó ninguna solución.
