# Plantilla reutilizable: inspección de frontend

**Uso:** copiar este documento o referenciarlo ante Copilot con acceso al repositorio **frontend**. Reemplazar `[MÓDULO]`, `[INCREMENTO]` y `[REPORTE_BACKEND]`.

## Instrucción para Copilot

Realiza una **inspección de solo lectura** del frontend de AdministraPochi para preparar el **Incremento [INCREMENTO] - [MÓDULO]**. Consulta `administra-pochi-contexto.md` y el reporte del contrato backend `[REPORTE_BACKEND]` antes de recomendar integración. Si no está disponible, señala las decisiones que dependen de él; **no inventes contratos**.

### Límites obligatorios

- **No** crear, modificar, eliminar ni formatear archivos. **No** instalar paquetes o componentes, generar código ni implementar pantallas.
- **No** alterar rutas, estado, caché, configuración, dependencias o backend.
- No asumir que existe un hook, componente, API, permiso o patrón: comprobarlo con ruta de archivo.
- Evitar inventarios exhaustivos; inspeccionar primero los módulos más parecidos y la infraestructura compartida pertinente.

### Investigar y documentar

1. **Arquitectura:** organización por features, rutas reales de páginas, servicios, tipos, esquemas, hooks, componentes y pruebas que servirán de referencia.
2. **Routing y navegación:** router, guards, roles, App Shell, sidebar y puntos mínimos de integración.
3. **HTTP y seguridad:** instancia Axios, `withCredentials`, CSRF, interceptores, manejo de expiración de sesión, patrones de errores. No proponer duplicarlos.
4. **TanStack Query:** claves, queries, mutations, invalidación, paginación y filtros (servidor o cliente), sincronización de estados y caché.
5. **Formularios:** React Hook Form, Zod, selects, fechas, campos opcionales, estados de envío y Sonner.
6. **UI y responsive:** tabla escritorio, tarjetas móvil, estados vacíos/carga/error, diálogos, accesibilidad, convenciones visuales y badges.
7. **shadcn/ui:** qué componentes están realmente instalados y cuáles faltarían para el módulo; justificar cualquier instalación.
8. **Reutilización de entidades:** hooks y datos de módulos relacionados; IDs, nombres, estados, alcance por rol, limitaciones de listas y opciones de selectores.
9. **Compatibilidad con backend:** mapear endpoints y DTOs **exactos** del reporte backend, sin renombrarlos ni suponer respuestas. Detectar diferencias entre tipos locales y contrato.
10. **Impacto:** archivos a crear/modificar (rutas probables, sin crearlos), riesgos, dependencias y pruebas necesarias. Evitar refactors fuera de alcance.

### Formato de entrega

Entregar **un solo reporte Markdown breve**, en español:

1. Resumen ejecutivo (máximo 10 viñetas).
2. Tabla de patrones reutilizables con rutas reales.
3. Integración propuesta de rutas, permisos, API y consultas.
4. Componentes existentes y faltantes.
5. Riesgos: **Bloqueante / Recomendación / Opcional**.
6. Archivos probables a crear/modificar.
7. Preguntas abiertas solo si afectan el diseño o contrato.

Para cada hallazgo relevante, incluir ruta exacta del archivo inspeccionado y marcar **Confirmado / Recomendación / Pendiente**. No producir múltiples reportes, anexos redundantes ni una especificación de implementación. **Detenerse tras entregar el reporte.**
