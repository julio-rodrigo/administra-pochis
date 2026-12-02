# Incremento 02: Authentication

## 1. Objetivo

Implementar la autenticación del frontend de AdministraPochi alrededor del contrato real y validado del backend Spring Boot.

Este incremento debe permitir:

- iniciar sesión con usuario y contraseña;
- mantener autenticación mediante HTTP Session y cookies;
- aprovechar la cookie persistente `remember-me`;
- recuperar al usuario autenticado al iniciar o recargar la aplicación;
- cerrar sesión correctamente;
- administrar el token CSRF en memoria;
- distinguir estados de carga, sesión autenticada y sesión anónima;
- proteger rutas por autenticación y por rol;
- manejar respuestas `401`, `403` y errores de validación sin debilitar la seguridad.

Este incremento no debe implementar todavía módulos funcionales de negocio.

---

## 2. Decisiones ya tomadas

- React 19 + TypeScript.
- React Router.
- TanStack Query.
- Axios centralizado con `withCredentials: true`.
- React Hook Form.
- Zod + `@hookform/resolvers`.
- Tailwind CSS 4.
- shadcn/ui con Base UI y preset Nova.
- Lucide.
- Autenticación del servidor mediante HTTP Session y cookies.
- CSRF mediante `HttpSessionCsrfTokenRepository`.
- `rememberMe` se enviará siempre como `true`.
- El formulario no mostrará una casilla "Recordarme".
- No se usarán Redux ni Zustand mientras no exista una necesidad real.
- No se guardarán el usuario, `JSESSIONID`, `remember-me` ni el token CSRF en `localStorage` o `sessionStorage`.
- El backend es la fuente de verdad sobre la sesión y el usuario autenticado.

---

## 3. Contrato real del backend

### 3.1 Obtener token CSRF

```http
GET /api/auth/csrf
```

No requiere autenticación.

Respuesta `200 OK`:

```json
{
  "headerName": "X-CSRF-TOKEN",
  "parameterName": "_csrf",
  "token": "..."
}
```

El token pertenece a la sesión actual y debe conservarse solamente en memoria.

### 3.2 Login

```http
POST /api/auth/login
Content-Type: application/json
X-CSRF-TOKEN: <token vigente>
```

Request:

```json
{
  "username": "ADMIN-JULITO",
  "password": "contraseña",
  "rememberMe": true
}
```

Restricciones conocidas:

- `username` es obligatorio;
- `username` admite como máximo 50 caracteres;
- `password` es obligatorio;
- `rememberMe` será agregado por la capa API y no por el formulario.

Respuesta `200 OK`:

```json
{
  "id": 1,
  "name": "Julio López",
  "username": "ADMIN-JULITO",
  "role": "ADMIN"
}
```

Un login sin CSRF devuelve:

```http
403 Forbidden
```

```json
{
  "status": 403,
  "title": "Forbidden"
}
```

Credenciales incorrectas devuelven:

```http
401 Unauthorized
```

```json
{
  "status": 401,
  "title": "Unauthorized"
}
```

### 3.3 Rotación CSRF después del login

El token usado para login queda invalidado después de una autenticación exitosa.

Flujo obligatorio:

1. Obtener token CSRF A.
2. Enviar login con token A.
3. Recibir `200 OK`.
4. Descartar token A.
5. Solicitar nuevamente `/api/auth/csrf`.
6. Guardar token CSRF B en memoria.
7. Usar token B en operaciones mutativas posteriores.

Reutilizar token A después del login produce `403 Forbidden`.

### 3.4 Usuario autenticado

```http
GET /api/auth/me
```

Respuesta `200 OK`:

```json
{
  "id": 1,
  "name": "Julio López",
  "username": "ADMIN-JULITO",
  "role": "ADMIN"
}
```

Si no existe sesión ni `remember-me` válido:

```http
401 Unauthorized
```

La cookie `remember-me` puede reautenticar al usuario cuando la HTTP Session haya expirado. Por ello, `/me` debe ser siempre la fuente de verdad durante el arranque de la aplicación.

### 3.5 Logout

```http
POST /api/auth/logout
X-CSRF-TOKEN: <token vigente>
```

Respuesta exitosa:

```http
204 No Content
```

Logout sin CSRF o con un token anterior al login devuelve:

```http
403 Forbidden
```

Después de logout se deben limpiar inmediatamente del frontend:

- caché del usuario autenticado;
- token CSRF en memoria;
- cualquier caché de información privada asociada al usuario anterior.

Las cookies son administradas por el navegador y el backend. El frontend no debe intentar leerlas ni eliminarlas directamente.

### 3.6 Sesión y cookies

- Sesión: HTTP Session.
- Cookie de sesión: `JSESSIONID`.
- Duración de sesión: 30 minutos.
- Cookie persistente: `remember-me`.
- Vigencia de Remember Me: 7 días.
- `HttpOnly=true`.
- `SameSite=Lax`.
- `Secure=false` solamente durante desarrollo HTTP local.
- En producción con HTTPS, `Secure` deberá ser `true`.

### 3.7 CORS

Desarrollo:

- frontend: `http://localhost:5173`;
- backend: `http://localhost:8080`;
- credentials habilitadas;
- header permitido: `X-CSRF-TOKEN`;
- métodos permitidos: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `OPTIONS`.

La propiedad del backend es:

```properties
cors.allowed-origin=${CORS_ALLOWED_ORIGIN:http://localhost:5173}
```

### 3.8 Roles

Valores expuestos al frontend:

```ts
type UserRole = "ADMIN" | "OWNER";
```

Authorities internas del backend:

- `ADMIN` -> `ROLE_ADMIN`;
- `OWNER` -> `ROLE_OWNER`.

El frontend puede usar `role` para navegación y experiencia de usuario, pero la autorización real continúa siendo responsabilidad del backend.

---

## 4. Diseño propuesto

```text
src/
├── app/
│   └── router/
│       ├── router.tsx
│       ├── RequireAuth.tsx
│       └── RequireRole.tsx
├── features/
│   └── auth/
│       ├── api/
│       │   ├── auth.api.ts
│       │   └── csrf.ts
│       ├── components/
│       │   └── LoginForm.tsx
│       ├── hooks/
│       │   ├── useCurrentUser.ts
│       │   ├── useLogin.ts
│       │   └── useLogout.ts
│       ├── pages/
│       │   └── LoginPage.tsx
│       ├── schemas/
│       │   └── login.schema.ts
│       ├── types/
│       │   └── auth.types.ts
│       └── auth.constants.ts
└── services/
    └── api.ts
```

Adaptar rutas y nombres a la estructura existente. No duplicar archivos que ya cumplan estas responsabilidades.

---

## 5. Tipos

```ts
export type UserRole = "ADMIN" | "OWNER";

export interface AuthenticatedUser {
  id: number;
  name: string;
  username: string;
  role: UserRole;
}

export interface CsrfTokenResponse {
  headerName: "X-CSRF-TOKEN";
  parameterName: "_csrf";
  token: string;
}

export interface LoginFormValues {
  username: string;
  password: string;
}

export interface LoginRequest extends LoginFormValues {
  rememberMe: true;
}

export interface ApiProblem {
  status: number;
  title?: string;
  detail?: string;
  errors?: Record<string, string | string[]>;
}
```

No introducir un modelo de sesión separado si no aporta información real.

---

## 6. Estrategia CSRF

### 6.1 Almacenamiento

Crear un módulo pequeño con estado privado en memoria. Ejemplo conceptual:

```ts
let csrfToken: CsrfTokenResponse | null = null;
```

Debe ofrecer operaciones equivalentes a:

- `getCsrfToken()`;
- `fetchCsrfToken()`;
- `ensureCsrfToken()`;
- `clearCsrfToken()`;
- `refreshCsrfToken()`.

No usar React Context sólo para almacenar CSRF.

### 6.2 Envío

Para requests mutativos protegidos, enviar el nombre de header devuelto por el backend y su token vigente.

No escribir un nombre alternativo y no utilizar cookies CSRF, porque el backend usa `HttpSessionCsrfTokenRepository`.

### 6.3 Interceptor Axios

Se permite un interceptor de request que agregue el token vigente únicamente a métodos mutativos:

- `POST`;
- `PUT`;
- `PATCH`;
- `DELETE`.

El interceptor no debe provocar recursión al solicitar `/api/auth/csrf`.

No implementar una recarga automática indiscriminada ante cualquier `403`. Un `403` también puede significar falta de permisos. Reintentar silenciosamente todos los `403` podría ocultar errores reales o repetir operaciones mutativas.

### 6.4 Recuperación controlada

En este incremento:

- obtener CSRF antes del login;
- refrescar CSRF inmediatamente después del login;
- obtener o asegurar CSRF antes del logout;
- limpiar CSRF después del logout.

Si se agrega recuperación automática por CSRF expirado, debe ser acotada, con un solo reintento y sin confundir un conflicto CSRF con un `403` de autorización. No es obligatoria para la primera versión.

---

## 7. TanStack Query

### Query keys

```ts
export const authKeys = {
  all: ["auth"] as const,
  currentUser: () => [...authKeys.all, "current-user"] as const,
};
```

### Current user

`useCurrentUser` debe consultar:

```http
GET /api/auth/me
```

Comportamiento recomendado:

- `retry: false` para `401` y `403`;
- evitar múltiples reintentos que sólo retrasen la pantalla inicial;
- considerar `401` como usuario anónimo esperado, no como error fatal global;
- mantener el resultado como fuente de verdad del estado de autenticación.

No usar `initialData` con datos de `localStorage`.

### Login

Después de login exitoso:

1. descartar CSRF anterior;
2. solicitar un CSRF nuevo;
3. escribir el usuario retornado en `authKeys.currentUser()` mediante `queryClient.setQueryData`;
4. navegar al destino permitido;
5. limpiar la contraseña del formulario.

No es necesario hacer inmediatamente otro `/me` si el login ya devolvió el mismo DTO, salvo que una razón concreta lo justifique.

### Logout

Después de logout exitoso:

1. limpiar CSRF en memoria;
2. eliminar o restablecer la query del usuario actual;
3. limpiar queries privadas del usuario anterior;
4. navegar a `/login`.

No dejar datos privados visibles en caché después del logout.

---

## 8. Estado de autenticación

Derivar el estado desde la query de `/me`:

```ts
type AuthStatus = "loading" | "authenticated" | "anonymous";
```

- `loading`: `/me` todavía está pendiente;
- `authenticated`: existe `AuthenticatedUser`;
- `anonymous`: `/me` devolvió `401` o no existe usuario autenticado.

Durante `loading`, no renderizar brevemente rutas privadas ni redirigir prematuramente a login. Mostrar una pantalla o indicador neutral de carga.

No crear un `AuthProvider` que duplique el usuario de TanStack Query. Sólo agregar un provider si aparece una responsabilidad que TanStack Query no resuelva.

---

## 9. Formulario de login

Campos visibles:

- usuario;
- contraseña.

El formulario no incluye `rememberMe`.

La capa API agrega siempre:

```ts
rememberMe: true
```

Validación Zod mínima alineada con el backend:

- usuario requerido;
- máximo 50 caracteres;
- contraseña requerida.

No replicar innecesariamente reglas que el backend no expone para login.

UX requerida:

- labels accesibles;
- `autocomplete="username"`;
- `autocomplete="current-password"`;
- botón deshabilitado mientras se envía;
- indicador de carga;
- mensaje genérico para credenciales incorrectas;
- no revelar si el username existe;
- conservar username después de un error;
- no conservar password;
- evitar doble envío.

Texto recomendado para `401` durante login:

> Usuario o contraseña incorrectos.

Un `403` durante login no debe mostrarse como credenciales incorrectas. Debe tratarse como fallo de seguridad/CSRF y ofrecer un mensaje general con opción de reintentar.

---

## 10. Rutas

Implementar guardas declarativas.

### RequireAuth

- mientras `/me` carga, mostrar estado de carga;
- si existe usuario, renderizar `Outlet` o children;
- si no existe usuario, redirigir a `/login`;
- conservar la ruta solicitada en `location.state.from`.

### Login público

Si un usuario autenticado visita `/login`, redirigirlo a la ruta inicial correspondiente.

### RequireRole

Debe aceptar roles permitidos y controlar navegación visible. Si el usuario está autenticado pero no tiene el rol requerido, mostrar una página `403` o redirigir a una ruta segura acordada.

Las guardas del frontend no reemplazan la autorización del backend.

### Destino inicial

Si todavía no existe una decisión funcional diferente, usar una ruta autenticada neutral. No inventar dashboards completos. Puede utilizarse una página placeholder claramente marcada como temporal.

---

## 11. Manejo de errores

### 401

- En `/me`: significa sesión anónima; no mostrar notificación alarmista.
- En login: mostrar credenciales inválidas.
- En una operación privada posterior: limpiar estado autenticado, caché privada y redirigir a login.

### 403

- En login/logout sin CSRF: error de CSRF.
- En endpoints de negocio: puede significar falta de autorización.
- No asumir que todo `403` es token CSRF expirado.

### 400

Interpretar `ProblemDetail` y errores de campos cuando existan. Mantener Zod para respuesta inmediata del formulario y usar errores del servidor como autoridad final.

### Errores de red

Mostrar un mensaje distinto de credenciales inválidas, por ejemplo:

> No fue posible comunicarse con el servidor. Intenta nuevamente.

No cambiar el estado a anónimo sólo por una falla temporal de red durante `/me`; mostrar un estado de error recuperable.

---

## 12. Seguridad

- No leer cookies desde JavaScript.
- No almacenar cookies manualmente.
- No almacenar password.
- No registrar requests de login ni tokens CSRF en consola.
- No registrar headers sensibles.
- No guardar el usuario como autoridad persistente local.
- No deshabilitar CSRF.
- No usar JWT.
- No permitir `*` en CORS con credentials.
- No basar autorización real en esconder botones.
- Después de logout, limpiar cachés privadas.

---

## 13. Orden de implementación

### Paso 1: contrato y tipos

- crear tipos de Authentication;
- crear query keys;
- definir esquema Zod del formulario;
- no crear UI todavía.

### Paso 2: módulo CSRF

- implementar obtención, almacenamiento en memoria, renovación y limpieza;
- validar que obtiene `X-CSRF-TOKEN`;
- integrar envío en operaciones mutativas sin crear ciclos.

### Paso 3: API de Authentication

Implementar funciones equivalentes a:

- `getCsrf()`;
- `login(credentials)`;
- `getCurrentUser()`;
- `logout()`.

La función `login` debe agregar `rememberMe: true`.

### Paso 4: hooks

- `useCurrentUser`;
- `useLogin`;
- `useLogout`.

Aplicar correctamente la rotación CSRF después del login.

### Paso 5: formulario y página

- construir `LoginForm` con React Hook Form + Zod;
- usar componentes shadcn/ui existentes;
- implementar estados loading/error;
- mantener accesibilidad y responsive design.

### Paso 6: guardas y router

- `RequireAuth`;
- `RequireRole`;
- redirección desde login si ya existe sesión;
- retorno a la ruta originalmente solicitada.

### Paso 7: manejo global de sesión perdida

Integrar una estrategia controlada para `401` en requests privadas sin crear bucles ni duplicar notificaciones.

### Paso 8: pruebas y validación

Ejecutar todos los escenarios de aceptación.

---

## 14. Criterios de aceptación

### Arranque

- [ ] Con sesión válida, recargar la página conserva al usuario mediante `/me`.
- [ ] Sin sesión, la aplicación termina en estado anónimo y muestra login.
- [ ] Con `JSESSIONID` expirada pero `remember-me` válido, `/me` reautentica al usuario.
- [ ] Durante la consulta inicial no aparece brevemente contenido privado.

### Login

- [ ] El formulario sólo muestra username y password.
- [ ] El request envía `rememberMe: true`.
- [ ] Antes del login existe un token CSRF vigente.
- [ ] Login correcto devuelve y almacena en caché el usuario.
- [ ] Después del login se obtiene un token CSRF nuevo.
- [ ] El token usado para login no se reutiliza.
- [ ] Un `401` muestra mensaje de credenciales incorrectas.
- [ ] Un `403` no se presenta como credenciales incorrectas.
- [ ] No hay doble envío.

### Logout

- [ ] Envía el CSRF vigente.
- [ ] Recibe `204 No Content`.
- [ ] Limpia el usuario y CSRF del frontend.
- [ ] Limpia la caché privada.
- [ ] Redirige a login.
- [ ] `/me` posterior devuelve `401`.

### Roles

- [ ] ADMIN y OWNER se representan mediante unión literal.
- [ ] Las rutas protegidas requieren autenticación.
- [ ] Las rutas por rol controlan navegación sin sustituir el backend.

### Red y seguridad

- [ ] Los requests usan `withCredentials: true`.
- [ ] No hay errores CORS desde `http://localhost:5173`.
- [ ] `JSESSIONID` y `remember-me` no son leídas por JavaScript.
- [ ] No se almacena información de autenticación en storage.
- [ ] No se registran passwords o tokens.

### Calidad

- [ ] TypeScript compila sin errores.
- [ ] ESLint pasa.
- [ ] Build de Vite exitoso.
- [ ] Las pruebas existentes continúan pasando.
- [ ] Se agregan pruebas unitarias o de integración para las piezas críticas según la infraestructura disponible.

---

## 15. Escenarios mínimos de prueba

1. Abrir `/login` sin sesión.
2. Validar campos vacíos.
3. Login con credenciales incorrectas.
4. Login correcto como ADMIN.
5. Confirmar renovación CSRF posterior al login.
6. Recargar con sesión activa.
7. Acceder directamente a una ruta privada sin sesión.
8. Comprobar retorno a la ruta solicitada después del login.
9. Logout correcto.
10. Intentar logout con token anterior al login y confirmar `403` en una prueba controlada.
11. Simular backend no disponible.
12. Validar comportamiento de OWNER en una ruta restringida a ADMIN.
13. Verificar que no existe información de autenticación en Local Storage ni Session Storage.
14. Verificar en DevTools que las cookies son `HttpOnly` y que Axios envía credentials.

---

## 16. Fuera de alcance

- registro público;
- recuperación de contraseña;
- JWT;
- autenticación social;
- segundo factor;
- Redux o Zustand;
- persistencia manual del usuario;
- implementación completa de dashboards ADMIN/OWNER;
- rediseño del backend;
- cambios a los DTO existentes;
- cambios a roles y permisos del dominio.

---

## 17. Entrega esperada de Copilot

Al terminar, reportar:

1. archivos creados;
2. archivos modificados;
3. responsabilidades de cada pieza;
4. flujo exacto de CSRF antes y después del login;
5. manejo de `/me`, `401` y `403`;
6. estrategia de limpieza durante logout;
7. resultado de TypeScript, ESLint, pruebas y build;
8. cualquier desviación necesaria respecto de este documento;
9. pasos manuales para validar el flujo en navegador.

Copilot debe detenerse al completar este incremento. No debe continuar con módulos funcionales de AdministraPochi.
