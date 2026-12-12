# Incremento 08: resultados de validación

Fecha: 2026-12-11.

## Pruebas automáticas

Ejecutadas en `frontend/`:

| Comando | Resultado |
| --- | --- |
| `npm test` | 25 archivos y 196 pruebas aprobadas en la ejecución final. |
| `npm run build` | Correcto, incluyendo TypeScript. |
| `npm run lint` | Correcto. |

Una primera ejecución de la suite completa, simultánea al build y al lint, produjo dos fallos de búsqueda de elementos en pruebas de Drivers y Settlements. Al repetir la suite sin esos comandos concurrentes se aprobaron las 196 pruebas; no se ha establecido la causa de los fallos iniciales.

Las pruebas automatizadas de Settlement Rules cubren, con respuestas simuladas, los contratos de las mutaciones, validaciones, conflictos, recuperación, invalidación de caché, cambio de sesión y acceso por roles. También se ejecutaron las pruebas existentes de Settlements.

## Backend real: lectura

Con sesión ADMIN y el frontend local en `http://localhost:5173`:

- Listado paginado: HTTP 200 y estructura de página válida.
- Consulta de detalle: HTTP 200.
- Consulta filtrada por turnos y fecha: HTTP 200; los elementos devueltos cumplían los filtros solicitados.
- El filtro de turnos se aplicó también desde la interfaz; el listado mostró solo reglas de un turno.
- Detalle de una regla inexistente: HTTP 404. La resolución para un caso con regla específica devolvió HTTP 200 y seleccionó esa regla.
- Se observaron reglas generales y específicas en el listado.
- La consulta sin sesión a `/api/auth/me` devolvió HTTP 401.

El usuario autorizó **solo lectura**. No se enviaron POST, PUT ni PATCH al backend real y no se modificaron datos financieros.

## Revisión visual

Con datos reales y sesión ADMIN se revisaron las siguientes vistas:

- Móvil, viewport de 390 × 844: listado en tarjetas, detalle, formulario de creación, formulario de edición precargado y diálogo de cierre de vigencia. Se comprobó que no hubiera desbordamiento horizontal de la página en las vistas medidas.
- Escritorio, viewport de 1440 × 900: listado en tabla, sin desbordamiento horizontal de la página.
- La creación presenta inicio e importe vacíos; la edición muestra advertencia histórica; el diálogo explica la inclusión del último día.

La revisión se realizó mediante viewports de navegador, no en dispositivos físicos. No se confirmaron operaciones de escritura.

## Limitaciones y observaciones

- Quedan pendientes las pruebas de POST, PUT y PATCH contra un backend de pruebas aislado si se autoriza expresamente crear o modificar datos persistentes. No existe DELETE para revertir una regla creada.
- Los permisos OWNER y los errores de mutaciones se verificaron mediante pruebas automatizadas simuladas, no con otra sesión real. La paginación con varias páginas también se cubre mediante pruebas simuladas.
- En este entorno, abrir el frontend con origen `127.0.0.1:5173` provocó un bloqueo CORS hacia el backend configurado como `localhost`; con `localhost:5173` la consulta autenticada funcionó.
- Vite advierte sobre el uso de `__dirname` en su configuración y sobre un chunk superior a 500 kB. No impidieron la compilación.

La validación no constituye aprobación final ni cierre del incremento.
