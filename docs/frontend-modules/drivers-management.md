# AdministraPochi — Incremento 05: Drivers Management

## 1. Objetivo y límites
Implementar la administración de conductores en el frontend existente, respetando la arquitectura y experiencia del Incremento 04. No modificar el backend, inventar endpoints ni duplicar infraestructura. Antes de modificar archivos, inspeccionar el patrón real de `features/pochis`, rutas, cliente Axios/CSRF, TanStack Query, formularios, guards, estilos y pruebas; adaptar los nombres y ubicaciones a las convenciones existentes.

## 2. Contrato backend confirmado
Base: `/api/drivers`.

| Método | Ruta | Respuesta / comportamiento |
|---|---|---|
| GET | `/api/drivers` | `DriverResponse[]` de conductores visibles no eliminados |
| GET | `/api/drivers/deleted` | `DriverResponse[]` eliminados, solo ADMIN |
| GET | `/api/drivers/{id}` | `DriverResponse` |
| POST | `/api/drivers` | `201`, `DriverResponse` |
| PUT | `/api/drivers/{id}` | `DriverResponse` |
| PATCH | `/api/drivers/{id}/activate` | `DriverResponse` |
| PATCH | `/api/drivers/{id}/deactivate` | `DriverResponse` |
| PATCH | `/api/drivers/{id}/employment-status` | `DriverResponse`; no usar en UI inicial |
| DELETE | `/api/drivers/{id}` | `204`, eliminación lógica |
| PATCH | `/api/drivers/{id}/restore` | `DriverResponse` |

`DriverResponse`: `id: number`, `firstName: string`, `firstLastName: string`, `secondLastName: string | null`, `fullName: string`, `curp: string`, `bloodType: BloodType`, `employmentStatus: DriverStatus`, `createdAt: string`, `updatedAt: string`. No contiene `deleted` ni `deletedAt`.

`DriverCreateRequest`: `firstName` obligatorio máximo 40, `firstLastName` obligatorio máximo 40, `secondLastName` opcional máximo 40, `curp` obligatoria con exactamente 18 caracteres alfanuméricos (backend admite espacios exteriores), `bloodType` obligatorio. Backend normaliza CURP a mayúsculas, detecta duplicados y crea con `ACTIVE` y `deleted=false`.

`DriverUpdateRequest`: `firstName`, `firstLastName`, `secondLastName`, `bloodType`, `employmentStatus` (obligatorio). **No incluye CURP.** Es PUT, no PATCH parcial.

Enums:
- `DriverStatus`: `ACTIVE`, `INACTIVE`.
- `BloodType`: `A_POSITIVE`, `A_NEGATIVE`, `B_POSITIVE`, `B_NEGATIVE`, `AB_POSITIVE`, `AB_NEGATIVE`, `O_POSITIVE`, `O_NEGATIVE`. Mostrar etiquetas A+, A-, B+, B-, AB+, AB-, O+, O-; enviar enum original.

Reglas: desactivar establece INACTIVE; eliminar marca `deleted=true`, fecha de eliminación y estado INACTIVE; restaurar quita marca y fecha, **sin reactivar**. CURP única incluso frente a registros eliminados (la comprobación usa `existsByCurp` sin filtro). El mapper construye `fullName`.

## 3. Seguridad y alcance
- ADMIN: consultar todos los no eliminados; crear, editar, activar, desactivar, eliminar, ver eliminados y restaurar.
- OWNER: consultar listado y detalle únicamente de conductores visibles por asignaciones a Pochis de su propiedad. No puede administrar ni ver eliminados.
- El filtrado por OWNER ocurre en backend a través de `PochiAssignment`; no replicar reglas de propiedad en frontend.
- Reutilizar `RequireAuth`, `RequireRole` y controles de visibilidad existentes. Proteger rutas, no solo ocultar botones. Backend es autoridad final.

## 4. Pantallas y rutas frontend propuestas
- `/drivers`: listado ADMIN/OWNER.
- `/drivers/new`: creación ADMIN.
- `/drivers/deleted`: eliminados ADMIN.
- `/drivers/:id`: detalle ADMIN/OWNER.
- `/drivers/:id/edit`: edición ADMIN.
Asegurar resolución correcta de rutas estáticas (`new`, `deleted`) frente a `:id`.

### Listado
Tabla en escritorio y tarjetas en móvil, siguiendo Pochis. Columnas: nombre completo, CURP, tipo de sangre, estado, acciones. Búsqueda local por nombre completo o CURP; filtro local Todos / Activos / Inactivos. **Sin filtro por sangre ni paginación inicial.** Badge verde Activo, gris Inactivo. ADMIN ve Nuevo conductor y menú Ver/Editar/Activar o Desactivar/Eliminar; OWNER solo Ver detalles. Estados skeleton, vacío, sin coincidencias, error y reintento.

### Detalle
Página con secciones: encabezado (nombre, estado, volver, acciones ADMIN), datos personales (nombres, CURP completa copiable, sangre), metadatos (ID, creación, actualización). Sin historial de asignaciones en este incremento. Móvil a una columna. ADMIN puede editar, activar directamente, desactivar con confirmación y eliminar con confirmación. OWNER solo lectura.

### Formularios
Páginas dedicadas, React Hook Form + Zod. Creación: nombre, primer apellido, segundo apellido opcional, CURP, sangre. Normalizar CURP a mayúsculas y quitar espacios exteriores; validar 18 alfanuméricos; selector de sangre sin default. Edición: CURP visible solo lectura, estado laboral visible solo lectura, editar nombres y sangre. PUT requiere incluir `employmentStatus` actual. Antes del PUT, refrescar y comparar estado laboral con el inicialmente cargado; si cambió, detener envío e informar para evitar sobrescritura silenciosa. Reconocer que no hay garantía de concurrencia atómica en el contrato. Confirmar salida con cambios sin guardar. Éxito de creación/edición: toast y navegación al detalle. Conservar formulario ante error.

### Eliminados
Vista independiente ADMIN, tabla/tarjetas, búsqueda nombre/CURP, acción Restaurar con confirmación. No mostrar fecha de eliminación (no viene en DTO). Al restaurar, permanecer en eliminados, refrescar listas y mostrar toast. El registro restaurado permanece inactivo.

## 5. Confirmaciones y mutaciones
- Activar: directo, sin confirmación.
- Desactivar: confirmar; advertir que no estará disponible para nuevas asignaciones y que las existentes no se eliminan automáticamente.
- Eliminar: diálogo destructivo con nombre, desaparición del listado, cambio a inactivo, preservación de historial y posibilidad de restauración. Desde listado permanecer allí; desde detalle volver al listado.
- Restaurar: confirmar y explicar que no se reactiva automáticamente.
- Deshabilitar acciones durante la mutación, impedir doble envío, mantener diálogo ante error. Sin actualizaciones optimistas.

## 6. Arquitectura y caché
Seguir `features/pochis` en la estructura real, usando tipos, API, hooks, componentes, páginas y schemas según convenciones presentes. No crear nuevos Axios, QueryClient, CSRF, guards, tokens ni bibliotecas.

Consultas: lista principal, detalle por ID, lista eliminados. Query keys conceptuales: `['drivers']`, `['drivers','list']`, `['drivers','detail',id]`, `['drivers','deleted']`. Filtros locales no forman parte de query keys. Hooks separados para crear, editar, activar, desactivar, eliminar y restaurar. Invalidar lista al crear; lista y detalle al editar/cambiar estado; listas y detalle al eliminar/restaurar. Evitar que un detalle eliminado siga mostrándose desde caché obsoleta. Respetar manejo global de 401/403 y `ProblemDetail`; errores 400 por campo cuando aplique, 404, 409 (incluida CURP duplicada) y fallos inesperados.

## 7. Calidad y pruebas
Usar Vitest/Testing Library y comandos existentes. Cubrir:
- Creación: obligatorios, límites 40, apellido opcional, CURP 18 alfanuméricos y normalización, sangre obligatoria, CURP duplicada, éxito y navegación.
- Edición: precarga, CURP y estado solo lectura, PUT completo, comparación de estado concurrente, descarte de cambios, error sin pérdida de datos.
- Listado: búsqueda nombre/CURP, estados, filtros combinados, sin peticiones adicionales, vacío/error/reintento.
- Mutaciones: confirmaciones, estado pending, sin doble envío, éxito/error, invalidación, eliminación lógica, restauración sin activación.
- Roles: ADMIN completo, OWNER solo lectura y rutas administrativas bloqueadas incluso por URL.
- Responsive desde 320px, teclado, foco, etiquetas, mensajes accesibles, diálogos, contraste, sin scroll horizontal global.
- Quality gates: typecheck, lint, tests, build, smoke de auth, navegación y Pochis Management sin regresiones.

## 8. Fuera de alcance
No implementar asignaciones ni su historial en detalle, editar CURP, eliminación física, endpoints nuevos, paginación de servidor, filtro de sangre, roles nuevos, infraestructura duplicada o bibliotecas innecesarias.

## 9. Checklist de aceptación manual
ADMIN: iniciar sesión; listar y filtrar; crear; abrir detalle; editar; desactivar; activar; eliminar; ver eliminados; restaurar; comprobar INACTIVE; activar nuevamente. OWNER: listar solo visibles, abrir detalle permitido, verificar ausencia de acciones y bloqueo de rutas administrativas. Probar en escritorio y móvil; revisar errores y regresiones.

## 10. Instrucciones de ejecución para Copilot
1. Leer este documento y el contexto reutilizable de incrementos.
2. Inspeccionar implementación real del Incremento 04 y convenciones actuales; reportar cualquier incompatibilidad material antes de inventar soluciones.
3. Implementar exclusivamente Drivers Management conforme al contrato y decisiones aprobadas.
4. Ejecutar y corregir quality gates; reportar archivos modificados, decisiones técnicas, pruebas y limitaciones reales.
5. No alterar backend ni ampliar alcance sin consultar.
