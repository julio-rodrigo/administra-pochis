# Incremento 03: App Shell, Navigation & Visual Foundation

**Proyecto:** AdministraPochi  
**Estado:** Diseño aprobado para implementación  
**Alcance:** Shell autenticado, navegación por rol, bases visuales y estructura de páginas. No implementar módulos de negocio ni dashboards reales.

## 1. Contexto y restricciones

Incremento 01 completado: React 19, TypeScript, Vite, React Router, TanStack Query, Axios `withCredentials`, React Hook Form, Zod, Tailwind CSS 4, shadcn/ui (Base UI, preset Nova), Lucide, vite-plugin-pwa y ESLint. Existen QueryProvider, cliente Axios, `VITE_API_BASE_URL` y estructura inicial.

Incremento 02 completado y validado con Spring Boot: sesión HTTP con cookie `JSESSIONID` HttpOnly, remember-me persistente (siempre true en login), CSRF `HttpSessionCsrfTokenRepository`, CORS explícito, roles ADMIN y OWNER, login/logout, renovación de CSRF, `/api/auth/me`, restauración de sesión, 401 vs 403, limpieza de caché y CSRF, `RequireAuth`, `RequireRole` y retorno a ruta solicitada.

**No introducir Redux/Zustand ni guardar autenticación en localStorage/sessionStorage.** Reutilizar exactamente las abstracciones existentes. No modificar el contrato de seguridad ni inventar endpoints.

## 2. Decisiones cerradas

- Identidad: Pochis blancos con franjas naranjas; **naranja como primario**, superficies claras y neutrales cálidos.
- Desktop: sidebar **clara**, persistente, agrupada por dominios, header superior y contenido principal. Sin colapso inicialmente.
- Mobile: header compacto y **Sheet/Drawer lateral** con las mismas agrupaciones. Sin bottom navigation en este incremento.
- Motivo de aplazar navegación híbrida: técnicamente viable, pero añade un segundo sistema de destinos, estados activos y pruebas responsive; Reportes y Cierres semanales son candidatos a accesos rápidos futuros, no justifican duplicar navegación en el shell inicial.
- Breakpoint estructural inicial `md` (768px), ajustable tras inspección visual.
- Usuario: iniciales, nombre y rol; no requerir avatar remoto. Logout en menú de usuario, disponible en desktop y mobile.
- Misma estructura de AppShell para ADMIN y OWNER; navegación filtrada por rol.
- `/app` es Home/Dashboard. En este incremento, página mínima sin estadísticas ficticias. Dashboard por rol en incremento futuro.
- Dark mode: preparar tokens y contrastes para futura variante `.dark`; **no implementar selector ni persistencia de tema** ahora. Una sidebar oscura es candidata para el modo nocturno, no decisión de este incremento.
- No implementar offline de datos autenticados, caché de respuestas privadas ni nuevas estrategias de service worker.

## 3. Arquitectura y rutas

```text
Public routes
  /login
Authenticated routes
  RequireAuth
    AppShell
      /app                   -> Home placeholder
      /app/pochis           -> placeholder protegido
      /app/drivers          -> placeholder protegido
      ...
      ADMIN-only routes     -> RequireRole(ADMIN)
```

Adaptar el árbol de rutas al router real del proyecto, sin recrearlo ni romper los guards. `AppShell` contiene sidebar, header, main y `Outlet`; no autentica ni autoriza por sí mismo. `RequireRole` permanece en los límites de ruta y Spring Security es la autoridad final. Mantener el retorno a la ruta originalmente solicitada.

Crear destinos placeholder **solo cuando aporten valor para validar navegación**, claramente identificados como no implementados. No crear pantallas CRUD ni llamadas a APIs de negocio. Para rutas no disponibles, no presentar enlaces que conduzcan a un 404 accidental; alternativamente, usar placeholders compartidos para validar el mapa de navegación.

## 4. Mapa de navegación propuesto

Los nombres son etiquetas UI, no contratos de endpoints. Agrupaciones:

| Grupo | Destino | ADMIN | OWNER | Recurso de referencia |
|---|---|---|---|---|
| General | Inicio | Sí | Sí | `/app` |
| Operación | Pochis | Sí | Sí | `/api/pochis` |
| Operación | Conductores | Sí | Sí | `/api/drivers` |
| Operación | Asignaciones | Sí | Sí | `/api/pochi-assignments` |
| Operación | Estados diarios | Sí | Sí | `/api/pochi-daily-statuses` |
| Finanzas | Liquidaciones | Sí | Sí | `/api/settlements` |
| Finanzas | Deudas | Sí | Sí | `/api/driver-debts` |
| Finanzas | Cobros administrativos | Sí | Sí | `/api/administration-charges` |
| Finanzas | Gastos | Sí | Sí | `/api/expenses` |
| Finanzas | Cierres semanales | Sí | Sí | `/api/weekly-closings` |
| Análisis | Reportes | Sí | Sí | `/api/reports` (OWNER solo rutas semanales) |
| Configuración | Usuarios | Sí | No | `/api/users` |
| Configuración | Reglas y catálogos | Sí | No | `/api/settlement-rules`, `/api/administration-fee-rules`, `/api/expense-types` |

Configurar navegación declarativamente con identificador estable, etiqueta, ruta, icono Lucide, grupo y roles permitidos. Evitar comprobaciones de rol dispersas en componentes visuales. Estado activo por coincidencia de ruta, incluidos subpaths. Grupos sin destinos visibles se omiten. No implementar submenús anidados de momento.

**Permisos:** ADMIN tiene GET/POST/PUT/PATCH/DELETE en los recursos enumerados; también `GET /api/drivers/deleted`. OWNER solo GET en endpoints específicos listados por el backend para Pochis, Conductores, Gastos, Asignaciones, Liquidaciones, Deudas y pagos, Cobros administrativos, Estados diarios, Cierres semanales y Reportes semanales. Excepción: OWNER puede `POST /api/weekly-closings/{id}/owner-close`. Ambos pueden `GET /api/auth/me`, `POST /api/auth/change-password`, `POST /api/auth/logout`. El backend aplica `denyAll` a rutas no permitidas.

No inferir acceso de OWNER a todos los subpaths de un recurso. No implementar `OWNER = read-only` como regla universal. La visibilidad de enlaces es UX, **no** control de seguridad. El backend debe filtrar los registros correspondientes al propietario; no confiar en filtros del frontend.

## 5. Estructura visual y responsive

**Desktop (`md` en adelante):** sidebar de ~256px con marca, grupos, iconos, textos y selección activa; header con contexto de página y menú de usuario; `main` flexible con scroll apropiado y contenido centrado con ancho máximo razonable. Evitar doble scroll y desbordamiento horizontal.

**Mobile (< `md`):** sidebar persistente oculta; header con botón de menú, identidad compacta y menú de usuario; Sheet/Drawer accesible con grupos de navegación; cerrar al seleccionar destino, al pulsar Escape o fuera del panel; restaurar foco al disparador. No mostrar navegación inferior. Mantener targets táctiles cómodos y safe areas (`env(safe-area-inset-*)`) cuando corresponda.

**Header:** no añadir buscador global, notificaciones ni breadcrumbs complejos sin casos de uso. Título/descripción pueden vivir en `PageHeader`, evitando duplicarlos en header y página. Menú usuario muestra iniciales, nombre, rol y acción Cerrar sesión. Si el contrato real de `/api/auth/me` no expone un nombre, usar el identificador disponible sin inventar propiedades.

**Logout:** llamar el flujo existente del Incremento 02 y respetar limpieza de estado, caché y CSRF. No duplicar implementación ni añadir confirmación innecesaria.

**Páginas futuras:** patrón `PageContainer` -> `PageHeader` (título, descripción opcional, acciones) -> `PageContent`. Espaciado responsive; acciones apilables en mobile; contenido capaz de alojar filtros, tablas y tarjetas. No imponer estructura visual a todos los contenidos mediante estilos rígidos.

## 6. Visual foundation y tokens

Usar tokens semánticos Tailwind CSS 4 + shadcn/ui, compatibles con preset Nova y Base UI. **Prohibido hardcodear colores en componentes de negocio o shell** (`bg-orange-600`, hex directos, etc.). Los valores concretos viven solo en la definición del tema.

### Paleta inicial candidata (validar contraste y aspecto renderizado)

| Token/intención | Valor candidato light |
|---|---|
| `primary` | `#EA580C` |
| primary hover (derivado de tema) | `#C2410C` |
| `background` | `#FAFAF9` |
| `card` | `#FFFFFF` |
| `foreground` | `#1C1917` |
| `muted-foreground` | `#78716C` |
| `border` | `#E7E5E4` |
| `success` | `#16A34A` |
| `warning` | `#D97706` |
| `destructive` | `#DC2626` |

Mantener y mapear correctamente los tokens estándar: `background`, `foreground`, `card`, `card-foreground`, `popover`, `popover-foreground`, `primary`, `primary-foreground`, `secondary`, `secondary-foreground`, `muted`, `muted-foreground`, `accent`, `accent-foreground`, `destructive`, `destructive-foreground`, `border`, `input`, `ring`, y los tokens sidebar si los componentes seleccionados los utilizan. Agregar `success`, `warning`, `info` y sus foregrounds solo cuando exista uso real y se verifique contraste. Evitar tokens acoplados al negocio como `pochi-blue`.

**Contraste:** revisar estados hover, focus, disabled, active y combinaciones foreground/background para accesibilidad. En especial, no asumir que texto blanco sobre naranja claro siempre alcanza contraste suficiente. Usar tokens de texto apropiados.

**Tipografía:** pila sans del sistema; escala consistente (título 24-30px, sección 18-20px, cuerpo 14-16px, metadatos 12-14px). Sin descarga externa obligatoria.

**Spacing:** escala Tailwind, padding de página 16px móvil y 24-32px desktop, separación habitual 16-24px.

**Radius:** respetar variables y lenguaje Nova; moderado en inputs, botones, cards y sheets; badges pueden ser pill.

**Sombras:** discretas; preferir superficies y bordes, reservar elevación para popovers, dropdowns, dialogs y drawers.

**Variantes:** reutilizar variantes shadcn para botones (`default`, `secondary`, `outline`, `ghost`, `destructive`, `link`) y semánticas para feedback/estados cuando se necesiten. No crear una librería nueva de componentes visuales por anticipado.

**Dark mode futuro:** organizar variables para poder agregar `.dark` sin cambiar componentes. No activar selector ni preferencias ahora. No fijar sidebar oscura como único diseño nocturno hasta evaluar contraste.

## 7. PWA y accesibilidad

Mantener navegación SPA, viewport mobile correcto, layout usable en modo instalado y safe areas. No introducir almacenamiento offline de datos privados ni nuevas políticas de cache para endpoints autenticados. No alterar configuración PWA existente sin necesidad comprobada.

Accesibilidad mínima: landmarks `nav`, `header`, `main`; labels accesibles de botones de icono; `aria-current="page"` para destino activo; teclado y Escape en menú/drawer; gestión de foco; foco visible; contraste adecuado; sin dependencia exclusiva del color para indicar selección.

## 8. Plan de implementación acotado

1. Inspeccionar router, guards, auth context/hooks, componentes shadcn y estilos actuales; documentar diferencias sin inventar contratos.
2. Configurar tokens semánticos light y preparar estructura futura dark sin selector.
3. Crear layout `AppShell`, `Sidebar`, `Header`, `UserMenu`, `MobileNavigation` con reutilización de componentes existentes.
4. Declarar navegación y filtrar por rol usando la representación real de roles del proyecto.
5. Integrar rutas y placeholders mínimos con `RequireAuth`/`RequireRole` existentes.
6. Crear `PageContainer`, `PageHeader`, `PageContent` solo si simplifican los futuros módulos.
7. Validar desktop/mobile, navegación activa, menús, logout, permisos y PWA instalada.

No modificar endpoints, backend, auth, persistencia de sesión ni contratos de dominio para acomodar el shell. No agregar librerías de estado global.

## 9. Quality gates / criterios de aceptación

- [ ] Build, TypeScript y ESLint pasan sin errores nuevos.
- [ ] La aplicación restaura sesión y protege `/app` como antes; retorno a ruta solicitada intacto.
- [ ] ADMIN ve sus grupos y destinos; OWNER no ve Usuarios ni Reglas y catálogos.
- [ ] Acceso directo por URL a ruta ADMIN-only como OWNER sigue bloqueado por `RequireRole`.
- [ ] La navegación activa se refleja correctamente y no produce rutas rotas.
- [ ] Drawer mobile abre/cierra, funciona con teclado y se cierra tras navegar.
- [ ] Logout funciona desde desktop y mobile usando el flujo existente.
- [ ] No hay scroll horizontal accidental a 320px, 375px, 768px y desktop común.
- [ ] Layout funciona con PWA instalada y no agrega cache de respuestas privadas.
- [ ] Colores de componentes se expresan con tokens semánticos; contraste y focus verificados.
- [ ] Home es placeholder honesto, sin datos simulados ni llamadas de negocio.
- [ ] No se introducen Redux, Zustand, storage de autenticación ni selector dark mode.

## 10. Fuera de alcance y decisiones futuras

- Dashboards ADMIN/OWNER con datos reales.
- CRUD y pantallas funcionales de recursos.
- Barra inferior híbrida: evaluar después con **Reportes** y **Cierres semanales** como accesos prioritarios, si las pruebas de uso lo justifican.
- Selector light/dark y sidebar oscura nocturna.
- Offline-first, sincronización, notificaciones y cache de información autenticada.
- Matriz de permisos por acción en cada pantalla; se resolverá al implementar módulos.

## 11. Instrucción para Copilot

> Implementa el Incremento 03 siguiendo `docs/03-app-shell-navigation.md`. Antes de editar, inspecciona el router, guards, contexto de autenticación, componentes shadcn y estilos actuales. Reutiliza las implementaciones del Incremento 02 sin alterar sus contratos. Trabaja por pasos pequeños, verifica TypeScript/ESLint/build y explica cualquier diferencia entre el documento y el código real antes de asumir propiedades, rutas o endpoints. No implementes dashboards reales, CRUD, navegación inferior híbrida, selector dark mode ni offline de datos privados. Al terminar, reporta archivos modificados, decisiones adoptadas y resultados de quality gates.
