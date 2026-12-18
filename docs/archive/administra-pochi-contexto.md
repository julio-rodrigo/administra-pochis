# AdministraPochi: contexto general de continuidad

**Actualizado:** 2026-12-18  
**Propósito:** documento único para continuar el desarrollo frontend sin repetir investigaciones ni confundir diseño, implementación y validación.

## 1. Proyecto y arquitectura

AdministraPochi es una PWA responsive para administrar Pochis, conductores y operaciones financieras. Usar siempre **Pochi/pochi**, nunca Vehicle/vehicle, en dominio, entidades, base de datos y documentación.

- Frontend: React 19, TypeScript, Vite, React Router, TanStack Query, Axios, React Hook Form, Zod, Tailwind CSS 4, shadcn/ui (Base UI, Nova), Lucide, Sonner, vite-plugin-pwa, ESLint y Vitest/Testing Library.
- Backend: Spring Boot y PostgreSQL.
- Seguridad: sesión HTTP con cookies, CSRF, remember-me y roles ADMIN/OWNER. El backend decide permisos y alcance de datos; verificar por módulo.
- Frontend organizado por features (api, components, hooks, pages, schemas, types, utils), rutas protegidas, shell compartido y componentes UI reutilizables.
- Identidad visual naranja, diseño responsive, tablas en escritorio y tarjetas en móvil, formularios con validaciones y confirmaciones.

## 2. Estado de incrementos

| N.º | Módulo | Estado |
|---|---|---|
| 01 | Frontend Foundation | Cerrado |
| 02 | Authentication | Cerrado |
| 03 | App Shell & Navigation | Cerrado |
| 04 | Pochis Management | Cerrado |
| 05 | Drivers Management | Cerrado |
| 06 | Pochi Assignments Management | Cerrado y validado por Julio |
| 07 | Settlements Management | Cerrado y validado funcionalmente |
| 08 | Settlement Rules Management | Cerrado y validado funcionalmente |
| 09 | Weekly Closing Management | Implementado; validación funcional parcial satisfactoria; cierre formal pendiente |
| 10 | Pochi Daily Status Management | Implementado y aceptado funcionalmente por Julio; cierre funcional acordado, con pendientes técnicos documentados |
| 11 | Debts Management | **Seleccionado; análisis pendiente** |

**Orden tentativo posterior:** Debt Payments Management; Administrative Charges / Administrative Rules; Reports Management. No dar por aprobados los alcances ni números de esos incrementos.

## 3. Decisiones estables y lecciones por módulo

### Assignments (06)
- Asignación = trabajo histórico por fecha y turno, no posesión permanente del Pochi.
- FULL_DAY en creación genera dos registros MORNING/AFTERNOON, no un turno persistido ni editable.
- Listado paginado y filtrado por servidor; registros independientes. ADMIN administra; OWNER consulta según alcance.
- Preservar registros históricos aunque cambie el estado actual de Pochi/conductor.

### Settlements (07)
- ADMIN administra; OWNER consulta según alcance.
- Las asignaciones elegibles se determinan a partir de asignaciones y liquidaciones existentes; considerar paginación y evitar seleccionar turnos ya liquidados. Backend valida unicidad y concurrencia.
- `GET /api/settlement-rules/resolve` (ADMIN) permite previsualizar regla aplicable por pochiId opcional, shiftCount 1/2 y date. El backend recalcula el importe esperado al crear; la vista previa no es autoritativa.
- Importe aceptado inicia con el esperado; diferencias requieren motivo. **La diferencia no genera deuda automáticamente.**
- Se planteó una mejora de selector contextual de conductores; el contexto histórico no confirmó su cierre en ese momento. Revisar el repositorio vigente solo si afecta una tarea nueva.

### Settlement Rules (08)
- ADMIN administra reglas generales o específicas por Pochi; prioridad de específicas, vigencias inclusivas y shiftCount 1/2.
- Sin DELETE: listado, detalle, POST, PUT, PATCH de validTo y resolución de regla. Cerrar vigencia y crear regla nueva son operaciones separadas, no atómicas.
- Julio validó funcionalmente que una regla nueva afectaba liquidaciones.
- Pendiente no bloqueante: investigar en el futuro la imposibilidad observada de cerrar una regla con fecha final pasada, sin asumir dónde está la restricción.

### Weekly Closing (09)
- Cierre por **OWNER + semana ISO**. ADMIN puede cerrar si todos los días de todos los Pochis incluidos en el snapshot de ese OWNER están resueltos; otros OWNER no bloquean.
- MISSING_ACTIVITY: sin asignación ni estado diario. MISSING_SETTLEMENT: asignación que requiere liquidación.
- DAY_OFF resuelve el día completo sin liquidación, aun con asignaciones; UNION_REST y NOT_WORKED resuelven días sin asignación.
- Cierres ADMIN_CLOSED/OWNER_CLOSED protegen movimientos incluidos; OPEN no impone ese bloqueo.
- Backend ajustado, frontend implementado, build y pruebas enfocadas satisfactorias, pruebas manuales parciales satisfactorias.
- **Pendientes formales:** completar escenarios de estados especiales y módulos financieros sin UI; concurrencia financiera con PostgreSQL aislado cuando exista entorno; no bloquear automáticamente otros incrementos.

### Pochi Daily Status (10)
- Backend existente con CRUD `/api/pochi-daily-statuses`; unicidad por Pochi + fecha. ADMIN administra; OWNER consulta Pochis del propietario actual.
- DAY_OFF = Día libre, **verde**. ADMIN decide discrecionalmente, **sin validación de cinco días**. Puede coexistir con asignaciones; no requiere liquidaciones ni cargos administrativos y aplica a todo el Pochi, no a conductor/turno.
- UNION_REST = Descanso sindical, **naranja**. NOT_WORKED = No trabajado, **gris**, con comentario no blanco obligatorio. Ambos incompatibles con asignaciones del mismo día. Todos incompatibles con liquidaciones/cargos administrativos para esa fecha.
- Frontend implementado: listado, filtros en URL, paginación, detalle, CRUD, confirmación, protección de cambios sin guardar, auditoría y controles por rol. No se modificó backend ni infraestructura.
- En **Detalle de cierre semanal > Días pendientes**, acciones por día, solo ADMIN: MISSING_ACTIVITY → Registrar estado / Crear asignación; MISSING_SETTLEMENT → Registrar liquidación. Precargan Pochi y fecha; no guardan ni seleccionan asignación automáticamente; refrescan completitud desde backend.
- Julio ajustó visualmente el detalle con encabezados naranjas por Pochi y botones junto a cada día; reportó pruebas manuales satisfactorias y confirmó que no pudo editar después de cerrar la semana.
- Copilot reportó: `npm run build` y `npm run lint` aprobados; **51/51 pruebas enfocadas**, suite completa **244 aprobadas y 1 fallida**; 3 recorridos en navegador con API simulada; `git diff --check` sin errores. La prueba fallida de Weekly Closing esperaba `Semana ISO 53/2020`, con discrepancia de etiqueta preexistente en HEAD. **No declarar suite completa aprobada**.
- No se ejecutó toda la batería contra backend real; pruebas de integración/escenarios extremos pendientes. Cierre funcional aceptado, sin afirmar validación técnica total.

## 4. Metodología y restricciones

1. Seleccionar el módulo y delimitar su alcance.
2. Revisar requerimientos y realizar **inspección enfocada de backend**, solo lectura, con evidencia de endpoints, DTOs, reglas, permisos, relaciones y pruebas.
3. Inspeccionar frontend de forma igualmente acotada para reutilizar componentes y patrones existentes.
4. Analizar hallazgos y decidir diseño funcional/técnico en bloques con recomendación; **Julio aprueba antes de implementar**.
5. Solo tras aprobación, generar manifiesto `.md` e instrucciones para Copilot; implementar con cambios limitados.
6. Ejecutar build, lint, pruebas automatizadas y pruebas manuales; diferenciar pruebas ejecutadas, simuladas y pendientes; cerrar formalmente solo con evidencia y aceptación.

**No inventar** endpoints, DTOs, permisos, validaciones, estados ni reglas financieras. No modificar infraestructura, agregar dependencias, introducir Flyway o refactorizar módulos ajenos sin justificación y aprobación. Reutilizar Axios/CSRF, TanStack Query, React Hook Form/Zod, componentes UI y patrones de navegación. No solicitar muchas clases manualmente ni subdividir artificialmente investigaciones. Backend vigente es autoridad para contratos y finanzas; inspecciones son evidencia histórica. Preservar cambios existentes del usuario. Distinguir claramente diseño, código implementado y validación real.

## 5. Nuevo objetivo: Incremento 11 - Debts Management

**Decisión seleccionada por Julio:** comenzar por **Deudas**, no Reports. Reports queda pospuesto porque todavía faltan Deudas, Pago de deudas y Cobros administrativos/Reglas administrativas.

**Estado actual:** análisis inicial; **no** hay inspección confirmada del contrato backend de deudas, permisos, relaciones con conductores/Pochis, saldo, pagos, liquidaciones o cierres. No suponer que una diferencia de liquidación crea deuda. No generar manifiesto de implementación ni código antes de aprobar diseño.

**Primera tarea del siguiente hilo:** inspección pequeña y de solo lectura del backend de Deudas para determinar operaciones y contratos reales, validaciones financieras, propietario/deudor, relaciones con pagos, liquidaciones y cierres, permisos ADMIN/OWNER, y pruebas existentes. Después inspeccionar frontend y decidir UX.

## 6. Documentación de referencia

Mantener separados los reportes de inspección y manifiestos de cada incremento. Referencias: `07-settlements-management.md`, `settlement.md`, `settlement_rules.md`, `08-settlement-rules-management.md`, `10-pochi-daily-status-management-backend-inspection.md`, `10-pochi-daily-status-management-frontend-inspection.md`, `10-pochi-daily-status-management-implementation-manifest.md`. Consultar contratos contra código vigente.

## 7. Mensaje de apertura sugerido

Continuemos el frontend de AdministraPochi usando `administra-pochi-contexto.md` como contexto único. Los incrementos 01–08 están cerrados; el 09 sigue con pendientes técnicos documentados; el 10 fue implementado y aceptado funcionalmente, con una prueba preexistente fallida en la suite completa y validaciones reales pendientes. Seleccionamos el **Incremento 11: Debts Management**, antes de Debt Payments, Administrative Charges/Rules y Reports. Primero analiza el backend de Deudas con una inspección enfocada, solo lectura, para conocer contratos, reglas, relaciones financieras y permisos reales. Después revisaremos frontend, diseño y decisiones juntos. No implementes ni generes manifiesto todavía; no inventes reglas ni repitas investigaciones generales.
