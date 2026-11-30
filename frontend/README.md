# AdministraPochi frontend

## Desarrollo

Copia `.env.example` a `.env` y ajusta `VITE_API_BASE_URL` para el backend local. Las variables `VITE_*` se exponen al navegador y no deben contener secretos.

```bash
npm run dev
```

La ruta `/` muestra una página temporal. El cliente HTTP usa la URL configurada y envía credenciales; la autenticación y CSRF aún no están implementados.

## Validación

```bash
npm run build
npm run lint
```
