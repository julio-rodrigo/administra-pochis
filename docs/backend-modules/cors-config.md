# Tarea: configurar CORS para el frontend de AdministraPochi

Antes de realizar cambios, revisa cuidadosamente la configuración de seguridad existente del backend de AdministraPochi.

## Contexto

El backend utiliza:

- Spring Boot
- Spring Security
- HTTP Session
- cookie JSESSIONID
- cookie persistente remember-me
- CSRF mediante HttpSessionCsrfTokenRepository
- endpoint GET /api/auth/csrf
- header CSRF X-CSRF-TOKEN
- frontend React/Vite
- Axios con withCredentials: true

Durante desarrollo:

- frontend: http://localhost:5173
- backend: http://localhost:8080

Actualmente no existe configuración CORS explícita.

## Objetivo

Agregar una configuración CORS centralizada y compatible con Spring Security para permitir que el frontend Vite consuma el backend utilizando cookies y credenciales.

## Requisitos obligatorios

1. Configurar CORS dentro de Spring Security.

2. Definir un bean CorsConfigurationSource.

3. Permitir exclusivamente este origin durante desarrollo:

   http://localhost:5173

4. No utilizar "*" como allowed origin.

5. Habilitar credenciales:

   allowCredentials(true)

6. Permitir los métodos necesarios:

    - GET
    - POST
    - PUT
    - PATCH
    - DELETE
    - OPTIONS

7. Permitir como mínimo estos headers:

    - Content-Type
    - Accept
    - X-CSRF-TOKEN

8. No deshabilitar CSRF.

9. No cambiar HttpSessionCsrfTokenRepository.

10. No cambiar los endpoints existentes de Authentication.

11. No cambiar el comportamiento de login, logout, sesión o remember-me.

12. No agregar @CrossOrigin a los controllers.

13. No utilizar allowedOrigin("*") ni allowedOriginPatterns("*").

14. Mantener la configuración centralizada y preparada para que posteriormente el origen permitido pueda obtenerse desde configuración externa.

## Ajuste de cookie de sesión

Actualmente application.properties contiene:

server.servlet.session.cookie.http-only=false

La configuración Java establece HttpOnly=true programáticamente.

Cambiar la propiedad a:

server.servlet.session.cookie.http-only=true

No eliminar la protección HttpOnly de JSESSIONID.

Mantener para desarrollo:

server.servlet.session.cookie.secure=false

o conservar el comportamiento actual basado en la variable SECURITY_COOKIE_SECURE, siempre que el valor efectivo local sea false.

Mantener:

server.servlet.session.cookie.same-site=lax

No permitir que JavaScript lea JSESSIONID ni remember-me.

## Restricciones

- No implementar todavía Authentication en React.
- No modificar el frontend salvo que sea estrictamente necesario para una prueba manual.
- No crear componentes, hooks, providers ni rutas protegidas.
- No modificar DTOs.
- No modificar el formato de errores 401 o 403.
- No deshabilitar seguridad para hacer funcionar CORS.
- No reemplazar HTTP Session con JWT.
- No agregar Redux ni Zustand.
- No realizar refactorizaciones no relacionadas.

## Validación requerida

Después de implementar el cambio:

1. Confirmar que el backend compila.
2. Confirmar que las pruebas existentes continúan pasando.
3. Levantar backend y frontend.
4. Desde el navegador, ejecutar GET /api/auth/csrf.
5. Confirmar que la respuesta permite el origin http://localhost:5173.
6. Confirmar Access-Control-Allow-Credentials: true.
7. Confirmar que la respuesta entrega:
    - headerName: X-CSRF-TOKEN
    - parameterName: _csrf
    - token
8. Confirmar que la cookie JSESSIONID puede almacenarse y enviarse por el navegador.
9. Confirmar que POST /api/auth/login sin CSRF continúa devolviendo 403.
10. Confirmar que OPTIONS/preflight no devuelve 401 ni 403.
11. Confirmar que no aparece el error de navegador:
    blocked by CORS policy

## Entrega esperada

Al terminar:

1. Indica los archivos modificados.
2. Explica brevemente cada cambio.
3. Muestra la configuración CORS agregada.
4. Reporta el resultado de compilación y pruebas.
5. Reporta cualquier comportamiento inesperado.
6. No continúes con la implementación de Authentication en React.