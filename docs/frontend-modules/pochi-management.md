# Incremento 04 — Pochis Management

**Proyecto:** AdministraPochi (frontend React 19 + TypeScript + Vite)  
**Estado:** Funcionalidades implementadas; cierre técnico pendiente por el hallazgo de caché descrito en la sección 11.  
**Alcance:** Primer módulo funcional, administración y consulta de Pochis.  
**Precedencia:** Código real del repositorio y contrato backend verificado > este documento cuando exista una discrepancia. Ante una discrepancia material, detenerse y explicarla; no inventar API ni reglas.

## 1. Objetivo y límites

Implementar listado, detalle, creación, edición, activación y desactivación de Pochis dentro del App Shell existente, con experiencia responsive y controles por rol. Reutilizar autenticación, Axios, CSRF, TanStack Query, tokens semánticos y convenciones de los incrementos 01–03.

**Fuera de alcance:** asignaciones de conductores, estados diarios, gastos, liquidaciones, reportes, eliminación física, backend nuevo, paginación del servidor, nuevos filtros HTTP, dark mode, y cambios funcionales de otros módulos. Usar siempre `Pochi`/`pochi`; nunca `Vehicle`/`vehicle` para el dominio.

## 2. Antes de modificar código: inspección obligatoria

1. Leer `docs/copilot-instructions-frontend.md` y documentos de los incrementos 01–03 (ajustar ruta según repositorio).
2. Inspeccionar implementación actual: `src/app/router/router.tsx`, `navigation.ts`, `RequireAuth.tsx`, `RequireRole.tsx`, `src/layouts/AppShell.tsx`, `src/services/api.ts`, `QueryProvider.tsx`, `features/auth/hooks/useCurrentUser.ts`, `useLogout.ts`, `features/auth/api/auth.api.ts`, `features/auth/api/csrf.ts`, tipos de auth, `SessionLostListener`, utilidades y pruebas existentes.
3. Revisar `src/index.css`, `components.json`, `src/components/ui/`, `package.json`, alias de imports y patrón de tests. No asumir existencia de `PageContainer`, `PageHeader`, un `AuthProvider` o un toaster.
4. **CSRF:** `api.ts` solo configura `baseURL` y `withCredentials`; `auth.api.ts` llama a `ensureCsrfToken()` antes de POST. Inspeccionar `csrf.ts` y reutilizar el mecanismo efectivo para POST/PUT/PATCH. No suponer que Axios agrega automáticamente el header CSRF. Verificar renovación/rotación de token y manejo de 403 sin debilitar seguridad.
5. Identificar si ya existe gestión global de 401/403 y no duplicarla. No reemplazar ni reescribir infraestructura estable.
6. Presentar un plan breve con archivos a crear/modificar; implementar en pasos pequeños y validar cada uno.

## 3. Contrato backend confirmado

Base de Pochis: `/api/pochis` (rutas relativas al `api` compartido). No inventar endpoints.

| Método | Ruta | Respuesta | Uso |
|---|---|---|---|
| GET | `/api/pochis` | 200 `PochiResponse[]` | Listado (ADMIN todos, OWNER propios) |
| GET | `/api/pochis/{id}` | 200 `PochiResponse` | Detalles (OWNER solo propios) |
| POST | `/api/pochis` | 201 `PochiResponse` | Crear, solo ADMIN |
| PUT | `/api/pochis/{id}` | 200 `PochiResponse` | Edición completa, solo ADMIN |
| PATCH | `/api/pochis/{id}/activate` | 200 `PochiResponse` | Activar, solo ADMIN |
| PATCH | `/api/pochis/{id}/deactivate` | 200 `PochiResponse` | Desactivar, solo ADMIN |

No hay DELETE, paginación ni búsqueda/filtros en API.

### Tipos de datos

- `PochiResponse`: `id: number`, `economicNumber: string`, `licensePlate: string | null`, `unionName: string`, `ownerId: number`, `active: boolean`, `createdAt: string`, `updatedAt: string`. Las fechas Java son `Instant` serializadas como cadenas; comprobar formato real en integración. Tipos TS deben reflejar nulabilidad comprobada, no inventar campos como `ownerName`.
- `CreatePochiRequest`: `economicNumber` obligatorio no vacío, máximo 10; `licensePlate` opcional, máximo 10; `unionName` opcional, máximo 15; `ownerId` entero obligatorio. Backend normaliza textos (trim y mayúsculas), placa vacía a `null`, sindicato omitido a `UNTRAC`, nuevo Pochi activo.
- `UpdatePochiRequest`: `economicNumber`, `licensePlate`, `ownerId` con las mismas reglas aplicables; **no** incluye `unionName` ni `active`. PUT envía todos los campos obligatorios.
- Número económico único; placa única si existe. Validación backend siempre autoritativa. Alinear Zod con reglas efectivas y normalización; evitar diferencias entre espacios y longitud después de trim. No forzar formato de placa/número económico que el backend no impone.

### Usuarios y autenticación

- `GET /api/users` devuelve `UserResponse[]` y es **solo ADMIN**. `UserResponse`: `id`, `name`, `username`, `phone`, `role`, `active`, `createdAt`.
- `GET /api/auth/me` devuelve `{ id, name, username, role }` (ADMIN/OWNER). OWNER **no** debe llamar `/api/users`.
- `PochiResponse.ownerId` permite a ADMIN resolver nombres mediante la lista de usuarios. Para OWNER, usar `currentUser.name` **solo si** `ownerId === currentUser.id`; no asumir datos ajenos.
- Propietarios pueden ser usuarios ADMIN u OWNER. En nuevas asignaciones, ofrecer solo usuarios activos de ambos roles. En edición, si el propietario actual está inactivo, mostrarlo como valor actual identificable, sin ofrecerlo como nueva selección; permitir guardar cambios de otros campos conservando su ID. Si la selección no puede representar ese caso de forma segura, detenerse y proponer alternativa, sin cambiar backend.
- El servicio backend acepta IDs de usuarios inactivos; la exclusión de nuevas selecciones es regla de UX acordada, **no** garantía de backend. No afirmar que el servidor la valida.

### Errores

- Backend usa `ProblemDetail` (`status`, `detail`, y opcionalmente `errors: Record<string,string>` para errores de validación).
- 400: errores por campo cuando `errors` esté disponible; 404: Pochi o usuario no encontrado según contexto; 409: duplicado de número económico o placa; 401: sesión ausente; 403: acceso denegado/CSRF; red/5xx: error general y reintento apropiado.
- Los 409 no incluyen un código de error estructurado que distinga campos: no depender de parsear mensajes en inglés como única lógica. Mostrar un mensaje general claro y conservar datos del formulario. No exponer errores técnicos crudos al usuario.
- Para 404 en detalle, mostrar estado de no encontrado sin filtrar existencia de Pochis ajenos. Un 404 de propietario durante guardado debe presentarse como error del formulario, no redirigir a detalle no encontrado.

## 4. Permisos y rutas

| Operación | ADMIN | OWNER |
|---|---|---|
| Listar | Todos | Propios (filtrados por backend) |
| Detalle | Cualquiera | Propios |
| Crear | Sí | No |
| Editar / cambiar propietario | Sí | No |
| Activar / desactivar | Sí | No |

Rutas propuestas y aprobadas:

- `/app/pochis`: listado, ambos roles.
- `/app/pochis/new`: creación, ADMIN.
- `/app/pochis/:id`: detalle, ambos roles con control backend.
- `/app/pochis/:id/edit`: edición, ADMIN.

`router.tsx` genera placeholders desde `navigationItems` con rutas wildcard. **Sustituir solamente el placeholder de Pochis** por rutas explícitas, evitando colisiones de `new` y `:id` y conservando los placeholders de otros módulos. Mantener `RequireAuth`, `RequireRole`, `AppShell` y `SessionLostListener`; no modificar la navegación global salvo lo indispensable. Los botones y enlaces se ocultan por rol, pero la autorización efectiva permanece en Spring Security.

## 5. Diseño visual y UX aprobados

- Mantener App Shell, sidebar clara naranja/blanca, preset `base-nova`, Lucide, tipografía, espaciados y tokens semánticos existentes. No añadir colores hex arbitrarios ni rediseñar el layout. Responsive y accesible.
- **Listado desktop:** tabla simple con número económico, placa, sindicato, propietario, estado y acciones. **Móvil:** tarjetas con datos y acciones equivalentes, sin scroll horizontal obligatorio. Un solo estado de datos para ambas vistas.
- **Búsqueda:** inmediata y local por número económico o placa, sin solicitudes por tecla; ignorar mayúsculas/minúsculas y espacios de entrada. **Filtro:** Todos / Activos / Inactivos, aplicación inmediata. **Orden:** número económico ascendente con comparación estable; no asumir paginación.
- Mostrar estados loading (Skeleton), vacío sin registros, vacío por filtros, error con reintento, y accesibilidad de estados. ADMIN ve botón “Nuevo Pochi”; OWNER no.
- **Detalle en página dedicada:** información general (número económico, placa, sindicato, propietario, estado), información del registro (creación/actualización), acciones solo ADMIN. Si no hay placa mostrar “Sin placa”; fechas con formato legible, sin asumir zona horaria del servidor.
- **Creación en página dedicada:** número económico obligatorio, placa opcional, sindicato visible como `UNTRAC` **bloqueado** (no editable por usuario), propietario mediante selector de usuarios activos. Enviar `UNTRAC` explícitamente o permitir default backend, pero verificar payload; inputs HTML `disabled` no se incluyen automáticamente en `FormData`. Tras crear, toast de éxito y navegar a `/app/pochis/{id}` usando el ID retornado.
- **Edición en página dedicada:** número económico, placa, propietario; sindicato solo lectura (no incluirlo en PUT); preservar propietario actual inactivo si no se cambia. Tras guardar, toast y navegar a detalle.
- **Activación/desactivación:** acciones solo ADMIN; confirmar **desactivación** con Dialog accesible, aclarando que no es borrado físico. Activación puede ejecutarse con feedback inmediato; no mostrar acción redundante según estado. Operaciones idempotentes desde el estado del backend. No implementar DELETE.
- Enviar mensajes en español, concisos, consistentes. Mostrar errores por campo debajo de controles; usar toast para éxito y fallos generales.

## 6. Componentes shadcn/ui

Ya existen: `avatar`, `button`, `dropdown-menu`, `input`, `separator`, `sheet`, `sidebar`, `skeleton`, `tooltip`.

Instalar **solo los necesarios** para el incremento mediante CLI shadcn compatible con el proyecto (`components.json`: `base-nova`, Base UI): `table`, `card`, `badge`, `select`, `dialog`, `field`, `sonner` (ajustar selección exacta si CLI/versión del proyecto difiere). Revisar código generado y dependencias. No instalar otra librería de tablas ni construir controles custom donde haya shadcn adecuado. Integrar `<Toaster />` una sola vez en el árbol de aplicación, respetando el tema/tokens. Verificar compatibilidad con versión instalada, sin asumir API de componentes.

## 7. Arquitectura de datos e integración

- Ubicar módulo en `src/features/pochis/`, con organización mínima coherente con features existentes (API, types, hooks, pages, components, validaciones); evitar abstracciones prematuras.
- Reutilizar `src/services/api.ts`: Axios con `baseURL: import.meta.env.VITE_API_BASE_URL` y `withCredentials: true`. No duplicar cliente ni interceptores. Implementar funciones API tipadas para endpoints confirmados.
- Inspeccionar y reutilizar `ensureCsrfToken`/`csrf.ts` en POST/PUT/PATCH; no usar un token fijo ni omitir CSRF. Probar comportamiento tras login, rotación, expiración y logout.
- TanStack Query: claves centralizadas por feature (ejemplo `['pochis']`, `['pochis','detail',id]`, con nombres coherentes); `useQuery` para lista/detalle, `useMutation` para cambios. Invalidar lista y detalle relevantes tras mutación exitosa; navegación después de guardar usando respuesta. No sobrescribir configuración global (`staleTime 30s`, `refetchOnWindowFocus false`, `retry 1`) sin justificación. Evitar optimistic updates en este incremento.
- Query separada de usuarios para ADMIN, compartida por listado, detalle y formularios; no cargar usuarios para OWNER. Resolver nombres con un mapa por ID, conservando fallback útil si no está disponible. El selector ofrece solo usuarios activos, salvo la conservación del propietario inactivo actual.
- `useCurrentUser()` usa query de `/api/auth/me`; `useLogout()` hace `clearCsrfToken()`, `queryClient.clear()` y navega a login tras éxito. Mantener ese flujo; datos de Pochis no deben sobrevivir a cambio de sesión/logout. Revisar `SessionLostListener` para pérdida de sesión durante requests. No mostrar datos de usuario anterior.
- Evitar dobles notificaciones, solicitudes redundantes y estados de carga que bloqueen indefinidamente. Deshabilitar submit mientras una mutación está pendiente y prevenir doble envío.

## 8. Calidad, pruebas y aceptación

### Pruebas automatizadas (Vitest + Testing Library y mocks según infraestructura existente)

1. ADMIN ve listado global, botón de crear y acciones; OWNER ve solo lectura, no se llama `/api/users`.
2. Las rutas `/new` y `/:id/edit` deniegan acceso OWNER; `/app/pochis/:id` respeta 404 sin revelar registros ajenos.
3. Búsqueda por número económico/placa, filtros de estado y orden; tabla/tarjetas muestran la misma información.
4. Empty state real, empty state por filtros, loading, fallo de red y reintento.
5. Zod valida obligatorio, longitudes, `ownerId`, placa opcional; trim/mayúsculas compatibles con backend; sindicato fijo UNTRAC en creación.
6. Creación: payload correcto, CSRF, evita doble submit, toast y navegación a detalle con ID retornado.
7. Edición: PUT completo, no envía sindicato/active, preserva propietario inactivo si no cambia, invalidación de caché, navegación.
8. Activar/desactivar: acciones por estado, confirmación al desactivar, mutación correcta, feedback y actualización.
9. Errores 400 `errors` por campo, 409 genérico claro, 404 contextual, 401/403 respetando flujo existente, red/5xx sin mensajes crudos.
10. Logout/pérdida de sesión limpia datos sensibles y no deja renderizar información del usuario previo.
11. Accesibilidad: labels, mensajes de error asociados, navegación por teclado, foco en Dialog, estados `aria-*` cuando corresponda, contraste/tokens.
12. Responsive: comprobar anchos móviles y desktop, sin overflow, sin acciones ocultas inaccesibles.

### Gates obligatorios

```bash
npm run lint
npm run test
npm run build
```

Además, prueba manual con backend real levantado: login ADMIN y OWNER, CRUD permitido, OWNER no puede escribir, CSRF en mutaciones, logout/login con otra cuenta, duplicados, propietario inactivo, búsqueda/filtros, móvil y escritorio. Documentar qué fue probado realmente y qué quedó sin verificar; no afirmar éxito de pruebas no ejecutadas.

## 9. Secuencia de trabajo para Copilot

1. Inspección de repositorio y resumen de compatibilidad, sin cambios aún.
2. Tipos, API y validaciones; tests correspondientes.
3. Queries y mutations con CSRF, errores y caché; tests.
4. Instalar componentes shadcn requeridos y Sonner; configurar Toaster único.
5. Listado responsive con búsqueda/filtros y estados; tests.
6. Detalle y resolución de nombres por rol; tests.
7. Creación y edición, selección de propietarios, navegación; tests.
8. Activación/desactivación y confirmación; tests.
9. Integrar rutas sin romper placeholders restantes; pruebas de permisos.
10. Ejecutar gates, revisión responsive y prueba end-to-end manual; entregar resumen de archivos cambiados, comandos, resultados y riesgos pendientes.

**Regla de ejecución:** cambios incrementales, respetar instrucciones existentes, no modificar backend ni inventar contratos. Si una API o componente existente no coincide con lo documentado, informar la diferencia antes de tomar decisiones que alteren el alcance.

## 10. Criterio de terminado

Incremento 04 se considera terminado cuando ADMIN administra Pochis y OWNER consulta solo los propios, la UX aprobada funciona en móvil y escritorio, errores y CSRF se gestionan correctamente, caché no filtra datos entre sesiones, todas las pruebas/gates aplicables pasan y no se han alterado los módulos anteriores.

## 11. Revisión de cierre técnico — 2026-12-08

**Resultado: cierre pendiente.** El usuario informó que las pruebas funcionales fueron satisfactorias. La revisión de código encontró implementadas las rutas y operaciones previstas, pero el siguiente hallazgo impide confirmar el criterio de aislamiento de caché entre sesiones.

### Hallazgo bloqueante

- **Creación y edición pendientes durante logout:** los callbacks de éxito de `useCreatePochi` y `useUpdatePochi` escriben el detalle en caché sin comprobar que la sesión siga siendo la misma. Una respuesta exitosa posterior a `queryClient.clear()` puede volver a insertar datos de la sesión anterior; el formulario también puede emitir un toast y navegar después de la pérdida de sesión. Se reprodujo la escritura tardía con ambos hooks reales y respuestas simuladas. Las mutaciones de estado ya tienen una comprobación de sesión, pero no cubren creación ni edición. Corregir y añadir regresiones para logout y cambio de cuenta antes de cerrar.

### Validación ejecutada

Ejecutada desde `frontend/` con las dependencias disponibles:

| Comando | Resultado |
|---|---|
| `npm run lint` | Aprobado. |
| `npm run test` | Aprobado: 10 archivos, 92 pruebas, 0 fallidas, 0 omitidas. |
| `npm run build` | Aprobado: TypeScript y build de Vite. |

Se revisaron la configuración y el código de las pruebas, sin encontrar exclusiones explícitas ni pruebas `skip`, `todo` u `only`. Las pruebas automatizadas emplean respuestas simuladas. El usuario comunicó resultados funcionales satisfactorios; no se aportaron en esta sesión los casos, el entorno ni la evidencia detallada de esas pruebas, por lo que no se atribuyen aquí verificaciones específicas a un backend real.

### Deuda técnica y observaciones

- Vite advierte que `__dirname` en `vite.config.ts` no es compatible con el futuro cargador nativo de configuración.
- El bundle JavaScript principal minificado supera los 500 kB: 830.93 kB (263.74 kB gzip). Evaluar división de código.
- Al fallar una consulta requerida, el formulario se desmonta y se pierden cambios no guardados; evaluar cómo preservarlos sin permitir envíos con datos inválidos.
- Confirmar y registrar la evidencia de las comprobaciones funcionales con backend real, incluyendo CSRF, permisos, cambio de sesión y responsive.
- La generación de componentes añadió `"use client"` a `src/components/ui/separator.tsx`, un componente compartido ajeno a Pochis. El cambio es incidental y no se ha revertido durante esta revisión; decidir si se conserva antes del commit.
- El lockfile incluye las dependencias aprobadas `sonner` y `next-themes`, además de cambios de metadatos de dependencias transitivas. No se observaron cambios de versión de paquetes existentes en ese diff.
- La puerta formal `completeness` del flujo de migración no está aprobada: no se encontraron los artefactos de constitución, plan y checkpoints requeridos, ni un veredicto de smoke test con instalación congelada y build de todos los módulos. Los tres comandos de frontend anteriores sí fueron ejecutados; no se ejecutó una instalación ni un build del backend durante esta revisión.

Fuera de la directiva incidental de `separator.tsx`, los cambios rastreados corresponden a dependencias, rutas de Pochis, Toaster y adaptación de la prueba del App Shell. Los demás módulos conservan sus placeholders; no se observaron cambios de backend. `card.tsx` ya existía sin seguimiento y se conservó.
