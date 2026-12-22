# AdministraPochi: contexto general de continuidad

**Actualizado:** 2026-12-22  
**Propósito:** documento único de continuidad. Distinguir decisiones, implementación, validación y pendientes.

## 1. Arquitectura y metodología
AdministraPochi es una PWA responsive para operaciones de Pochis, conductores y finanzas. Usar **Pochi/pochi**, nunca Vehicle/vehicle. Frontend: React 19, TypeScript, Vite, React Router, TanStack Query, Axios, React Hook Form, Zod, Tailwind CSS 4, shadcn/ui, Vitest/Testing Library. Backend: Spring Boot y PostgreSQL. Seguridad: sesiones con cookies, CSRF y roles ADMIN/OWNER. Diseño naranja, tablas en escritorio y tarjetas móviles.

Metodología: requerimientos → inspección backend solo lectura → inspección frontend enfocada → decisiones y diseño aprobados por Julio → manifiesto → implementación → pruebas y validación. Backend vigente es autoridad; no inventar contratos ni reglas financieras. Evitar Flyway, dependencias, infraestructura y refactors ajenos sin aprobación. Preservar cambios existentes; evitar inspecciones generales repetidas.

## 2. Estado de incrementos
- **01–08:** cerrados: Foundation, Authentication, App Shell, Pochis, Drivers, Assignments, Settlements y Settlement Rules.
- **09 Weekly Closing:** implementado, validación funcional parcial satisfactoria; cierre técnico/formal pendiente. Cierre por OWNER y semana ISO; estados ADMIN_CLOSED/OWNER_CLOSED protegen movimientos. Reopen permite ajustes posteriores.
- **10 Pochi Daily Status:** implementado y aceptado funcionalmente; pendientes técnicos documentados. DAY_OFF verde puede coexistir con asignaciones y no requiere liquidación; UNION_REST naranja y NOT_WORKED gris incompatibles con asignaciones. ADMIN decide.
- **11 Debts & Debt Payments:** implementado en backend/frontend según reportes, pruebas manuales satisfactorias y mejoras UX validadas por Julio. No declarar cierre técnico completo: concurrencia PostgreSQL real pendiente. Backend reportó 514 pruebas, 0 fallos, 8 omitidas, 9 focalizadas adicionales y Maven correcto (H2/mocks), sin verificar concurrencia PostgreSQL real. FINANCIAL_BUSINESS_ZONE requiere configuración válida; de lo contrario cancelación responde 503.
- **12 Administrative Charges & Administrative Rules:** implementado y **aceptado funcionalmente por Julio** tras pruebas manuales sin nuevos problemas detectados. Incluye vista previa, reglas, ajustes de UX y navegación relacionada con liquidaciones según los reportes de esta conversación. **No declarar cierre técnico total:** no se cuenta con evidencia consolidada de suites completas ni concurrencia real PostgreSQL para este incremento. Registrar pendientes al cierre formal.
- **Reports Management:** pospuesto hasta el final porque depende de múltiples módulos financieros y operativos. No asignar todavía número definitivo.

## 3. Reglas y resultados del Incremento 11
- Una deuda tiene conductor y OWNER histórico obligatorios; settlementId opcional. ADMIN crea manualmente; si una liquidación tiene acceptedAmount < expectedAmount, UI puede sugerir deuda editable sin crearla automáticamente.
- Si hay liquidación, validar coincidencia de conductor y coherencia de OWNER. El OWNER de deuda permanece inmutable aunque cambie propietario del Pochi.
- Pagos parciales/totales se registran en paymentDate y permanecen como ingresos incluso si la deuda se cancela después.
- ADMIN puede cancelar PENDING y PARTIALLY_PAID con motivo, nunca PAID/CANCELLED; no borrar pagos ni permitir nuevos pagos tras cancelar.
- remainingAmount es saldo matemático; collectibleAmount es cero cuando CANCELLED. OWNER solo consulta sus deudas y pagos; ADMIN administra.
- Alta de deuda en debtDate, pago en paymentDate y cancelación en fecha efectiva: no registrar movimientos de semanas cerradas; usar Reopen. Reportes incluyen pagos históricos de deudas canceladas y movimientos independientes sin Pochi, sin duplicar ingresos.
- Julio confirmó que no había deudas preexistentes y ejecutó correctamente SQL que agregó driver_debts.owner_id NOT NULL, FK a users(id) e índice. SQL versionado quedó pendiente de sincronizar; no ejecutar nuevamente la alteración.
- Rutas /api/driver-debts (GET/POST), /{id} (GET), /{id}/payments (GET/POST), /{id}/cancel (PATCH). Creación requiere ownerId; respuesta incluye ownerId y collectibleAmount. Reportes incluyen independentDebts e independentDebtPayments según reporte de implementación.
- UX: nombre del OWNER y fila clicable en Deudas y Weekly Closing (usar ID único del cierre, no número de semana). Julio confirmó funcionamiento.
- Convención UX: fila clicable si detalle es acción principal; con Editar/Eliminar/Ver conservar acciones independientes y evitar navegación accidental.
- Referencias: 11-deb-management-backend-inspection.md, 11-debts-management-frontend-inspection.md, 11-debts-management-backend-adjustments-analysis.md, 11-debts-management-backend-implementation-manifest.md, 11-debts-management-frontend-implementation-manifest.md, administrapochi_schema_v2.sql.

## 4. Otras decisiones estables
- Assignments: asignación histórica por fecha/turno; FULL_DAY crea MORNING y AFTERNOON, no turno persistente.
- Settlements: ADMIN administra, OWNER consulta; diferencias requieren motivo y no generan deuda automáticamente. Backend valida unicidad/concurrencia.
- Settlement Rules: globales o por Pochi, vigencias inclusivas y shiftCount 1/2; sin DELETE. Pendiente no bloqueante de cierre de vigencia pasada.
- Weekly Closing: solo Pochis del OWNER del snapshot; MISSING_ACTIVITY y MISSING_SETTLEMENT indican pendientes. DAY_OFF resuelve día completo sin liquidación aun con asignación; UNION_REST/NOT_WORKED resuelven sin asignación.
- Daily Status: listado y CRUD, navegación desde días pendientes de cierre, filtros URL y permisos por rol. Cierre funcional no equivale a validación técnica total.

## 5. Incremento 12: decisiones, contratos y comportamiento
**Decisiones aprobadas:** A1 (cobros inmutables, sin editar/cancelar/eliminar); B2 (reglas inactivas no bloquean vigencias superpuestas; dos activas del mismo ámbito no se traslapan y reactivación revalida); C1 (sin snapshots históricos nuevos, conservar importes y referencia de regla); D1 (OWNER ve cobros de Pochis bajo propiedad actual).

**Backend existente:** POST/GET /api/administration-charges, GET /api/administration-charges/{id}; reglas en /api/administration-fee-rules (POST, PUT /{id}, GET lista/detalle, GET /applicable, PATCH /{id}/deactivate). ADMIN crea/consulta cobros y administra reglas; OWNER solo consulta cobros propios. Cobro por Pochi/fecha, uno o dos turnos según asignaciones con Settlements; sugerido según regla específica activa/vigente, en su defecto global activa/vigente. Ajuste manual positivo distinto del sugerido requiere nota. Cobro no modifica Settlement ni Debt; reportes semanales restan cargos al total del OWNER. Semana cerrada y Daily Status pueden bloquear creación. Reglas globales y específicas coexisten; vigencias inclusivas.

**B2 y PostgreSQL:** tras modificar validación de traslapes, un PUT falló con SQLState 42P18 (parámetro sin tipo inferible en consulta `existsOverlappingPochiRule`). El backend alcanzaba controller/servicio; el 403 mostrado podía enmascarar error interno. Julio informó que la corrección quedó funcionando. No confundir este incidente con fallo demostrado de CSRF. Pruebas de concurrencia real siguen sin acreditarse.

**Refinamientos UX y funcionales:**
- Listado de reglas: fila completa clicable para ir al detalle, también navegación accesible; edición muestra ámbito, importes y validFrom como solo lectura, mientras validTo y active son editables. Crear una nueva regla para cambiar importes y preservar historial operativo. Restricción de edición fue planteada para UI; el PUT backend puede aceptar esos campos, por lo que no declarar inmutabilidad técnica del backend.
- R1: nueva vista previa de solo lectura `GET /api/administration-charges/preview?pochiId=...&chargeDate=...`, ADMIN; muestra available, reason, chargeDate, pochiId, ruleId, shiftCount, suggestedAmount. Evaluación orientativa, no reserva ni crea registros; POST revalida. Julio compartió respuesta real para Pochi interno 2 (identificador visible 82), 2026-12-10: available true, ruleId 1, shiftCount 2, suggestedAmount 70.00.
- R2: reemplazar confirmación nativa del navegador en alta de cobros por diálogo propio; usar Sonner para éxito/error, mensajes por campo para validación. El diálogo es para consentimiento, no un toast.
- R3: ofrecer desde detalle de Settlement la acción opcional «Crear cobro administrativo» solo ADMIN, precargando Pochi y fecha y pasando por preview. Nunca crear automáticamente ni asumir un cobro por Settlement. Si la relación no determina un Pochi/fecha únicos, pedir selección explícita.
- R4: misma convención de diálogo propio y Sonner al desactivar regla; desactivar no cierra vigencia ni altera cobros previos.
- R5: vista previa indica ámbito: «Regla aplicada: #1 (Global)» o «Regla aplicada: #3 (Específica del Pochi 82)», sin inferirlo por ID. Julio confirmó funcionamiento tras la mejora.

**Ejemplo verificado de precedencia:** regla #1 global activa desde 2026-11-13 hasta 2026-12-31: 50/70; regla #2 específica Pochi 82 inactiva, vigencia 2026-01-01 a 2026-12-31: 40/60; regla #3 específica Pochi 82 activa desde 2026-12-13: 45/55. Para 2026-12-10 y dos turnos aplica #1 ($70), para 2026-12-13 con dos turnos aplica #3 ($55), si demás condiciones permiten cobro. Julio probó y confirmó comportamiento.

**Estado de validación:** Julio indicó que el módulo y el último refinamiento funcionan y no detectó problemas hasta el momento. Registrar aceptación funcional, no certificación de pruebas integrales. Para cierre técnico final, verificar evidencia de tests backend/frontend, permisos ADMIN/OWNER, preview vs POST, confirmaciones Sonner, navegación Settlement→Charge, casos de bloqueo, y pendientes de PostgreSQL.

**Documentos:** 12-charges-administrative-rules-backend-inspection.md, 12-charges-administrative-rules-frontend-inspection.md, 12-administration-charge-preview-inspection.md, 12-administrative-management-manifest.md y prompts de implementación/refinamiento. Inspecciones históricas no sustituyen código vigente.

## 6. Próximo módulo: decisión abierta
**Candidato recomendado: Expenses Management**, porque el backend de reportes semanales ya descuenta expenses del total a OWNER y Reports Management depende de la integridad de sus fuentes. **No se ha confirmado** si Expenses ya tiene backend, frontend o ambos ni se ha aprobado número de incremento. Antes de decidir, inventariar módulos aún sin UI y revisar requerimientos disponibles; luego inspección enfocada, diseño y aprobación de Julio. Mantener Reports Management al final.

## 7. Mensaje de apertura sugerido
Continuemos AdministraPochi con este contexto actualizado. Los incrementos 01–08 están cerrados; 09 conserva pendientes técnicos, 10 está aceptado funcionalmente, 11 está implementado y validado funcionalmente con concurrencia PostgreSQL pendiente, y 12 Administrative Charges & Administrative Rules está implementado y aceptado funcionalmente tras mejoras R1–R5, sin declarar cierre técnico total. Mantengamos Reports Management para el final. Evaluemos como siguiente candidato Expenses Management, primero contrastando módulos pendientes y requerimientos, sin implementar ni inventar contratos. Seguiremos la metodología de inspecciones enfocadas, diseño, aprobación, manifiesto e implementación.
