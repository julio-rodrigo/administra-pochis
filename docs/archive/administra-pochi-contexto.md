# AdministraPochi: contexto general de continuidad

**Actualizado:** 2026-12-18  
**Propósito:** contexto único de continuidad. Distinguir decisiones, implementación, validación y pendientes.

## 1. Arquitectura y metodología
AdministraPochi es una PWA responsive de operaciones de Pochis, conductores y finanzas. Usar **Pochi/pochi**, nunca Vehicle/vehicle. Frontend: React 19, TypeScript, Vite, React Router, TanStack Query, Axios, React Hook Form, Zod, Tailwind CSS 4, shadcn/ui, Vitest/Testing Library. Backend: Spring Boot y PostgreSQL. Seguridad: sesión con cookies, CSRF y roles ADMIN/OWNER. Diseño naranja, tablas escritorio/tarjetas móvil.

Metodología: análisis de requerimientos → inspección backend solo lectura → inspección frontend enfocada → decisiones y diseño con aprobación de Julio → manifiesto → implementación → pruebas y validación. No inventar contratos ni reglas financieras. No Flyway, dependencias, infraestructura ni refactor ajeno sin aprobación. Backend vigente es autoridad. Preservar cambios existentes y no repetir inspecciones generales.

## 2. Estado de incrementos
- **01–08:** cerrados; incluyen Foundation, Authentication, App Shell, Pochis, Drivers, Assignments, Settlements y Settlement Rules.
- **09 Weekly Closing:** implementado, validación funcional parcial satisfactoria; cierre técnico/formal pendiente. Cierre por OWNER + semana ISO; `ADMIN_CLOSED`/`OWNER_CLOSED` protegen movimientos. Reopen permite ajustes posteriores.
- **10 Pochi Daily Status:** implementado y aceptado funcionalmente; pendientes técnicos documentados. `DAY_OFF` verde puede coexistir con asignaciones y no requiere liquidación; `UNION_REST` naranja y `NOT_WORKED` gris son incompatibles con asignaciones. ADMIN decide.
- **11 Debts & Debt Payments:** backend y frontend implementados según reportes de Copilot; Julio reportó pruebas satisfactorias y confirmó que los ajustes de UX funcionan. **No declarar cierre técnico total:** PostgreSQL/concurrencia real pendiente. Backend reportó 514 pruebas, 0 fallos, 8 omitidas, 9 focalizadas adicionales y Maven correcto (H2/mocks). No se verificó PostgreSQL real. `FINANCIAL_BUSINESS_ZONE` requiere configuración válida; de lo contrario cancelación responde 503.
- **12 Administrative Charges & Administrative Rules:** **seleccionado como siguiente incremento**, análisis pendiente. Unificar cobros y reglas en un mismo incremento, sujeto a inspección y diseño del alcance real.
- **Reports Management:** **pospuesto hasta el final** porque depende de múltiples módulos financieros y operativos. No asignar todavía número definitivo.

## 3. Reglas y resultados del Incremento 11
- Una deuda tiene conductor y OWNER histórico obligatorios; `settlementId` opcional. ADMIN crea manualmente; si una liquidación tiene `acceptedAmount < expectedAmount`, UI puede sugerir deuda editable sin crearla automáticamente.
- Si hay liquidación, validar coincidencia de conductor y coherencia de OWNER. El OWNER de deuda permanece inmutable aunque cambie propietario de Pochi.
- Pagos parciales/totales se registran en `paymentDate` y permanecen como ingresos incluso si la deuda se cancela después.
- ADMIN puede cancelar `PENDING` y `PARTIALLY_PAID` con motivo, nunca `PAID`/`CANCELLED`; no borrar pagos ni permitir nuevos pagos tras cancelar.
- `remainingAmount` es saldo matemático; `collectibleAmount` es cero cuando `CANCELLED`. OWNER solo consulta sus deudas y pagos; ADMIN administra.
- Alta de deuda en `debtDate`, pago en `paymentDate` y cancelación en fecha efectiva: no registrar movimientos de semanas cerradas; usar Reopen. Los reportes incluyen pagos históricos de deudas canceladas y movimientos independientes sin Pochi, sin duplicar ingresos.
- Julio confirmó que no había deudas preexistentes y ejecutó correctamente SQL que agregó `driver_debts.owner_id NOT NULL`, FK a `users(id)` e índice. El SQL versionado quedó pendiente de sincronizar; no ejecutar nuevamente la alteración.
- Rutas existentes `/api/driver-debts` (GET/POST), `/{id}` (GET), `/{id}/payments` (GET/POST), `/{id}/cancel` (PATCH). Creación requiere `ownerId`; respuesta contiene `ownerId` y `collectibleAmount`. Reportes incluyen `independentDebts` e `independentDebtPayments` según reporte de implementación.
- UX: nombre del OWNER en lugar de solo `#id` y navegación a detalle al hacer clic en toda la fila de Deudas. Mismo patrón aplicado al listado de Weekly Closing; usar ID único del cierre, no número de semana. Julio confirmó cambios funcionando.
- Convención UX: fila clicable cuando detalle es acción principal; en tablas con Editar/Eliminar/Ver u otros controles directos, conservar acciones independientes y evitar navegación accidental.
- Documentos históricos: `11-deb-management-backend-inspection.md`, `11-debts-management-frontend-inspection.md`, `11-debts-management-backend-adjustments-analysis.md`, `11-debts-management-backend-implementation-manifest.md`, `11-debts-management-frontend-implementation-manifest.md`, `administrapochi_schema_v2.sql`. Inspecciones anteriores no sustituyen código vigente.

## 4. Otras decisiones estables
- Assignments: asignación histórica por fecha/turno; FULL_DAY crea MORNING y AFTERNOON, no turno persistente.
- Settlements: ADMIN administra, OWNER consulta; diferencias requieren motivo y no generan deuda automáticamente. Backend valida unicidad/concurrencia.
- Settlement Rules: reglas generales o por Pochi, vigencias inclusivas y shiftCount 1/2; sin DELETE. Pendiente no bloqueante de cierre de vigencia pasada.
- Weekly Closing: solo Pochis del OWNER del snapshot; `MISSING_ACTIVITY` y `MISSING_SETTLEMENT` indican pendientes. DAY_OFF resuelve día completo sin liquidación aun con asignación; UNION_REST/NOT_WORKED resuelven sin asignación.
- Daily Status: listado y CRUD, navegación desde días pendientes de cierre, filtros en URL y permisos por rol. El cierre funcional no significa validación técnica total.

## 5. Nuevo objetivo: Incremento 12
**Administrative Charges & Administrative Rules Management.** Se propone un único incremento porque cobros y reglas están relacionados. Primero revisar requerimientos y realizar inspección enfocada, solo lectura, del backend: entidades, endpoints, DTOs, reglas de cálculo, vigencias, asociación a Pochis/liquidaciones/OWNER, permisos, cancelación, cierres semanales, reportes y pruebas. Después inspección frontend acotada y diseño con Julio. **No implementar ni generar manifiesto de implementación todavía.** No asumir que las reglas administrativas se comportan como Settlement Rules.

## 6. Mensaje de apertura sugerido
Continuemos AdministraPochi usando `administra-pochi-contexto-actualizado.md` como contexto único. Los incrementos 01–08 están cerrados; 09 conserva pendientes técnicos, 10 está aceptado funcionalmente y 11 (Deudas + Pagos) está implementado con pruebas satisfactorias reportadas y ajustes UX validados por Julio, pero con concurrencia PostgreSQL pendiente. Seleccionamos el **Incremento 12: Administrative Charges & Administrative Rules Management** en un solo módulo y dejamos Reports Management para el final. Comencemos revisando requerimientos e inspeccionando el backend de cobros y reglas administrativas, solo lectura, con evidencia de contratos, reglas financieras, permisos, relaciones con liquidaciones/Pochis/OWNER, cierres y pruebas. Luego revisaremos frontend y aprobaremos diseño. No implementar, no inventar reglas ni repetir investigaciones generales.
