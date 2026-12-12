# Incremento 07 - Settlements Management

**Proyecto:** AdministraPochi (frontend)  
**Estado:** Diseño aprobado; listo para implementación  
**Fecha:** 2026-12-10

## 1. Objetivo y alcance
Implementar la administración de liquidaciones sobre la arquitectura y los patrones existentes de los incrementos 01-06. Reutilizar Pochi Assignments, Settlements y el nuevo endpoint de resolución de Settlement Rules. Mantener identidad visual naranja, responsive, seguridad y manejo de sesión/CSRF existentes.

**Incluye:** listado, creación, detalle, edición y eliminación confirmada; filtros; estados vacíos accionables; consulta de importe esperado; errores de negocio; permisos ADMIN/OWNER.

**No incluye:** administración de Settlement Rules, nuevos endpoints, cálculos de reglas en React, deudas automáticas, Administration Charges, cierres, reportes, refactorizaciones generales o dependencias nuevas sin justificación.

## 2. Fuentes de verdad y verificación previa
- Revisar en el repositorio los informes `backend-inspection-increment-07-settlements.md`, `frontend-inspection-increment-07-settlements.md`, `backend-analysis-settlement-assignment-eligibility.md` y `backend-analysis-settlement-expected-amount.md`, además de `settlement.md` y `settlement_rules.md` actualizados.
- Inspeccionar los servicios, DTOs, rutas, hooks y componentes reales antes de editar. El código actual y el contrato REST definitivo prevalecen sobre ejemplos de este documento.
- Si la forma de algún campo, error, ruta o paginación difiere, adaptar la implementación al contrato real y reportar la discrepancia. No inventar APIs ni permisos.

## 3. Contratos backend
### Settlements
- `GET /api/settlements`: paginado; filtros opcionales `driverId`, `pochiId`, `workDate`, `workDateFrom`, `workDateTo`, `page`, `size`, `sort`. No combinar fecha exacta con rango; rango válido.
- `GET /api/settlements/{id}`: detalle.
- `POST /api/settlements`: `pochiAssignmentIds` (1 o 2 IDs distintos), `acceptedAmount` (decimal >= 0, precisión según DTO), `adjustmentReason` (obligatorio si difiere del esperado), `notes` (opcional). **No enviar `expectedAmount`, `pochiId` ni `driverId`**.
- `PUT /api/settlements/{id}`: solo `acceptedAmount`, `adjustmentReason`, `notes` según DTO.
- `DELETE /api/settlements/{id}`: sujeto a restricciones backend.

### Selección de asignaciones
- `GET /api/pochi-assignments`: consultar por `assignmentDate` y `pochiId`, sin requerir `driverId`.
- Consultar además `GET /api/settlements` con `workDate` y `pochiId`; extraer IDs de `pochiAssignments` de **todas las páginas necesarias** y excluir/deshabilitar las ya liquidadas. No inferir pendientes desde una sola página truncada. Gestionar correctamente carga, paginación y errores.
- La comparación en UI es orientativa; el backend revalida disponibilidad y concurrencia al guardar. Tras un 409 refrescar ambas consultas y explicar el conflicto.

### Resolución del importe esperado
- **Endpoint implementado:** `GET /api/settlement-rules/resolve?pochiId={id}&shiftCount={1|2}&date={yyyy-MM-dd}`.
- `pochiId` es opcional en la API para consultar reglas generales; en creación de liquidaciones usar el Pochi de las asignaciones seleccionadas.
- Acceso exclusivo ADMIN; devuelve `SettlementRuleResponse` con `amount` y metadatos de regla. La regla específica prevalece sobre la general y respeta vigencias.
- Invocar al cambiar selección válida de fecha/Pochi/turnos; no duplicar resolución de reglas en el cliente. La respuesta es **previsualización**, no reserva del importe.

## 4. Rutas y permisos
Usar la ruta existente `/app/settlements` y, si son coherentes con el router actual, agregar `/app/settlements/new`, `/app/settlements/:id`, `/app/settlements/:id/edit`. Evitar colisiones entre `new` y `:id`.
- **ADMIN:** listado, detalle, creación, edición y eliminación.
- **OWNER:** listado y detalle únicamente, restringidos por OwnerScope del backend.
- Ocultar o bloquear acciones de escritura en UI para OWNER, manteniendo autorización del servidor como fuente de verdad. El endpoint de reglas solo debe invocarse en flujos ADMIN.

## 5. Pantallas
### 5.1 Listado
- Tabla en escritorio, tarjetas en móvil; columnas/campos esenciales: fecha, Pochi, conductor, turnos, esperado, aceptado, diferencia y acciones.
- Filtros por Pochi, conductor y fecha o rango (según patrones actuales); limpiar filtros, paginación y ordenamiento soportado.
- Diferencia = aceptado - esperado, solo como indicador visual, **nunca deuda automática**. Mostrar moneda de forma consistente sin redondeos financieros inventados.
- Estado vacío informativo; loading/error/reintento; acciones según rol.

### 5.2 Crear
1. Seleccionar fecha y Pochi, conservando controles editables. Cargar todas las páginas de asignaciones y liquidaciones de esa combinación.
2. Ofrecer conductores únicos a partir de las asignaciones con turnos MORNING/AFTERNOON disponibles, sin excluirlos por su estado actual; seleccionar automáticamente si solo hay uno. Mostrar los turnos del conductor elegido con estado disponible/liquidado y permitir seleccionar 1 o 2 compatibles.
3. Resolver automáticamente regla con `pochiId`, `shiftCount` y fecha. Mostrar importe esperado destacado.
4. **Inicializar `acceptedAmount` al importe esperado**. Por defecto no solicitar captura manual.
5. Opción explícita **Modificar importe aceptado**. Al activarla, habilitar campo con valor inicial esperado. Si el valor difiere, exigir `adjustmentReason`; `notes` opcional.
6. Si se desactiva ajuste, restablecer importe aceptado al esperado y limpiar el motivo de ajuste pendiente.
7. Al cambiar fecha o Pochi, limpiar conductor, turnos y previsualización y consultar de nuevo. Al cambiar conductor o turnos, limpiar la selección/previsualización dependiente y el ajuste anterior; restablecer importes solo tras una respuesta válida. No guardar durante carga/error.
8. Resumen financiero esperado/aceptado/diferencia y diálogo de confirmación antes de POST.
9. Tras guardar, usar **valores definitivos de SettlementResponse**; si difieren de la previsualización, informar claramente. Navegar al detalle y refrescar consultas pertinentes.

**Estados sin asignaciones:**
- No existen asignaciones: mensaje explicativo + acción **Crear asignación** hacia la ruta real del formulario existente y **Cambiar/Limpiar filtros**. Precargar criterios o facilitar retorno solo si el patrón real lo permite sin complejidad desproporcionada.
- Todas liquidadas: mensaje distinto + **Cambiar filtros** y **Ver liquidaciones**; no priorizar crear asignación.
- Fallo de consulta: error y **Reintentar**, nunca tratarlo como lista vacía.
- Mantener criterios visibles y editables, sin obligar a limpiar todo para cambiar solo un campo.

### 5.3 Detalle
Mostrar Pochi, conductor, fecha, asignaciones/turnos, importes esperado y aceptado, diferencia informativa, motivo, notas, createdBy/createdAt y modifiedBy/updatedAt cuando existan. Acciones según rol, con manejo de restricciones backend.

### 5.4 Editar
Solo `acceptedAmount`, `adjustmentReason` y `notes`; expectedAmount histórico es inmutable. Inicializar con valores persistidos; validar motivo cuando hay diferencia. No modificar asignaciones, Pochi, conductor ni fecha. Confirmar y reflejar respuesta definitiva.

### 5.5 Eliminar
Solo ADMIN, con diálogo de confirmación claro. Respetar bloqueos por Weekly Closing y Administration Charge. No prometer disponibilidad de edición/eliminación si no existe un indicador de bloqueo en el DTO; gestionar el 409 del servidor sin inventar estado `charged`.

## 6. Reglas de UX y validación
- Importes monetarios: conservar precisión decimal y formato apropiado; evitar cálculos financieros con flotantes para la lógica de negocio. Diferencia visual puede calcularse con estrategia decimal segura y siempre sin efecto contable.
- Ajuste requerido cuando aceptado != esperado; máximo de texto y precisión conforme DTO real. `acceptedAmount` no negativo.
- Deshabilitar confirmación si faltan criterios, no hay turnos válidos, consultas fallan, regla no se resolvió o formulario es inválido.
- Si no existe regla aplicable, mostrar mensaje accionable y no permitir guardar; no sustituir silenciosamente con valores fijos.
- Errores HTTP 400/401/403/404/409 y ProblemDetail: reutilizar manejo común y mensajes contextualizados; en 409 refrescar datos relevantes. Mantener CSRF/withCredentials actuales.
- Consultas de disponibilidad y previsualización pueden quedar obsoletas por concurrencia. La creación recalcula el esperado y el backend tiene la última palabra.

## 7. Arquitectura frontend
- Reutilizar patrones y componentes de Pochi Assignments: páginas dedicadas, tabla/tarjetas, filtros, formularios, dialogs, Sonner, React Hook Form + Zod, Axios, TanStack Query, query keys y invalidación.
- Crear tipos/servicio/hooks de Settlements siguiendo organización real; no duplicar componentes genéricos.
- Query keys estables y parametrizadas para listados, detalle, asignaciones candidatas, liquidaciones relacionadas y regla resuelta. Habilitar consultas dependientes solo con parámetros válidos.
- Refrescar/invalidate tras create/update/delete y conflictos, incluyendo datos que determinan disponibilidad de asignaciones.
- Respetar identidad visual naranja, accesibilidad (labels, estados, foco, teclado) y diseño responsive.

## 8. Plan de implementación recomendado
1. Confirmar contratos y rutas/componentes existentes; anotar discrepancias.
2. Tipos, servicio REST, query keys, hooks y validaciones.
3. Listado + filtros + estados responsive.
4. Detalle y permisos.
5. Creación: selección de asignaciones y cruce paginado con liquidaciones.
6. Previsualización, importe aceptado por defecto, ajuste explícito, confirmación y estados vacíos accionables.
7. Edición y eliminación con restricciones.
8. Pruebas, build, lint y revisión visual escritorio/móvil.

## 9. Criterios de aceptación
- ADMIN puede crear liquidación de 1 o 2 asignaciones compatibles y no liquidadas; OWNER solo consulta.
- El importe aceptado se propone automáticamente igual al esperado; ajuste opcional exige motivo solo cuando hay diferencia.
- El backend calcula `expectedAmount`; el cliente no lo envía ni persiste como fuente de verdad.
- Las asignaciones ya liquidadas se identifican sin endpoints nuevos y no se ofrecen como disponibles; paginación completa y manejo de concurrencia.
- Cambiar criterios/turnos limpia previsualización y ajustes obsoletos.
- Estados vacíos distinguen falta de asignación, todo liquidado y error, con navegación útil.
- Listado, detalle, edición y eliminación respetan contratos, roles y restricciones.
- Respuestas 400/403/404/409 y ausencia de regla muestran feedback útil.
- Navegación y vistas responsive consistentes con módulos anteriores.
- Tests pertinentes, lint y build pasan; registrar resultados y limitaciones reales.

## 10. Entrega y cierre
Copilot debe informar archivos creados/modificados, rutas finales, decisiones técnicas, pruebas ejecutadas, resultados y cualquier desviación. No declarar incremento cerrado hasta validación manual de Julio. No alterar backend ni documentación de negocio salvo instrucción explícita.
