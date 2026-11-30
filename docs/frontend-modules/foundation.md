# Incremento 01: Fundación del frontend de AdministraPochi

## 1. Objetivo

Construir únicamente la columna vertebral técnica inicial del frontend de AdministraPochi, dejando configurados:

1. `QueryClient` de TanStack Query.
2. `QueryProvider`.
3. Una instancia base de Axios con `withCredentials: true`.
4. La URL base del backend mediante una variable de entorno de Vite.
5. La estructura inicial de React Router.
6. La estructura mínima de carpetas dentro de `src`.

Este incremento no debe implementar autenticación, autorización, CSRF, rutas protegidas, layout, dashboard ni funcionalidades de negocio.

---

## 2. Contexto del proyecto

AdministraPochi tendrá un frontend PWA responsive para computadora y celular.

El stack ya instalado y acordado es:

- React 19 + TypeScript.
- Vite.
- React Router.
- TanStack Query.
- Axios.
- React Hook Form.
- Zod + `@hookform/resolvers`.
- Tailwind CSS 4.
- shadcn/ui con Base UI y preset Nova.
- Lucide.
- `vite-plugin-pwa`.
- ESLint.

El backend está construido con Spring Boot.

La autenticación existente utiliza:

- HTTP Session.
- Cookies.
- CSRF.

Por esta razón, Axios debe configurarse desde el inicio con `withCredentials: true`.

AdministraPochi no utilizará Redux ni Zustand mientras no exista una necesidad real de estado global. TanStack Query administrará el estado remoto proveniente del backend.

La PWA no será inicialmente offline-first. Los datos y operaciones de negocio continuarán requiriendo conexión al backend.

---

## 3. Principios de implementación

Aplicar las siguientes reglas durante este incremento:

1. Mantener la solución sencilla y proporcional al tamaño del proyecto.
2. No crear arquitectura anticipada.
3. No agregar dependencias nuevas sin una necesidad demostrable.
4. No crear Redux, Zustand ni otro almacén de estado global.
5. No crear `AuthContext`, `AuthProvider`, `useAuth` ni equivalentes.
6. No implementar lógica de autenticación todavía.
7. No implementar manejo de CSRF todavía.
8. No agregar interceptores de Axios todavía.
9. No implementar manejo global de `401` o `403` todavía.
10. No crear rutas protegidas ni validaciones por rol.
11. No inventar endpoints ni contratos del backend.
12. No modificar el backend para adaptar este incremento del frontend.
13. No crear features de negocio anticipadamente.
14. Respetar la configuración existente de Tailwind CSS 4 y shadcn/ui.
15. Usar el término `Pochi`/`pochi` en el dominio, entidades y documentación; no usar `Vehicle`/`vehicle`.
16. Si se detecta una decisión que dependa del contrato real del backend, detener esa parte y reportarla en lugar de asumirla.

---

## 4. Estructura esperada

La estructura debe quedar conceptualmente así:

```text
src/
├── app/
│   ├── providers/
│   │   └── QueryProvider.tsx
│   └── router/
│       └── router.tsx
├── components/
│   ├── layout/
│   └── ui/
├── features/
├── hooks/
├── lib/
│   └── utils.ts
├── services/
│   └── api.ts
├── types/
├── main.tsx
└── index.css
```

No es necesario incluir archivos `.gitkeep` únicamente para conservar carpetas vacías. Las carpetas pueden crearse cuando reciban su primer archivo.

Si `src/App.tsx` proviene del template de Vite y deja de cumplir una responsabilidad real, debe eliminarse junto con cualquier importación o recurso del template que ya no sea utilizado.

No eliminar ni reemplazar `src/lib/utils.ts` si ya fue generado o utilizado por shadcn/ui.

---

## 5. Responsabilidad de las carpetas

### `src/app`

Contiene configuración transversal de la aplicación.

#### `src/app/providers`

Contiene providers globales que realmente sean necesarios. En este incremento únicamente se agregará `QueryProvider`.

#### `src/app/router`

Contiene la configuración central de React Router. En este incremento solo debe existir una ruta mínima temporal.

### `src/components`

Contiene componentes reutilizables.

#### `src/components/ui`

Reservada principalmente para componentes de shadcn/ui y componentes visuales verdaderamente genéricos.

#### `src/components/layout`

Contendrá posteriormente elementos estructurales como `AppLayout`, `Sidebar`, `Header` o navegación móvil. No deben implementarse en este incremento.

### `src/features`

Contendrá funcionalidades organizadas por dominio, por ejemplo `auth`, `dashboard`, `pochis` o `weekly-closing`. No deben crearse features vacíos o anticipados en este incremento.

### `src/hooks`

Contendrá solamente hooks realmente compartidos por distintas funcionalidades. Los hooks específicos de una funcionalidad deberán permanecer dentro de su feature.

### `src/lib`

Contiene utilidades base compartidas y configuración asociada con librerías. Debe conservarse `utils.ts` cuando sea utilizado por shadcn/ui.

### `src/services`

Contiene infraestructura transversal para comunicación con el backend. En este incremento incluirá únicamente la instancia base de Axios.

### `src/types`

Se reserva para tipos TypeScript verdaderamente transversales. Los tipos específicos de un feature deberán vivir dentro de ese feature.

---

## 6. Implementación requerida

### 6.1. QueryClient y QueryProvider

Crear:

```text
src/app/providers/QueryProvider.tsx
```

Implementar un `QueryClient` compartido y exponer un componente `QueryProvider`.

Configuración inicial requerida:

```tsx
import type { PropsWithChildren } from "react";
import {
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

export function QueryProvider({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );
}
```

Decisiones iniciales:

- `staleTime: 30_000`: evita consultas repetitivas inmediatas.
- `refetchOnWindowFocus: false`: evita refrescos automáticos al regresar a la pestaña durante esta primera etapa.
- `retry: 1`: permite un único reintento inicial.

No agregar React Query Devtools en este incremento.

---

### 6.2. Cliente base de Axios

Crear:

```text
src/services/api.ts
```

Implementación requerida:

```ts
import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  withCredentials: true,
});
```

Esta instancia representa únicamente el cliente HTTP común.

No agregar en este incremento:

- interceptores de request;
- interceptores de response;
- lectura o envío manual de CSRF;
- redirecciones por `401`;
- redirecciones por `403`;
- endpoints concretos;
- funciones de login o logout.

Los endpoints específicos deberán vivir posteriormente dentro del feature correspondiente, por ejemplo:

```text
features/auth/api/
```

---

### 6.3. Variable de entorno de Vite

Crear o actualizar en la raíz del proyecto:

```text
.env.example
```

Contenido inicial:

```env
VITE_API_BASE_URL=http://localhost:8080
```

Crear o actualizar el `.env` local con el valor correspondiente al entorno de desarrollo. Si el backend local utiliza otro puerto o un prefijo como `/api`, conservar el valor real ya configurado en el proyecto y reportarlo.

Verificar que `.gitignore` excluya, como mínimo:

```gitignore
.env
.env.local
.env.*.local
```

No almacenar secretos en variables `VITE_*`, porque su contenido puede quedar expuesto en el navegador.

Si TypeScript no reconoce `import.meta.env`, revisar primero la configuración actual de Vite y `vite-env.d.ts`. No crear tipos adicionales innecesarios si Vite ya los proporciona.

---

### 6.4. React Router

Crear:

```text
src/app/router/router.tsx
```

Implementar únicamente una ruta raíz temporal:

```tsx
import { createBrowserRouter } from "react-router";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <div>AdministraPochi</div>,
  },
]);
```

Usar los imports compatibles con la versión de React Router actualmente instalada en el proyecto. No cambiar versiones ni paquetes únicamente para copiar literalmente el ejemplo.

No crear todavía:

- `/login`;
- `/dashboard`;
- página `404`;
- página `403`;
- `ProtectedRoute`;
- validaciones por rol;
- loaders de sesión;
- layouts de rutas.

---

### 6.5. Integración en `main.tsx`

Actualizar:

```text
src/main.tsx
```

La raíz debe conectar `QueryProvider` y `RouterProvider`:

```tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";

import { QueryProvider } from "./app/providers/QueryProvider";
import { router } from "./app/router/router";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryProvider>
      <RouterProvider router={router} />
    </QueryProvider>
  </StrictMode>,
);
```

Usar los imports compatibles con las versiones instaladas.

El árbol esperado es:

```text
StrictMode
└── QueryProvider
    └── RouterProvider
```

No agregar providers adicionales.

---

## 7. Fuera de alcance

No implementar ni adelantar en este incremento:

- Login.
- Logout.
- Recuperación del usuario autenticado.
- CSRF.
- Interceptores de Axios.
- Manejo global de `401` y `403`.
- Rutas protegidas.
- Autorización por `ADMIN` u `OWNER`.
- Layout responsive.
- Sidebar.
- Navegación móvil.
- Dashboard ADMIN.
- Configuración final de PWA.
- Service worker personalizado.
- Caché de datos de negocio.
- Soporte offline para operaciones del backend.
- Corrección de la deuda técnica `OWNER_CLOSE`.

La deuda técnica `OWNER_CLOSE`, donde actualmente la operación está restringida a `UserRole.OWNER` aunque un `ADMIN` asociado con un Owner también debería poder cerrar sus propios Weekly Closings, no bloquea este incremento y no debe modificarse aquí.

---

## 8. Limpieza del template

Eliminar únicamente archivos, estilos, imports o recursos de demostración que provengan del template de Vite y hayan quedado sin uso, por ejemplo:

- logos de demostración;
- contadores de ejemplo;
- estilos específicos del template;
- imports huérfanos;
- `App.tsx`, si ya no tiene responsabilidad.

No eliminar configuración existente de Tailwind CSS 4, shadcn/ui, ESLint o `vite-plugin-pwa` solo porque todavía no se utilice directamente en este incremento.

---

## 9. Criterios de aceptación

El incremento se considera terminado cuando:

1. Existe un `QueryClient` compartido.
2. `QueryProvider` envuelve correctamente al router.
3. Axios utiliza `VITE_API_BASE_URL`.
4. Axios tiene `withCredentials: true`.
5. React Router muestra una ruta raíz temporal con `AdministraPochi`.
6. No existe lógica de autenticación anticipada.
7. No existen interceptores anticipados.
8. No se agregó estado global con Redux, Zustand o equivalentes.
9. No se inventaron endpoints del backend.
10. No se alteró la configuración funcional de Tailwind CSS 4 ni shadcn/ui.
11. El proyecto compila sin errores.
12. ESLint termina sin errores.
13. No quedan imports o archivos de demostración sin uso.
14. Los cambios se limitan al alcance de este documento.

---

## 10. Validación obligatoria

Antes de finalizar, ejecutar:

```bash
npm run build
npm run lint
```

Si el proyecto define pruebas automatizadas aplicables, ejecutarlas también, pero no crear una infraestructura de pruebas nueva como parte de este incremento.

No corregir errores ajenos al alcance de forma silenciosa. Si aparece un error previo o una incompatibilidad del proyecto, reportar:

1. comando ejecutado;
2. error encontrado;
3. archivo afectado;
4. causa probable;
5. cambio mínimo recomendado.

---

## 11. Reporte final esperado

Al concluir, proporcionar un reporte breve con:

1. archivos creados;
2. archivos modificados;
3. archivos eliminados;
4. decisiones o ajustes realizados frente a este documento;
5. resultado de `npm run build`;
6. resultado de `npm run lint`;
7. cualquier bloqueo o supuesto detectado;
8. confirmación explícita de que no se implementó Auth, CSRF ni manejo de `401/403`.

No continuar con autenticación después de terminar este incremento. Esperar una instrucción posterior.
