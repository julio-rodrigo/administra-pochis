# AdministraPochi | Incremento 10: Pochi Daily Status Management

**Estado:** manifiesto aprobado para implementación frontend. **Backend:** sin cambios. **Incremento 09:** continúa pendiente de cierre formal.

## 1. Objetivo y alcance
Implementar el CRUD frontend de estados diarios y mejorar la resolución guiada de pendientes desde **Detalle de cierre semanal > Días pendientes**. Reutilizar arquitectura, componentes y servicios existentes. No agregar dependencias, endpoints, DTOs backend, permisos, reglas financieras ni infraestructura.

### Decisiones funcionales definitivas
- ADMIN crea, consulta, edita y elimina; OWNER solo lista y consulta, limitado por el backend a sus Pochis actuales.
- `DAY_OFF` (Día libre, verde): ADMIN decide cuándo otorgarlo, sin validar cinco días. Aplica al Pochi completo, incluso con asignaciones, y no exige liquidaciones ni cargos administrativos.
- `UNION_REST` (Descanso sindical, **naranja**): no puede coexistir con asignaciones del mismo Pochi y fecha.
- `NOT_WORKED` (No trabajado, gris): no puede coexistir con asignaciones; comentario obligatorio, no vacío.
- Los tres estados bloquean nuevas liquidaciones/cargos administrativos para el día; tampoco pueden registrarse si ya existen movimientos financieros incompatibles.
- Un estado por Pochi y fecha. Semanas `ADMIN_CLOSED` o `OWNER_CLOSED` protegen movimientos incluidos en su snapshot. El backend es la autoridad final.
- No introducir estado por conductor ni turno; no inferir actividad operativa de una asignación.

## 2. Contrato backend existente
Base: `/api/pochi-daily-statuses`.
- `POST /`: crear; `GET /`: listado paginado; `GET /{id}`: detalle; `PUT /{id}`: actualizar; `DELETE /{id}`: eliminar.
- Create: `pochiId` positivo, `statusDate` (LocalDate como `YYYY-MM-DD`), `status`, `comment` opcional hasta 500 caracteres (obligatorio no blanco para `NOT_WORKED`).
- Update: `statusDate`, `status`, `comment`; **no cambia Pochi**.
- Response: `id`, `pochiId`, `pochiIdentifier`, `statusDate`, `status`, `comment`, `createdBy`, `createdAt`, `updatedBy`, `updatedAt`.
- Listado: `pochiId`, `status`, `statusDate`, `dateFrom`, `dateTo`, `page`, `size`, `sort`; rango inclusivo; fecha exacta incompatible con rango; rango ordenado. Tamaño inicial 20.
- Errores: 400 validación, 401 sesión, 403 permisos/CSRF, 404 no visible/inexistente, 409 conflicto. Usar `ProblemDetail` y mensajes existentes; no traducir por substrings frágiles.

## 3. Pantallas y rutas
- `/app/daily-statuses`: listado ADMIN/OWNER; filtros Pochi, estado, fecha exacta **o** rango, aplicar/limpiar, paginación, tarjetas móviles y tabla desde `xl`; distinguir sin registros, sin coincidencias y página vacía.
- `/app/daily-statuses/:id`: detalle ADMIN/OWNER; estado, Pochi, fecha, comentario y auditoría tal como la entrega el DTO (identificadores, sin inventar nombres).
- `/app/daily-statuses/new`: creación ADMIN.
- `/app/daily-statuses/:id/edit`: edición ADMIN; Pochi fijo/no editable.
- Reemplazar placeholder existente, conservar entrada de menú “Estados diarios”, proteger rutas de escritura con `RequireRole` y ocultar acciones administrativas a OWNER.
- Usar catálogo `usePochis` sin copiar filtro exclusivo de activos; permitir Pochis históricos/inactivos si están disponibles. No bloquear por estado activo del Pochi.
- Formulario React Hook Form + Zod: validaciones de campos, 500 caracteres, comentario condicional, evitar doble envío, proteger cambios sin guardar, conservar valores ante 409. Aviso informativo para DAY_OFF: afecta todo el Pochi y no requiere liquidaciones/cargos.
- Eliminación con Dialog y confirmación que identifique Pochi, fecha y estado.
- Badges: verde/naranja/gris con etiqueta textual; mantener identidad visual y accesibilidad.
- Filtros y contexto de retorno en URL; preservar al navegar a detalle/editar y volver. Fechas de negocio como strings ISO, sin conversiones de zona horaria.

## 4. Mejora aprobada: acciones en Detalle de cierre semanal
**Ubicación:** componente existente de **Días pendientes** (`PendingDays`), **junto a cada renglón de fecha y motivo**, agrupado por Pochi. No agregar un panel global separado. En móvil, las acciones pueden pasar debajo del texto sin desbordar. Mostrar acciones solo a ADMIN; OWNER conserva lectura.

| Motivo | Acciones por día pendiente | Precarga |
|---|---|---|
| `MISSING_ACTIVITY` (Sin asignación ni estado diario) | **Registrar estado diario** y **Crear asignación** | Pochi + fecha |
| `MISSING_SETTLEMENT` (Asignación sin liquidación) | **Registrar liquidación** | Pochi + fecha |

### Comportamiento
1. Cada acción navega a un formulario existente o nuevo, **sin crear datos automáticamente**. El usuario completa campos faltantes y confirma.
2. Para estado diario, navegar a `/app/daily-statuses/new` con `pochiId` y `statusDate` en query params. Para asignación y liquidación, usar las rutas **reales** de creación encontradas en el router; no inventarlas. Adaptar sus formularios solo para leer `pochiId` y fecha de negocio desde la URL, respetando sus nombres reales y reglas actuales.
3. El flujo de liquidación **no debe adivinar `assignmentId` ni seleccionar silenciosamente una asignación**: `MISSING_SETTLEMENT` puede corresponder a varias asignaciones/turnos en el mismo día. Precargar Pochi y fecha; el usuario selecciona la asignación elegible según el formulario existente. Si el formulario no soporta el contexto, realizar adaptación mínima sin cambiar backend.
4. El día con asignación nueva puede seguir en `MISSING_SETTLEMENT`; no marcarlo resuelto por navegar o guardar asignación. Tras guardar una liquidación, el cierre se recalcula desde servidor; puede haber otras asignaciones pendientes.
5. Conservar contexto de retorno al detalle de cierre (mediante `returnTo` interno validado o navegación equivalente) sin crear redirecciones abiertas. Ofrecer “Volver al cierre” cuando proceda; no forzar navegación automática que descarte el contexto o cambios sin guardar.
6. Actualizar/invalidate caché de Daily Status y `closingKeys.all` tras mutaciones exitosas relevantes; refrescar pendientes al volver. No recalcular completitud en cliente ni alterar reglas de cierre.
7. Si la fecha quedó protegida por cierre, mostrar 409 y mantener el formulario. No prometer que una acción visible garantiza autorización o elegibilidad.
8. Si la ruta o precarga de Assignments/Settlements presenta una incompatibilidad no trivial, documentar el bloqueo específico y resolverlo con la menor adaptación posible; no ampliar APIs ni reescribir esos módulos.

## 5. Implementación técnica acotada
- Crear `features/daily-statuses` con `api`, `components`, `hooks`, `pages`, `schemas`, `types`, `utils` según patrones existentes.
- Reutilizar Axios `api`, `ensureCsrfToken`, TanStack Query, `apiErrorMessage`, Sonner, `Table`, `Card`, `Badge`, `Dialog`, `Select`, `Input`, `Skeleton` y paginación Anterior/Siguiente.
- API tipada, claves de caché propias para listas/filtros/detalles, mutaciones con protección ante cambios de sesión e invalidación del cierre.
- Mantener acciones y filtros locales al feature; no crear framework CRUD ni mover tipos compartidos solo por estética.
- Adaptar `PendingDays` y, solo cuando sea necesario, formularios existentes de Assignments y Settlements para precarga contextual.

## 6. Criterios de aceptación
1. ADMIN realiza CRUD; OWNER consulta sin acciones ni rutas de escritura accesibles.
2. Listado con filtros válidos, paginación 20, persistencia en URL y presentación responsive.
3. Comentario obligatorio únicamente en NOT_WORKED; 500 caracteres; validaciones de fecha y duplicados gestionadas correctamente.
4. DAY_OFF admite asignación y resuelve el día sin liquidación; UNION_REST/NOT_WORKED mantienen restricciones backend.
5. Conflictos 409 y errores 400/403/404 se muestran sin perder datos ni declarar éxito.
6. Edición no permite cambiar Pochi; eliminación requiere confirmación.
7. En Detalle de cierre, cada `MISSING_ACTIVITY` ofrece **dos** acciones con Pochi/fecha precargados.
8. Cada `MISSING_SETTLEMENT` ofrece **Registrar liquidación** con Pochi/fecha precargados y selección explícita de asignación cuando corresponda.
9. OWNER no ve acciones de resolución; en móvil se mantienen legibles junto a cada día pendiente.
10. Tras operaciones exitosas, se refresca completitud de Weekly Closing desde servidor, sin cerrar semanas automáticamente.
11. No hay cambios de backend, dependencias ni infraestructura; no se alteran reglas financieras.

## 7. Validación y reporte
- Ejecutar compilación, lint y pruebas automatizadas existentes/aplicables; agregar pruebas enfocadas para permisos, filtros, formulario, conflictos y precarga contextual según infraestructura actual.
- Validar manualmente ADMIN/OWNER, CSRF, fechas ISO, Pochis inactivos, navegación y retorno, varios turnos/asignaciones, estados vacíos, responsive y semanas cerradas.
- **No declarar aprobada una prueba no ejecutada**. Reportar comandos, resultados, fallos, archivos cambiados y pendientes. No cerrar automáticamente Incremento 09 ni 10.

## 8. Límites y referencias
- Base de diseño: inspecciones `10-pochi-daily-status-management-backend-inspection.md` y `10-pochi-daily-status-management-frontend-inspection.md`.
- No modificar backend, esquema SQL, Flyway, infraestructura, reglas de elegibilidad de DAY_OFF ni lógica de Weekly Closing.
- No inventar rutas de creación para Assignments/Settlements: inspeccionar sus rutas reales durante la implementación. No solicitar clases manualmente.
