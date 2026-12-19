# Incremento 11 | Debts & Debt Payments Management
## Manifiesto de implementación: backend, Weekly Closing y Reports

**Estado:** autorizado para implementación por Julio; no implica que el código esté implementado o validado. **BD:** Julio confirmó ejecución satisfactoria del SQL de `driver_debts.owner_id` obligatorio, FK a `users(id)` e índice. No hay deudas preexistentes. No volver a ejecutar SQL ni introducir Flyway.

### 1. Fuentes y alcance
Consultar `administrapochi_schema_v2.sql`, `11-deb-management-backend-inspection.md`, `11-debts-management-backend-adjustments-analysis.md` y el código vigente. Inspeccionar solo métodos involucrados antes de editar. Mantener convenciones Spring Boot/PostgreSQL y el término Pochi. Alcance: modelo de deuda/pago, contratos, autorización OWNER, cancelación parcial, protección de cierres y reportes. **No implementar UI** en esta fase; sí estabilizar el contrato para ella. No tocar módulos ajenos salvo integración indispensable.

### 2. Reglas funcionales innegociables
- Deuda con conductor y OWNER obligatorios, liquidación opcional. OWNER histórico de deuda inmutable; ADMIN crea manualmente. Si hay liquidación, validar conductor coincidente y OWNER coherente con la operación, no asumir que propietario actual equivale al histórico.
- Pagos positivos hasta saldo disponible; parciales o totales, ingreso atribuido a `paymentDate` y OWNER de deuda. Sin reversión ni eliminación.
- Cancelar `PENDING` y `PARTIALLY_PAID` con motivo, conservar pagos y auditoría; rechazar `PAID`/`CANCELLED` y cualquier pago posterior.
- `paidAmount = SUM(pagos)`; `remainingAmount = amount - paidAmount` (matemático); `collectibleAmount = 0` si CANCELLED, de otro modo saldo restante. No persistir saldos derivados.
- ADMIN escribe, OWNER solo consulta deudas y pagos cuyo `debt.owner.id` sea suyo, incluso sin liquidación. Sin fuga de otros OWNER.
- Movimiento en semana `ADMIN_CLOSED` o `OWNER_CLOSED` de ese OWNER: rechazar con 409. Alta usa `debtDate`, pago `paymentDate`, cancelación fecha efectiva; Reopen permite operar posteriormente. Nunca registrar alta retroactiva en semana cerrada.
- Pagos de deuda cancelada siguen como ingreso en la semana de cada pago. Cancelación no crea ingreso ni borra historial. Deuda cancelada permanece visible en historial de su fecha de origen.
- Reportes incluyen deudas/pagos sin liquidación, asociados a OWNER y no artificialmente a Pochi. Cada movimiento se suma una sola vez. Preservar fórmulas actuales.
- Sugerencia de deuda por `acceptedAmount < expectedAmount` queda para frontend posterior, siempre opcional y sin creación automática en backend.

### 3. Entidades, API y seguridad
1. Adaptar `DriverDebt` a `owner_id NOT NULL`, relación `User` inmutable en aplicación. No agregar OWNER redundante a `DriverDebtPayment`.
2. Agregar `ownerId` obligatorio a `DriverDebtCreateRequest`; validar existencia y rol OWNER. Para liquidación vinculada, validar conductor y atribución OWNER con evidencia disponible. Si la atribución histórica es ambigua, **fallar de forma explícita y segura**, no asignar OWNER actual por defecto ni inventar un historial.
3. Extender `DriverDebtResponse` con `ownerId` y `collectibleAmount` sin cambiar el significado de `remainingAmount`; preservar rutas REST existentes.
4. Ajustar repositorios y `DriverDebtServiceImpl.findAll/findVisibleDebt/findPayments` para alcance por deuda.owner, no `settlement.pochi.owner`. Conservar paginación/filtros y autorización HTTP/CSRF.
5. `cancel`: permitir PENDING/PARTIALLY_PAID; mantener lock de deuda, transacción, auditoría y SUM real al mapear la respuesta. `registerPayment` sigue rechazando PAID/CANCELLED, sobrepago y montos inválidos.
6. Mantener mensajes de error adecuados (400/404/409) sin revelar recursos ajenos.

### 4. Weekly Closing y concurrencia
- Implementar protección por OWNER + semana ISO para deudas vinculadas e independientes, sin depender exclusivamente del Pochi de liquidación.
- Coordinar movimiento y cierre con un protocolo de bloqueo compartido y orden consistente, también cuando no exista fila de cierre. No usar un simple `exists` vulnerable a carrera.
- Conservar las reglas actuales de completitud y snapshots de Pochis; no cerrar semanas de otros OWNER ni generar cierres automáticamente.
- Para cancelación usar fecha efectiva de negocio (consistente con la zona horaria configurada) y conservar `debtDate`; documentar cómo se determina. Si falta configuración inequívoca, no improvisar una fecha local silenciosa: reportar el bloqueo puntual.
- Probar PostgreSQL: cierre primero, movimiento primero, pago/pago, pago/cancelación, independiente sin Pochi, transferencia, ausencia de cierre y Reopen; verificar sin deadlocks ni sobrepagos.

### 5. Reports
- Revisar en conjunto `ReportReadRepository`, `ReportsService`, `WeeklyReportAssembler`, mappers y DTOs.
- Quitar exclusión de pagos de deudas `CANCELLED` en consultas de detalle e historial, atribuir por OWNER inmutable y `paymentDate`.
- Incluir deudas independientes en conjunto explícito **sin Pochi**; ampliar DTO de forma compatible cuando sea necesario. No dereferenciar `settlement.pochi` si settlement es null.
- Mantener deudas canceladas en `newDriverDebts` de la semana de `debtDate`, marcadas como canceladas; evitar reescritura de ingresos históricos.
- Conservar `grossReceived = acceptedSettlements + debtPaymentsReceived` y `totalToOwner = grossReceived - administrationCharges - expenses`.
- Asegurar que OWNER vea su información histórica sin exponer metadata financiera de otros OWNER en cierres compartidos. Detalle, historial y totales deben reconciliar exactamente, sin doble conteo.
- No interpretar un saldo actual como saldo histórico al fin de una semana; etiquetar o corregir presentación/DTO según evidencia.

### 6. Implementación coordinada
**Bloque A:** entidad, DTO, validaciones y consultas OWNER; pruebas unitarias y de seguridad.
**Bloque B:** cancelación parcial, sumas y saldo cobrable; pruebas de estados, auditoría y concurrencia.
**Bloque C:** cierre por OWNER/semana y serialización; pruebas PostgreSQL reales.
**Bloque D:** consultas y ensamblado de reportes, independientes y pagos cancelados; pruebas reales de integración, no solo mocks.
**Integración:** ejecutar bloques relacionados en una misma rama, sin liberar cancelación parcial aislada de Reports. Actualizar fixtures que dependan del nuevo NOT NULL. No alterar BD.

### 7. Criterios de aceptación
- Alta con OWNER y conductor válidos; rechazo de OWNER ausente/no OWNER, conductor-liquidación inconsistente y atribución no demostrable.
- OWNER ve propias deudas independientes/vinculadas y sus pagos, nunca las ajenas; ADMIN ve todas.
- Pago parcial y total; cancelación parcial conserva pago histórico y `collectibleAmount=0`; pago posterior rechazado; sin borrados ni reversión.
- Alta/pago/cancelación en semana cerrada rechazados; en abierta permitidos, incluyendo deuda originada en semana anterior cerrada cuando el movimiento es de semana abierta.
- Reportes muestran ingresos por `paymentDate` aunque deuda se cancele después; deuda independiente sin Pochi, OWNER correcto, sumas exactas y sin duplicados.
- Tests unitarios, integración PostgreSQL, concurrencia, seguridad, build y regresión ejecutados con resultados y pendientes explícitos.

### 8. Límites y reporte final
- No Flyway, no SQL, no nuevas dependencias, no frontend, no creación automática de deudas, no edición/eliminación/reversión, no refactor general.
- Si aparece una ambigüedad de atribución histórica o un impedimento técnico real, aislar el caso, proponer la mínima decisión necesaria y continuar los bloques independientes; **no inventar una regla financiera**.
- Entregar lista de archivos modificados, contrato final, cambios por bloque, pruebas ejecutadas con resultados, riesgos y pendientes. Distinguir IMPLEMENTADO / PROBADO / PENDIENTE. No declarar terminado sin evidencia.
