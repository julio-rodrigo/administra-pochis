# Incremento 06: Pochi Assignments Management

**Proyecto:** AdministraPochi (frontend)  
**Estado:** Especificación aprobada para implementación  
**Fecha:** 10 de diciembre de 2026  
**Prerequisitos:** Incrementos 01 a 05 terminados y validados.

## 1. Objetivo y alcance

Implementar el historial de asignaciones de conductores a Pochis, consulta de detalle, creación, corrección y eliminación, respetando el backend existente. Es un **registro histórico de trabajo por fecha y turno**, no una vinculación permanente.

**Incluido:** historial paginado con filtros server-side, tabla escritorio y tarjetas móvil, creación, detalle con auditoría, edición, eliminación confirmada, control de roles, estados de carga/error/vacío y pruebas.

**Fuera de alcance:** endpoints nuevos, cambios al backend, gestión de cierres semanales o administrativos, liquidaciones, cargos, estados diarios, exportaciones, búsquedas de disponibilidad inexistentes, filtros guardados, rediseño transversal, validación local duplicada de reglas de negocio.

## 2. Fuentes de verdad y precedencia

1. Código backend real: `PochiAssignmentController`, `PochiAssignmentService`, `PochiAssignmentServiceImpl`, DTOs y `SecurityFilterChain` compartidos.
2. Arquitectura y patrones existentes del frontend inspeccionados en reportes del Incremento 06.
3. `pochi_assignment.md` como contexto funcional, **sin prevalecer sobre el código**.

Corregir errores de los reportes de inspección: el endpoint es **`/api/pochi-assignments`**, no `/api/assignments`; el listado **ya está paginado** por el backend; el filtro es `shift`, no `shiftType`; la creación retorna **arreglo**, no objeto único; `FULL_DAY` solo se admite en creación.

## 3. Contrato REST exacto

Base: `/api/pochi-assignments`.

| Método | Ruta | Request | Respuesta |
|---|---|---|---|
| GET | `/api/pochi-assignments` | Query params opcionales + Pageable | `Page<PochiAssignmentResponse>` |
| GET | `/api/pochi-assignments/{id}` | ID positivo | `PochiAssignmentResponse` |
| POST | `/api/pochi-assignments` | `PochiAssignmentCreateRequest` | HTTP 201, `PochiAssignmentResponse[]` (1 o 2) |
| PUT | `/api/pochi-assignments/{id}` | `PochiAssignmentUpdateRequest` | `PochiAssignmentResponse` |
| DELETE | `/api/pochi-assignments/{id}` | ID positivo | HTTP 204, sin cuerpo |

### DTOs

**Create:** `assignmentDate: LocalDate` (ISO `YYYY-MM-DD`), `pochiId: Integer`, `driverId: Integer`, `shift: AssignmentShiftOption` (`MORNING`, `AFTERNOON`, `FULL_DAY`), `notes?: string` (máximo 500 caracteres). Los cuatro primeros son `@NotNull`.

**Update:** mismos campos y requisitos, excepto `shift: Shift` (`MORNING`, `AFTERNOON`), sin `FULL_DAY`.

**Response:** `id`, `assignmentDate`, `shift` (string), `pochiId`, `pochiIdentifier`, `driverId`, `driverName`, `notes`, `createdAt`, `updatedAt`, `createdById`, `createdByName`, `updatedById`, `updatedByName`. Respetar exactamente la nulabilidad que devuelva el backend; no inventar campos de estado, cierre o disponibilidad.

**Filtros GET:** `assignmentDate`, `startDate`, `endDate`, `driverId`, `pochiId`, `shift`, además de `page`, `size`, `sort`. `assignmentDate` no puede combinarse con `startDate`/`endDate`; `endDate >= startDate`. Default backend: `size=20`, `sort=assignmentDate,DESC`. El índice `page` de Spring es **base cero**; la UI puede mostrar página 1. Usar metadata real de Spring Page (`content`, `number`, `size`, `totalElements`, `totalPages`, etc.) y no asumir arreglo plano. Para evitar diferencias entre ordenamientos, omitir `sort` si se usa el predeterminado.

## 4. Reglas de negocio: autoridad del servidor

- FULL_DAY crea dos asignaciones independientes (`MORNING` y `AFTERNOON`) de forma transaccional; el historial muestra ambas por separado.
- No duplicar Pochi/fecha/turno ni conductor/fecha/turno; la validación de conflictos pertenece al backend.
- Al crear/actualizar, backend valida existencia, conductor no eliminado y `ACTIVE`, Pochi activo, períodos abiertos, cierres semanales, estado diario, cargos administrativos, referencias protegidas y concurrencia según corresponda.
- Actualización es corrección histórica, no operación libre; eliminación es **física**, con bloqueos por reglas del servidor.
- No inventar un endpoint para prevalidar disponibilidad ni simular conflictos en frontend.
- No bloquear consultas históricas por el estado actual de Pochis o conductores.

## 5. Seguridad

| Acción | ADMIN | OWNER |
|---|---|---|
| Historial / detalle | Sí | Sí, limitado a Pochis propios por servicio |
| Crear / editar / eliminar | Sí | No |

Proteger `/app/assignments/new` y `/app/assignments/:id/edit` con `RequireRole` para ADMIN. Ocultar acciones de escritura para OWNER, mantener lectura y aplicar la sesión/CSRF existentes. El backend sigue siendo la barrera definitiva. No inferir visibilidad de otros usuarios a partir de opciones del cliente.

## 6. Rutas y navegación

- `/app/assignments`: historial, ADMIN/OWNER.
- `/app/assignments/new`: creación, ADMIN.
- `/app/assignments/:id`: detalle, ADMIN/OWNER.
- `/app/assignments/:id/edit`: edición, ADMIN.

Actualizar `src/app/router/router.tsx`; `src/app/router/navigation.ts` ya contempla el elemento **Asignaciones**. Reutilizar `AppShell`, `RequireAuth` y `RequireRole`; evitar duplicar navegación.

## 7. UX aprobada

### Historial
- Tabla en escritorio (`xl` según patrón actual), tarjetas en móvil, enlaces al detalle.
- Columnas/datos prioritarios: fecha, turno, identificador Pochi, nombre conductor, acciones ADMIN.
- Filtros server-side: rango de fechas (dos `Input type=date`), Pochi, conductor, turno. Si se desea fecha exacta, exponerla como modo alternativo **excluyente** del rango; nunca enviar ambos modos.
- Controles claros de aplicar/limpiar filtros; resetear `page=0` al cambiar filtros; mantener página/tamaño/filtros en query key. Navegación anterior/siguiente y total según metadata. No filtrar únicamente la página en memoria.
- Distinguir: sin asignaciones, sin coincidencias, carga inicial, cambio de página, error recuperable. Evitar que un error de filtros o página vacía se presente como inexistencia total.

### Creación
- Página dedicada con fecha, Pochi, conductor, turno y notas (máximo 500).
- Turnos `MORNING`, `AFTERNOON`, `FULL_DAY` solo aquí.
- Pochis activos y conductores `ACTIVE` como opciones para nuevas asignaciones. Reutilizar `usePochis` y `useDrivers`, considerando roles y datos disponibles. No incluir conductores eliminados si los endpoints los excluyen. Tratar opciones vacías/error/carga de forma explícita.
- Tras éxito, mostrar Sonner indicando si se creó una o dos asignaciones y navegar a `/app/assignments` (decisión A). Invalidar caché de listados.

### Detalle
- Página dedicada con información de la asignación, notas y auditoría (`createdAt`, `createdByName`, `updatedAt`, `updatedByName`, con fallbacks honestos). Acciones de edición/eliminación solo ADMIN.

### Edición
- Página dedicada, campos iguales a creación excepto turno solo `MORNING` o `AFTERNOON`. Preservar visualización del valor histórico aunque un Pochi/conductor ya no esté entre opciones activas; no permitir que el selector cambie el valor silenciosamente. El backend decide si la corrección es válida.

### Eliminación
- Diálogo `Dialog` ya instalado, con Pochi, conductor, fecha y turno; advertir irreversibilidad, cancelar, confirmar, bloquear doble envío. Tras 204, invalidar listas y eliminar/inutilizar caché de detalle; navegar al historial si se elimina desde detalle.

### UI y accesibilidad
- Mantener identidad naranja, estilos existentes, labels, validaciones accesibles, foco, responsive y Sonner.
- Usar `Input type=date` inicialmente. `Textarea` de shadcn/ui puede instalarse **solo si falta** para notas multilínea; no requiere HTML. No instalar Calendar/Popover/Pagination salvo necesidad real: controles de paginación pueden construirse con `Button` existente.

## 8. Implementación técnica orientativa

Crear `src/features/assignments/` siguiendo patrones de `features/drivers` y `features/pochis`:

- `api/assignments.api.ts`: funciones GET/POST/PUT/DELETE con Axios compartido; `ensureCsrfToken()` antes de mutaciones.
- `types/assignment.types.ts`: tipos fieles a DTOs; tipos distintos `AssignmentCreateShift` y `AssignmentShift`; respuesta paginada genérica/local según patrón real.
- `schemas/assignment.schema.ts`: Zod create/update, fechas ISO válidas, IDs enteros positivos, notas <=500; no validaciones inventadas de disponibilidad.
- `hooks/useAssignments.ts`, `useAssignment.ts`, `useAssignmentMutations.ts`: TanStack Query con filtros/paginación, `enabled` para ID válido, invalidación de todas las páginas filtradas, manejo de sesión para evitar caché cruzada después de logout.
- `utils/queryKeys.ts`, `utils/assignmentLabels.ts`: claves jerárquicas y etiquetas en español.
- `components/AssignmentForm.tsx`, `AssignmentActions.tsx`, `DeleteAssignmentDialog.tsx` (ajustar división a patrones existentes sin duplicar lógica).
- `pages/AssignmentsPage.tsx`, `AssignmentDetailPage.tsx`, `AssignmentFormPage.tsx`.

**Atención:** creación devuelve arreglo. No hacer `result.id`; invalidar listados y navegar al historial. Usar `shift` en payload y filtro, no `shiftType`. Paginación con `page` base cero. Reutilizar API de Pochis y Drivers sin crear endpoints alternos. No copiar ciegamente mutations de Drivers: su borrado lógico y respuesta única difieren.

## 9. Manejo de errores

- Seguir interceptor de sesión existente; no duplicar toasts por 401.
- Mostrar mensajes comprensibles para 400/validación, 403/permisos o CSRF, 404/no encontrado, 409/conflicto y otros errores según **respuesta real**. No asumir que todo 409 es duplicado: también pueden intervenir cierres, referencias y reglas de negocio.
- Respetar la estructura real de Problem Details/errores que ya maneja el frontend; mapear campos solo cuando estén presentes. Conservar formulario y permitir corregir/reintentar.
- Si el servidor rechaza una mutación por cierre, cargo, estado diario, conflicto o referencia, mostrar su mensaje seguro sin inventar estado editable ni controles de administración de otros módulos.

## 10. Quality gates y aceptación

1. `npm run lint` y `npm run build` pasan; ejecutar pruebas existentes y nuevas según scripts reales del proyecto.
2. ADMIN accede a historial, detalle, crear, editar y eliminar; OWNER solo historial/detalle; rutas de escritura bloqueadas en frontend y backend.
3. GET usa `/api/pochi-assignments`, filtros correctos, metadata `Page` y páginas base cero; controles funcionan con más de una página.
4. Fecha exacta no se combina con rango; rango inválido no se envía; cambio de filtro reinicia página.
5. Crear MORNING/AFTERNOON devuelve 1 registro; FULL_DAY devuelve 2; UI no asume respuesta única y vuelve al historial con mensaje correcto.
6. Editar nunca ofrece FULL_DAY; notas <=500; IDs y fechas válidos.
7. Historial y detalle muestran nombres del DTO sin N+1 innecesario; auditoría con fallbacks.
8. Selección de activos para crear; edición de registros históricos no pierde selección si entidad ahora inactiva.
9. Eliminación requiere confirmación, procesa 204 y actualiza caché/listado; no se presenta como soft delete.
10. Manejo de 401/403/404/409 y validación sin toasts duplicados ni pérdida silenciosa de datos.
11. Responsive: tabla desktop y tarjetas mobile; carga, vacío, error y reintento; accesibilidad básica.
12. CSRF, sesión y caché se comportan como en incrementos anteriores; no modificar infraestructura transversal salvo necesidad demostrada.

## 11. Procedimiento y límites para Copilot

1. Leer este documento y examinar **archivos reales** de referencia en Drivers/Pochis, router, navegación, API y sesión.
2. Implementar únicamente Incremento 06. No tocar backend, no inventar endpoints/DTOs/permisos/reglas.
3. Resolver diferencias menores por contrato real; si surge bloqueo material, detener ese punto y documentarlo, sin suponer comportamiento.
4. Ejecutar quality gates y reportar resultados verificables, archivos creados/modificados y pruebas manuales pendientes.
5. No declarar terminado hasta que Julio valide funcionalmente el incremento.

## 12. Referencias de inspección

- `06-technical-inspection-report-part1.md` y `part2.md`: arquitectura y archivos reales; **contienen errores de endpoint y de obligatoriedad de paginación corregidos aquí**.
- `06-MATRIZ-PATRONES.md`: ejemplos de referencia, no contratos definitivos.
- `06-NOTAS-TECNICAS.md`, `06-RESUMEN-EJECUTIVO.md`: observaciones de infraestructura, sujetas a precedencia del backend.
- `administra-pochi-contexto-reutilizable-incrementos.md` (o archivo de contexto equivalente actualizado): convenciones y decisiones previas.

**Estado de cierre:** Diseño aprobado; implementación aún pendiente.
