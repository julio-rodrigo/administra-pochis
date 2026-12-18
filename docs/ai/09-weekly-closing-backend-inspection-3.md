# Investigación complementaria: estados diarios y cierre semanal

**Alcance:** análisis estático de estados diarios y su relación con asignaciones, liquidaciones, Weekly Closing y reportes. No se modificaron código, pruebas ni datos; no se ejecutaron pruebas ni se consultó la base de datos. Este archivo contiene el informe solicitado.

**Criterio:** el código describe el comportamiento actual; las reglas funcionales aprobadas por el usuario describen el comportamiento esperado. La existencia de datos históricos inconsistentes no se verificó.

## A. Resumen ejecutivo

- **CONFIRMADO:** `DAY_OFF` puede coexistir con asignaciones y no permite crear settlements. Una asignación con `DAY_OFF` y sin settlement se considera resuelta para el cierre, conforme al escenario aprobado.
- **CONFIRMADO:** `UNION_REST` y `NOT_WORKED` rechazan asignaciones en ambos sentidos durante la creación y modificación normal de registros.
- **CONFIRMADO:** Weekly Closing considera resuelta cualquier fecha con asignación o estado, sin comprobar settlements ni incompatibilidades. Por tanto, una asignación sin estado y sin settlement se considera resuelta incorrectamente conforme a la nueva regla.
- **CONFIRMADO:** Si datos históricos o externos contuvieran `UNION_REST` o `NOT_WORKED` junto con asignaciones, el cálculo de cierre los consideraría resueltos; no se verificó que existan esos registros.
- **CONFIRMADO:** Reports conserva `DAY_OFF`, las asignaciones asociadas y un settlement ausente como `null`; no exige settlement para ese día ni genera el aviso de asignación sin liquidación correspondiente a un día trabajado sin estado.
- **ACLARACIÓN:** La decisión funcional posterior resuelve la duda registrada en la [inspección anterior](./09-weekly-closing-backend-inspection-2.md): la prohibición de crear settlements en `DAY_OFF` es compatible con el comportamiento documentado y no debe tratarse como un defecto solo porque la asignación permanezca sin liquidación.

## B. Significado y comportamiento actual de cada estado diario

| Estado | Significado aprobado | Comportamiento confirmado |
|---|---|---|
| `DAY_OFF` | Se regala el día al conductor; puede haber asignación y no se requiere settlement. | Permite asignaciones; bloquea crear settlement y cargo administrativo. El comentario es opcional. |
| `UNION_REST` | El Pochi no trabajó. | Rechaza asignaciones y creación de settlement o cargo administrativo. Comentario opcional. |
| `NOT_WORKED` | El Pochi no trabajó. | Rechaza asignaciones y creación de settlement o cargo administrativo. Exige comentario no blanco. |

**DOCUMENTADO:** El documento específico de estados establece además que `DAY_OFF` no genera settlement ni cargo administrativo, incluso cuando hay asignación. [pochi_daily_status.md](../backend-modules/pochi_daily_status.md#L91).

**CONFIRMADO:** El modelo contiene `pochiId`, `statusDate`, estado y comentario, sin campo de turno. Hay unicidad por Pochi/fecha. El esquema declara los tres valores y exige comentario para `NOT_WORKED`. No establece una restricción entre las tablas de estados y asignaciones. [PochiDailyStatus.java](../../backend/src/main/java/com/administrapochi/models/entities/PochiDailyStatus.java#L31), [administrapochi_clean_baseline.sql](../../SQL/administrapochi_clean_baseline.sql#L360).

**CONFIRMADO:** La creación valida Pochi, fecha, estado, comentario, unicidad y compatibilidad; la modificación valida la fecha anterior y nueva contra el cierre y vuelve a comprobar compatibilidad y unicidad. La eliminación comprueba el bloqueo semanal. Las mutaciones están protegidas para `ADMIN_CLOSED` y `OWNER_CLOSED` cuando el Pochi y fecha están en el snapshot afectado. [PochiDailyStatusServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/PochiDailyStatusServiceImpl.java#L50), [WeeklyClosingMovementLockPolicy.java](../../backend/src/main/java/com/administrapochi/services/WeeklyClosingMovementLockPolicy.java#L14).

## C. Compatibilidad con Pochi Assignments

**CONFIRMADO:** Las reglas se verifican en ambos sentidos:

1. Al crear o actualizar un estado a `UNION_REST` o `NOT_WORKED`, el servicio rechaza asignaciones existentes del Pochi y fecha. Para `DAY_OFF` las permite.
2. Al crear o actualizar una asignación, la política permite `DAY_OFF` y rechaza `UNION_REST` y `NOT_WORKED` en el destino.

Fuentes: [PochiDailyStatusServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/PochiDailyStatusServiceImpl.java#L172), [PochiDailyStatusPolicy.java](../../backend/src/main/java/com/administrapochi/services/PochiDailyStatusPolicy.java#L30), [PochiAssignmentServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/PochiAssignmentServiceImpl.java#L69).

**CONFIRMADO:** Pueden existir dos asignaciones en un día, una `MORNING` y otra `AFTERNOON`. El estado es por Pochi/fecha, no por turno; por tanto, con dos asignaciones `DAY_OFF` se relaciona técnicamente con el día completo. El código no registra una exención separada para cada conductor o turno.

**NO ENCONTRADO:** evidencia de que existan registros históricos incompatibles. Son técnicamente posibles si proceden de datos anteriores, importaciones o escrituras que eviten los servicios; el esquema inspeccionado no impone la exclusión entre tablas.

### Concurrencia

**CONFIRMADO:** Las mutaciones de estados y asignaciones utilizan un bloqueo pesimista sobre el Pochi antes de verificar compatibilidad; las actualizaciones que involucran dos Pochis adquieren locks en orden. Esto protege la comprobación entre operaciones que siguen ese protocolo. [PochiRepository.java](../../backend/src/main/java/com/administrapochi/repositories/PochiRepository.java#L14), [PochiDailyStatusPolicy.java](../../backend/src/main/java/com/administrapochi/services/PochiDailyStatusPolicy.java#L20).

**Riesgo:** el cierre bloquea la fila del cierre, no se identificó un protocolo común completo entre esa operación y todos los escritores de movimientos. Por ejemplo, la creación de asignación consulta el bloqueo semanal antes de adquirir el lock del Pochi. No se encontró una prueba de concurrencia real que demuestre la ausencia de carreras con el cierre.

## D. Compatibilidad con Settlements

**CONFIRMADO:**

- `SettlementServiceImpl.create()` rechaza crear un settlement si hay cualquiera de los tres estados diarios; esto incluye un settlement de `$0` con `DAY_OFF`.
- Registrar o actualizar un estado también se rechaza si ya existe un settlement o cargo para el mismo Pochi/fecha. En consecuencia, mediante el flujo normal no se añade `DAY_OFF` después de un settlement existente.
- Eliminar `DAY_OFF` deja intacta la asignación. En una semana abierta, esa asignación pasa a ser trabajo sin estado; bajo la nueva decisión funcional necesitaría settlement. Actualmente Weekly Closing todavía la cuenta como resuelta sin él.
- Un settlement puede cubrir uno o dos turnos del mismo conductor, Pochi y fecha. Una asignación solo puede vincularse a uno; `SettlementRepository.findSettledAssignmentIds()` permite identificar cobertura por ID.
- `$0` es válido sin estado diario cuando cumple las reglas existentes. Si el aceptado difiere del esperado, se exige justificación, tanto para diferencias inferiores como superiores.
- Con `DAY_OFF` no se calcula un importe esperado de settlement al crear ese registro: se rechaza antes de resolver la regla. No debe inferirse que exista o se requiera un settlement cero.

Fuentes: [SettlementServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/SettlementServiceImpl.java#L57), [SettlementServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/SettlementServiceImpl.java#L218), [SettlementRepository.java](../../backend/src/main/java/com/administrapochi/repositories/SettlementRepository.java#L23), [PochiDailyStatusServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/PochiDailyStatusServiceImpl.java#L172).

## E. Compatibilidad con Weekly Closing

**CONFIRMADO:** Al crear un cierre se guarda el snapshot de los Pochis actuales del OWNER. `closeByAdmin()` carga esos Pochis y `toResponse()` combina los pares Pochi/fecha provenientes de asignaciones y estados; para siete días por Pochi, devuelve todos los que no figuren en esa unión. No consulta settlements ni el tipo del estado al calcular resolución. [WeeklyClosingServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/WeeklyClosingServiceImpl.java#L60), [WeeklyClosingServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/WeeklyClosingServiceImpl.java#L98), [WeeklyClosingServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/WeeklyClosingServiceImpl.java#L328).

**CONFIRMADO:** Los días de Pochis exclusivos de otro OWNER no se incorporan a esa comprobación. La existencia de un cierre `OPEN` no significa que la semana ya esté administrativamente cerrada.

**DOCUMENTADO:** La regla original de [weekly_closing.md](../backend-modules/weekly_closing.md#L211) considera suficiente una asignación. La decisión funcional posterior añade la cobertura de settlement para trabajo sin estado y precisa que `DAY_OFF` es una exención. El documento original no debe tomarse como prueba de que esa regla nueva ya esté implementada.

## F. Compatibilidad con Reports Management

**CONFIRMADO:**

- El reporte presenta el estado diario almacenado y conserva sus asignaciones en el detalle. Sin estado y con asignaciones, deriva `WORKED`.
- `DAY_OFF` con asignación y sin settlement no genera `ASSIGNMENT_WITHOUT_SETTLEMENT`: esa advertencia se limita al día derivado como `WORKED`. Esto coincide con la exención aprobada.
- El reporte no calcula un settlement esperado a partir de la asignación de `DAY_OFF`; sus importes esperados y aceptados se suman desde settlements registrados. Si no existen settlements en la semana, el total correspondiente es `0.00`; no implica que otros conceptos financieros de la semana sean cero.
- Un settlement de `$0` se distingue de uno inexistente: el primero se representa con un objeto de settlement; el segundo, con `settlement: null`.
- `UNION_REST` y `NOT_WORKED` se muestran como estados y `NOT_WORKED` conserva comentario. No generan por sí mismos importe esperado.
- El reporte no genera automáticamente una deuda por una asignación `DAY_OFF` sin settlement; las deudas provienen de registros de Driver Debts.

Fuentes: [WeeklyReportAssembler.java](../../backend/src/main/java/com/administrapochi/services/WeeklyReportAssembler.java#L95), [WeeklyReportResponse.java](../../backend/src/main/java/com/administrapochi/models/dtos/reports/WeeklyReportResponse.java#L28), [reports.md](../backend-modules/reports.md#L197).

**Riesgo de datos inconsistentes:** Si existieran `UNION_REST` o `NOT_WORKED` con asignación, el reporte mostraría ambos, pero no se identificó una advertencia específica para esa combinación. Si existiera un settlement histórico junto a `DAY_OFF`, se mostraría y su importe podría entrar en totales; tampoco se identificó una advertencia específica. No se ha comprobado que esos datos existan.

## G. Matriz de los diez escenarios

La columna «actual» describe la resolución del **día**, suponiendo que las demás fechas, secuencia y condiciones para cerrar se satisfacen. No afirma que los registros inconsistentes puedan crearse mediante los servicios normales.

| Caso | Situación | Actual en Weekly Closing | Esperado | Coincide |
|---|---|---|---|---|
| A | Asignación y settlement válido, sin estado | Resuelto por asignación; no verifica el settlement. | Resuelto. | Sí en resultado; no en validación. |
| B | Asignación y settlement `$0` válido y justificado cuando corresponde | Resuelto por asignación; no verifica importe ni motivo. | Resuelto. | Sí en resultado; no en validación. |
| C | Asignación + `DAY_OFF`, sin settlement | Resuelto por asignación y estado. | Resuelto; settlement exento. | Sí. |
| D | `DAY_OFF` sin asignación | Resuelto por estado. | Resuelto. | Sí. |
| E | `UNION_REST` sin asignación | Resuelto por estado. | Resuelto. | Sí. |
| F | `NOT_WORKED` sin asignación | Resuelto por estado. | Resuelto. | Sí. |
| G | `UNION_REST` + asignación | La escritura normal se rechaza; si ya coexistieran, el cierre lo considera resuelto. | Identificar inconsistencia y rechazar cierre. | Parcial: prevención sí; cierre defensivo no. |
| H | `NOT_WORKED` + asignación | La escritura normal se rechaza; si ya coexistieran, el cierre lo considera resuelto. | Identificar inconsistencia y rechazar cierre. | Parcial: prevención sí; cierre defensivo no. |
| I | Asignación sin estado ni settlement | Resuelto por asignación. | Pendiente; rechazar cierre. | **No.** |
| J | Sin asignación ni estado | Aparece en `unresolvedDays`. | Pendiente; rechazar cierre. | Sí. |

**PROPUESTA:** Para A/B/I, comprobar cobertura por asignación cuando no exista estado; para G/H, detectar incompatibilidad explícitamente. Para C, conservar la exención de `DAY_OFF`, sin exigir settlement cero.

## H. Inconsistencias identificadas

1. **CONFIRMADO:** La completitud actual no distingue un día trabajado liquidado de otro sin liquidar.
2. **CONFIRMADO:** Weekly Closing no detecta combinaciones históricas incompatibles de estado no trabajado y asignación.
3. **CONFIRMADO:** `unresolvedDays` solo identifica ausencia simultánea de asignación y estado; no diferencia settlement faltante ni incompatibilidades.
4. **DOCUMENTADO:** La documentación anterior de cierre describe asignación suficiente; la decisión aprobada posterior exige settlement cuando no hay estado. La documentación y sus consumidores deberán distinguir esas reglas si se adopta el cambio.
5. **CONFIRMADO:** El informe anterior señaló una decisión pendiente sobre `DAY_OFF` y settlement. La nueva aclaración establece que la ausencia de settlement es válida; no se debe exigir liquidar esas asignaciones.

## I. Riesgos operativos y financieros

- Una semana puede llegar a `ADMIN_CLOSED` con trabajo sin liquidar; los bloqueos posteriores dificultan corregir el settlement sin reapertura.
- Tratar todas las asignaciones sin settlement como pendientes impediría incorrectamente cerrar días `DAY_OFF`.
- La falta de comprobación defensiva puede ocultar datos incompatibles existentes fuera de los flujos ordinarios.
- Las carreras entre cierre y movimientos requieren verificación transaccional; los locks entre estado y asignación no prueban por sí solos atomicidad con el cierre.
- La exención por Pochi/fecha abarca técnicamente los dos turnos; el tratamiento de conductores diferentes requiere aclaración funcional si se desea una granularidad distinta.
- Un settlement histórico incompatible con `DAY_OFF`, si existiera, podría afectar totales del reporte.

## J. Cambios backend potencialmente necesarios

**PROPUESTA, no implementada:**

1. Evaluar cada día del snapshot por estado, asignaciones y cobertura de settlement: `DAY_OFF` resuelto sin settlement; `UNION_REST` y `NOT_WORKED` resueltos solo sin asignaciones; sin estado, exigir cobertura de cada asignación; sin actividad, pendiente.
2. Conservar validaciones actuales de creación de estados y asignaciones, incluida la prohibición de settlement para `DAY_OFF` documentada en el módulo de estados.
3. Identificar incompatibilidades y settlements faltantes sin contabilizar dos veces un settlement que cubra dos asignaciones.
4. Coordinar las comprobaciones y mutaciones con el cierre para prevenir carreras y analizar datos históricos sin modificarlos automáticamente.
5. Evaluar advertencias específicas en reportes para combinaciones históricas incompatibles, si se requiere que el frontend las identifique.

**Contratos:** la regla puede reforzarse sin crear rutas ni cambiar necesariamente la forma de los DTOs, pero cambiaría el significado de `complete` y los casos que generan `409`; eso puede afectar al frontend. Para distinguir estructuradamente días vacíos, settlements faltantes e inconsistencias serían necesarios datos adicionales o una capacidad de lectura adicional.

## K. Pruebas existentes y faltantes

**CONFIRMADO por lectura; no se ejecutaron:**

- `PochiDailyStatusPolicyTest` comprueba asignación permitida solo para `DAY_OFF` y bloqueo de operaciones financieras con cualquier estado. El bloqueo de settlement en `DAY_OFF` es compatible con la exención aprobada. [PochiDailyStatusPolicyTest.java](../../backend/src/test/java/com/administrapochi/services/PochiDailyStatusPolicyTest.java#L50).
- El servicio de asignaciones prueba creación con `DAY_OFF` y rechazo de estados incompatibles al crear y actualizar. [PochiAssignmentServiceImplTest.java](../../backend/src/test/java/com/administrapochi/services/PochiAssignmentServiceImplTest.java#L267).
- El servicio de estados prueba rechazo de `UNION_REST` y `NOT_WORKED` con asignaciones existentes y ciertos casos de actualización. [PochiDailyStatusServiceImplTest.java](../../backend/src/test/java/com/administrapochi/services/PochiDailyStatusServiceImplTest.java#L133).
- El servicio de settlement prueba bloqueo con los estados diarios y rechazo de monto negativo. No se identificó una prueba explícita de creación con aceptado `$0`. [SettlementServiceImplTest.java](../../backend/src/test/java/com/administrapochi/services/SettlementServiceImplTest.java#L94).
- Weekly Closing prueba la unión de fuentes de resolución, los días ausentes y el cierre de una semana completa; esas pruebas no comprueban la nueva regla por settlement. [WeeklyClosingServiceImplTest.java](../../backend/src/test/java/com/administrapochi/services/WeeklyClosingServiceImplTest.java#L221).
- Las pruebas de reportes incluyen los tres estados y representación de datos históricos; no demuestran por sí mismas las reglas de escritura. [ReportsServiceTest.java](../../backend/src/test/java/com/administrapochi/services/ReportsServiceTest.java#L111).

**NO ENCONTRADO específicamente:** matriz completa A–J; cierre con asignación sin estado y sin settlement rechazado; `DAY_OFF` con una o dos asignaciones y sin settlement dentro del cierre; importe aceptado cero justificado; datos incompatibles detectados al cerrar; y pruebas transaccionales reales de carreras entre estados, asignaciones y cierre.

## L. Decisiones funcionales pendientes

- Confirmar el alcance de `DAY_OFF` cuando el Pochi tiene dos turnos con conductores diferentes: el modelo actual solo expresa un estado por Pochi y fecha.
- Definir el tratamiento y la advertencia de datos históricos incompatibles, sin asumir que deban corregirse automáticamente.
- Definir qué información diferenciada de pendientes debe exponerse al frontend y cómo se interpreta `complete`.
- Confirmar la política para cargos administrativos en `DAY_OFF`: el módulo documentado y el código actuales los impiden.
- Definir el protocolo de corrección cuando un cierre ya fue aceptado y aparece una inconsistencia histórica.

## Conclusión

1. **Sí:** el backend permite `DAY_OFF` con asignación y sin liquidación; además impide crear la liquidación para ese estado.
2. **Sí:** Weekly Closing considera ese día resuelto, aunque mediante una comprobación general que también acepta otros casos que no debería.
3. **Sí:** `UNION_REST` y `NOT_WORKED` impiden asignaciones en ambos sentidos en los servicios normales; el cierre no detecta defensivamente coexistencias históricas.
4. **Cambios necesarios:** exigir settlements por asignación solo para trabajo sin estado, preservar la exención de `DAY_OFF`, rechazar incompatibilidades y atender concurrencia.
5. **REST:** pueden mantenerse rutas y estructuras existentes, pero cambian resultados y semántica. La información diferenciada de pendientes requeriría ampliar la información disponible.
6. **Reports:** el caso ordinario `DAY_OFF` sin settlement se representa adecuadamente; datos históricos incompatibles podrían no advertirse y afectar importes.
7. **Decisiones pendientes:** alcance de `DAY_OFF` con dos conductores, tratamiento de datos históricos, detalle de errores y correcciones posteriores al cierre.

No se implementó ninguna solución.
