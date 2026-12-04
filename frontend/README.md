# AdministraPochi frontend

## Desarrollo

Copia `.env.example` a `.env` y ajusta `VITE_API_BASE_URL` para el backend local. Las variables `VITE_*` se exponen al navegador y no deben contener secretos.

```bash
npm run dev
```

La ruta `/` redirige a `/app`, protegida por sesión. `/dashboard` redirige a `/app` para mantener compatibilidad. El shell filtra la navegación por rol y las rutas de configuración utilizan `RequireRole`; el backend sigue siendo la autoridad de permisos. Los destinos son placeholders sin datos ni llamadas de negocio.

El cliente HTTP envía credenciales y utiliza el flujo existente de sesión y CSRF. El shell reutiliza el logout existente. Los componentes shadcn/ui instalados para el shell usan Base UI y el preset Nova; `input`, `skeleton`, `tooltip` y `use-mobile` son dependencias del componente generado `sidebar`. La navegación fija utiliza sus piezas de composición sin activar el proveedor de colapso ni su cookie. No se añadieron variables de entorno ni dependencias de paquetes.

Los tokens light usan naranja oscuro para mantener contraste con texto blanco. Existe una estructura de tokens `.dark`, pero no hay selector de tema. Aunque `vite-plugin-pwa` figura en las dependencias, la configuración actual de Vite no registra un service worker ni genera un manifest: la instalación PWA requiere un incremento posterior. No se añadió caché de respuestas privadas.

## Validación

```bash
npm run build
npm run lint
npm test
```
