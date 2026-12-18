# Incremento 09 — Weekly Closing Management

## Estado y objetivo
Diseño funcional aprobado; implementación frontend incorporada, pendiente de validación funcional y cierre formal. Consulta y gestión de cierres por OWNER + semana ISO, reutilizando infraestructura existente de AdministraPochi. Incrementos 01–08 cerrados.

## Decisiones aprobadas
- A2: elegir una fecha y derivar año/semana ISO, mostrando lunes-domingo. Respetar semanas 53 y límites de año.
- B2: pendientes agrupados por Pochi, con fecha y motivo.
- C: confirmaciones específicas: crear, cierre administrativo con consecuencias, reapertura con motivo obligatorio, aceptación OWNER irreversible.
- DAY_OFF resuelve el día completo, incluso con asignación sin liquidación. UNION_REST y NOT_WORKED conservan semántica y reglas backend actuales.
- Asignaciones ordinarias requieren cobertura por liquidación, incluida liquidación compartida de ambos turnos; $0 válido según justificación backend.
- OWNER_CLOSED irreversible; no editar movimientos financieros desde ADMIN_CLOSED conforme al backend.

## Contrato backend confirmado en inspección
- GET /api/weekly-closings con filtros opcionales ownerId, weekYear, weekNumber, status: **lista**, no SpringPage.
- POST /api/weekly-closings: ownerId, weekYear, weekNumber; crea OPEN.
- GET /api/weekly-closings/{id}: detalle con pochiIds, completitud, unresolvedDays e historial reopens.
- POST /api/weekly-closings/{id}/admin-close: ADMIN; backend valida semana transcurrida, secuencia, estado y completitud.
- POST /api/weekly-closings/{id}/reopen: ADMIN, reason no vacío, solo ADMIN_CLOSED.
- POST /api/weekly-closings/{id}/owner-close: OWNER autorizado, solo ADMIN_CLOSED; irreversible.
- En 409 de semana incompleta: unresolvedDays con pochiId, date y reason MISSING_ACTIVITY o MISSING_SETTLEMENT. El detalle incluye complete, resolvedDayCount, totalDayCount.
- Consultas para ADMIN y OWNER según backend; creación/cierre admin/reapertura/comentario ADMIN. No inventar endpoint de comentario sin inspeccionar firma real si se incorpora posteriormente.
- La visibilidad histórica de OWNER puede ser parcial tras transferencias. No inferir inexistencia por metadatos ausentes.

## Estructura frontend
Crear feature `frontend/src/features/weekly-closings/` siguiendo organización existente: api, types, hooks, pages, components y utils según necesidad. Reutilizar Axios/CSRF, TanStack Query, React Hook Form/Zod cuando proceda, Table/Card/Badge/Dialog/Skeleton/Select/Input. No agregar dependencias.

### Pantalla 1: listado `/app/weekly-closings`
- Reemplazar placeholder existente en router, sin duplicar navegación.
- ADMIN: filtro OWNER con `usePochiOwnerOptions`, fecha (semana ISO derivada), estado, aplicar/limpiar, creación.
- OWNER: solo sus cierres, sin consultar `/api/users` ni selector OWNER.
- Lista responsive: tabla desktop, tarjetas móvil, badges OPEN/ADMIN_CLOSED/OWNER_CLOSED, detalle navegable; carga, vacío, error y reintento.
- No inventar paginación servidor. No asumir que filtros se aplican sin pulsar Aplicar si se reutiliza patrón de filtros aplicados.

### Pantalla 2: detalle `/app/weekly-closings/:id`
- Propietario, semana ISO, lunes-domingo, estado y metadatos disponibles.
- Pochis del snapshot por ID; resolver etiqueta actual cuando disponible sin alterar atribución histórica; fallback al ID.
- Progreso `resolvedDayCount / totalDayCount`; no equiparar `complete=true` con permiso para cerrar.
- Pendientes agrupados por Pochi; distinguir MISSING_ACTIVITY y MISSING_SETTLEMENT. No inventar acciones de Daily Status ni Settlements dentro de esta feature.
- Historial de reaperturas cuando backend lo exponga y autorice; manejar datos parciales.
- ADMIN: admin-close y reopen con motivo; OWNER: owner-close cuando corresponda. Botones visibles/habilitados según rol y estado, con validación final del servidor.

## Interacciones y seguridad
- Confirmación admin-close debe explicar bloqueo financiero; motivo requerido para reopen; confirmación reforzada de owner-close sin segunda confirmación.
- Deshabilitar botones durante mutación y prevenir doble envío; invalidar lista/detalle tras cada operación, refrescar tras 409.
- Parser específico y tipado para unresolvedDays en 409, preservando `apiErrorMessage` genérico. Mostrar mensajes claros en español; 403/404/401 según patrones existentes.
- Mantener CSRF, sesión y control de roles existentes. Backend es autoridad para secuencia, titularidad y transiciones.

## Fuera de alcance
Reports Management, dashboard, exportaciones, edición Daily Status, edición Settlements desde cierres, endpoints nuevos, librerías nuevas, auditoría adicional, paginación artificial.

## Pruebas de aceptación
1. ADMIN filtra, crea OPEN y consulta detalle; OWNER no ve controles ADMIN.
2. Fecha próxima a Año Nuevo produce año/semana ISO y rango correctos, incluida semana 53 cuando aplique.
3. Lista vacía, errores y cargas correctos en escritorio y móvil.
4. Pendientes agrupados por Pochi con ambos motivos; 409 conserva información y refresca detalle.
5. `complete=true` no promete cierre: backend puede rechazar por secuencia o fecha.
6. ADMIN cierra con confirmación, reabre con motivo, vuelve a cerrar; historial visible cuando autorizado.
7. OWNER confirma cierre definitivo, no puede reabrir; controles y 403 respetados.
8. Cambio de sesión, titularidad histórica parcial, Pochi sin etiqueta actual, 404.
9. Mutaciones invalidan caché y previenen doble envío.
10. No regresiones en navegación ni módulos 01–08.

## Riesgos y pendientes explícitos
- Concurrencia financiera con PostgreSQL aislado: automatización creada pero no ejecutada; no declarar garantía validada.
- PostgreSQL V2 ejecutado manualmente por Julio; validación funcional completa de reapertura aún pendiente.
- No hay UI Daily Status; algunos pendientes no podrán resolverse desde el frontend de este incremento.
- Listado sin paginación backend y metadatos históricos parciales.

## Implementación y cierre
Implementación incorporada: contratos, hooks, rutas/listado, detalle, pendientes, transiciones, confirmaciones y pruebas automatizadas. Cierre formal solo tras pruebas manuales de ADMIN/OWNER y registro explícito de riesgos pendientes.
