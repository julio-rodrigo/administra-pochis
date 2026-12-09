# AdministraPochi — Contexto reutilizable para futuros incrementos frontend

**Versión:** 2026-12-08  
**Propósito:** Transferir decisiones, contratos transversales, archivos ya revisados y metodología entre hilos, evitando volver a solicitar las mismas clases.  
**Naturaleza:** Documento de continuidad, **no** especificación del módulo Drivers ni sustituto del código vigente.

> **Regla principal:** Antes de pedir archivos, consulta este documento y los documentos 01–04. Pide solamente lo nuevo, lo que haya cambiado o lo imprescindible para confirmar un contrato específico. No inventes DTOs, endpoints, permisos ni reglas del siguiente módulo. Si una afirmación aquí difiere del repositorio actual, prevalece el código actual y se informa la diferencia.

## 1. Estado del proyecto y forma de trabajar

- Proyecto personal **AdministraPochi**, aplicación responsive/PWA para escritorio y móvil; escala inicial pequeña (aproximadamente 15 usuarios o menos).
- Backend: Spring Boot, PostgreSQL, autenticación mediante sesión HTTP, remember-me persistente y CSRF.
- Frontend: React 19, TypeScript, Vite, React Router, TanStack Query, Axios, React Hook Form, Zod, Tailwind CSS 4, shadcn/ui con Base UI y preset `base-nova`, Lucide, vite-plugin-pwa, ESLint, Vitest/Testing Library.
- Incrementos completados y validados por el usuario: **01 Foundation**, **02 Authentication**, **03 App Shell & Navigation**, **04 Pochis Management**. El usuario indicó que terminó las pruebas funcionales del 04 y su cierre técnico.
- **Próximo candidato:** Incremento 05, **Drivers Management (Conductores)**. Todavía requiere análisis de su contrato real; no asumir que opera igual que Pochis.
- Idioma de discusión, UI e instrucciones: español. Primero analizar y acordar decisiones, después redactar el documento de implementación y dar instrucciones a Copilot. Implementación en etapas pequeñas, pruebas y aprobación antes de continuar.
- En todo el dominio de Pochis, usar `Pochi`/`pochi`, **nunca** `Vehicle`/`vehicle`.

## 2. Inventario de clases y documentos YA compartidos/revisados

### Backend: infraestructura transversal (no volver a pedir por rutina)

| Archivo | Qué se conoce y cuándo volver a consultarlo |
|---|---|
| `SecurityConfiguration.java` | Configuración Spring Security, rutas y roles, sesión y CSRF. Ya se revisó para Pochis y Users. Para Drivers, comprobar sus reglas específicas si están disponibles en el código o pedir **solo el fragmento relevante** si no está documentado; no asumir permisos. |
| `AuthenticatedUserProvider.java` | Obtención del usuario autenticado y comprobación de cuenta activa. Reutilizable para entender controles de propiedad. |
| `AuthenticationController.java` | Endpoints de autenticación, incluido `GET /api/auth/me`. |
| `AuthenticatedUserResponse.java` | `/api/auth/me` retorna `id`, `name`, `username`, `role` (ADMIN/OWNER). |
| `ApiExceptionHandler.java` | Errores HTTP con Spring `ProblemDetail`; validaciones 400 pueden incluir `errors: {campo: mensaje}`; excepciones específicas a 404/409. Revisar mapeos nuevos de Drivers sin pedir el archivo completo si ya se dispone del contexto. |
| `User.java`, `UserController.java`, `UserService.java`, `UserServiceImpl.java`, `UserResponse.java`, `UserNotFoundException.java` | Usuarios, roles, estado activo, consultas. `GET /api/users` es solo ADMIN y devuelve id/nombre/username/teléfono/rol/activo/fecha. Desactivación lógica. Consultas sobre usuarios pueden reutilizar este contrato; verificar cambios. |

### Backend: módulo Pochis (referencia de patrón, no contrato de Drivers)

`PochiController.java`, `PochiService.java`, `PochiServiceImpl.java`, `CreatePochiRequest.java`, `UpdatePochiRequest.java`, `PochiResponse.java`, `Pochi.java`, `PochiRepository.java`, `PochiMapper.java`, `PochiNotFoundException.java`, `DuplicateEconomicNumberException.java`, `DuplicateLicensePlateException.java`.

- Rutas conocidas: GET `/api/pochis`, GET `/api/pochis/{id}`, POST `/api/pochis`, PUT `/api/pochis/{id}`, PATCH `/api/pochis/{id}/activate`, PATCH `/api/pochis/{id}/deactivate`. **No DELETE**.
- `PochiResponse`: `id`, `economicNumber`, `licensePlate`, `unionName`, `ownerId`, `active`, `createdAt`, `updatedAt`.
- ADMIN consulta todos y escribe; OWNER consulta solo Pochis propios; backend devuelve 404 ante detalle ajeno. Estas reglas son **de Pochis**, no inferirlas para otros dominios.
- Propietarios pueden ser ADMIN u OWNER; conservar propietario inactivo existente, pero no ofrecerlo para nuevas asignaciones en la UX. Sindicato visible, bloqueado y `UNTRAC` en el alcance actual. No extrapolar estos campos a Drivers.
- Para nombres relacionados, ADMIN usa `/api/users`; OWNER usa `/api/auth/me` si corresponde; no inventar `ownerName` en el DTO. Usuarios inactivos siguen siendo identificables en vistas de lectura.

### Frontend: infraestructura compartida ya revisada

| Archivo | Patrón establecido |
|---|---|
| `package.json` | Dependencias y scripts `npm run lint`, `npm run test`, `npm run build`. |
| `components.json` | shadcn `base-nova`, Base UI, aliases y tokens CSS. |
| `index.css` | Tokens semánticos y diseño naranja/blanco; evitar hexadecimales nuevos. |
| `router.tsx`, `navigation.ts` | Rutas bajo `/app`, navegación por roles y placeholders para módulos futuros. Sustituir solo el placeholder del módulo nuevo; evitar wildcard que capture rutas hijas. |
| `RequireAuth.tsx`, `RequireRole.tsx` | Guards ya implementados; protección visual no reemplaza backend. |
| `AppShell.tsx`, `sidebar.tsx`, `ShellPlaceholder.tsx` | App Shell responsive, sidebar/drawer, header y Outlet. No rediseñar ni duplicar layout. |
| `QueryProvider.tsx` | `staleTime: 30_000`, `refetchOnWindowFocus: false`, `retry: 1` global (auth puede sobrescribir). |
| `api.ts` | Axios compartido con `baseURL: import.meta.env.VITE_API_BASE_URL` y `withCredentials: true`. |
| `auth.api.ts`, `useCurrentUser.ts`, `useLogout.ts` | `getCurrentUser()` consulta `/api/auth/me`; logout limpia token CSRF y `queryClient.clear()` antes de navegar a login. `useCurrentUser` no reintenta. |
| `copilot-instructions-frontend.md`, `foundation.md`, `authentication.md`, `app-shell-navigation.md` | Instrucciones y decisiones de incrementos 01–03. |
| `04-pochi-management.md` | Especificación de implementación del 04; referencia de cómo estructurar incrementos. |

**Importante:** el análisis previo encontró que `api.ts` por sí solo no muestra el mecanismo completo de CSRF. En el repositorio actual existe un `csrf.ts` y Copilot reportó interceptor y renovación tras login. Antes de crear mutaciones de Drivers, inspeccionar ese mecanismo existente **en el repositorio**; reutilizarlo, no duplicarlo ni asumir detalles no comprobados.

### Frontend: patrón funcional consolidado en el 04

- Tipos, API, query keys, Zod: `pochi.types.ts`, `pochis.api.ts`, `queryKeys.ts`, `pochi.schema.ts`.
- Hooks: `usePochis.ts`, `usePochi.ts`, `usePochiOwnerOptions.ts`, `usePochiMutations.ts`.
- UI: `PochisPage.tsx`, `PochiDetailPage.tsx`, `PochiForm.tsx`, `PochiFormPage.tsx`, `PochiStatusActions.tsx`.
- Utilidades: `ownerLabel.ts`, `parsePochiId.ts`.
- Pruebas: `pochi-data.spec.ts`, `pochi-hooks.spec.tsx`, `pochi-list.spec.tsx`, `pochi-detail.spec.tsx`, `pochi-form.spec.tsx`, `pochi-status.spec.tsx`, más pruebas del shell.
- Componentes shadcn disponibles tras el 04: `avatar`, `button`, `dropdown-menu`, `input`, `separator`, `sheet`, `sidebar`, `skeleton`, `tooltip`, `card`, `table`, `badge`, `select`, `dialog`, `field`, `label`, `sonner`. Sonner con un solo `<Toaster theme="light" />`; `next-themes` fue dependencia requerida. **Confirmar inventario actual antes de instalar nuevos.**
- Patrón UX acordado en Pochis: tabla escritorio, tarjetas móvil; búsqueda y filtros locales; detalle y formularios en páginas dedicadas; confirmación de desactivación; toasts para resultado general y errores por campo en formularios. **Es una referencia, no decisión automática para Drivers**.

## 3. Reglas transversales para módulos futuros

1. **No pedir otra vez clases transversales por defecto.** Empezar con este inventario y pedir solo contrato de nuevo dominio (controller, DTOs, service/impl y reglas de negocio); solicitar repository/entity/mapper/excepciones únicamente cuando haya una duda concreta.
2. **No inferir autorización por analogía.** Revisar la configuración de seguridad ya conocida y las restricciones dentro del servicio del nuevo módulo. Separar permisos de consulta, creación, edición, cambio de estado y propiedad/visibilidad.
3. **Backend como fuente de verdad:** verificar rutas, HTTP methods, tipos, validaciones, nulabilidad, defaults, normalización, restricciones de unicidad, errores y paginación real. No agregar endpoints ni DTOs ficticios.
4. **Infraestructura compartida:** reutilizar Axios, CSRF, sesión, guards, TanStack Query, tokens, App Shell, componentes y Sonner. No crear un segundo cliente, segundo Toaster o auth paralelo.
5. **Caché y seguridad:** query keys centralizadas por feature; invalidar consultas afectadas después de mutaciones; limpiar datos entre sesiones; no mostrar datos anteriores si se pierde autorización. Verificar comportamiento de caché ante 401/403/404.
6. **Formularios:** React Hook Form + Zod alineados con backend; aplicar valores transformados en payload; mostrar errores 400 por campo y conflictos 409 de forma comprensible; prevenir doble envío. Evitar perder borradores en errores transitorios cuando sea seguro (en Pochis quedó como mejora pendiente).
7. **Responsive y accesibilidad:** probar desde 320 px, escritorio y móvil; estados loading, empty, error, reintento; etiquetas, foco, teclado, contraste y mensajes accesibles.
8. **Incrementos cortos:** diagnóstico y aprobación, capa de datos, hooks, componentes faltantes, listado, detalle, formularios, operaciones, integración y cierre. Adaptar fases al nuevo dominio; no crear componentes por anticipación.
9. **Quality gates:** `npm run lint`, `npm run test`, `npm run build`, pruebas focalizadas y validación manual con backend real cuando corresponda. Informar pruebas ejecutadas, omitidas y advertencias, sin declarar resultados no comprobados.
10. **Git y deuda técnica:** preservar archivos sin seguimiento (p. ej., `card.tsx` en la etapa inicial del 04), revisar diff, no sobrescribir trabajo previo. Se observaron advertencias de `__dirname` en Vite y bundle >500 kB; no son automáticamente bloqueantes, documentar sin refactorizar fuera de alcance.

## 4. Qué solicitar para el Incremento 05: Drivers Management

**Primera tanda, únicamente nueva y específica:**

- Documentación funcional del dominio Conductores, si existe.
- `DriverController.java` (o equivalente).
- `DriverService.java` y su implementación real.
- DTOs de creación, actualización, respuesta y filtros/operaciones específicas del conductor.
- Reglas de seguridad **específicas de Drivers**: pedir solo fragmentos de `SecurityConfiguration.java` si el documento de continuidad no permite confirmar rutas y roles; revisar también `@PreAuthorize`/servicios.

**Segunda tanda, condicionada a preguntas surgidas del código:** entidad `Driver`, repositorio, mapper, excepciones particulares, contratos relacionados (usuarios, asignaciones, estados), errores especiales y consultas. **No pedirlos todos automáticamente.**

### Preguntas que se deben resolver antes de diseñar

- ¿Qué representa exactamente un conductor y qué campos admite el backend?
- ¿Qué operaciones existen realmente: alta, edición, baja lógica, reactivación, consulta, búsqueda?
- ¿Qué puede ver/hacer ADMIN y OWNER? ¿Hay relación con propietario/Pochi? **No asumir.**
- ¿Qué restricciones de duplicados, estado, validaciones y relaciones hay?
- ¿Qué datos relacionados requieren lookup y qué roles pueden consultarlos?
- ¿Qué pantalla, tabla/tarjetas, detalle, formulario y acciones convienen al contrato real?
- ¿Qué componentes ya están instalados y cuáles realmente faltan?

## 5. Cómo usar este archivo en un hilo nuevo

1. Adjuntar **este `.md`** en el nuevo hilo, junto con el mensaje inicial que acompaña al documento.
2. El hilo nuevo debe tomarlo como contexto previo y **no** volver a solicitar `SecurityConfiguration`, `ApiExceptionHandler`, autenticación, `UserController`, configuración de frontend, etc. de manera rutinaria.
3. Si para verificar una regla de Drivers hace falta el **texto exacto** de una clase transversal, solicitar únicamente el fragmento correspondiente o una versión actualizada. Este documento contiene un resumen y un inventario, **no el código fuente completo**.
4. No se garantiza que los adjuntos de un hilo anterior estén disponibles como archivos en el nuevo hilo. Si se necesita auditoría línea por línea, adjuntar el archivo concreto o extraer el fragmento. **Evitar fingir que se inspeccionó código no disponible.**
5. Mantener la separación entre: **confirmado por análisis previo**, **decisión de UX**, **pendiente de verificar en Drivers**.
6. No escribir código ni crear `05-drivers-management.md` hasta terminar el análisis y aprobar las decisiones con Julio.

## 6. Pendientes no bloqueantes heredados

- Pérdida de cambios no guardados al desmontar formulario ante errores de consultas requeridas (Pochis). Priorizar seguridad; mejorar UX de errores transitorios en otra tarea.
- Advertencias Vite `__dirname` y bundle principal grande.
- Evitar interpretar cifras de pruebas de diferentes ejecuciones como comparables sin comprobar selección de suites; durante el 04 se reportaron 85 y luego 72 en momentos distintos.
- Para futuros módulos, registrar evidencia de pruebas reales separada de mocks y tests unitarios.

## 7. Plantilla breve de arranque de análisis (reutilizable)

**Objetivo:** Analizar Incremento 05: Drivers Management, tomando este archivo como contexto consolidado de incrementos 01–04.  
**Primero:** identificar qué está confirmado, qué requiere nuevas clases específicas de Drivers y qué decisiones debemos tomar.  
**No:** volver a pedir clases transversales ya inventariadas salvo cambio o necesidad concreta de código exacto; no inventar contrato; no implementar ni generar documento 05 todavía.  
**Después:** acordar alcance, UX, permisos, pruebas y elaborar instrucciones para Copilot por fases.
