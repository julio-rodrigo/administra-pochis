# AdministraPochi: contexto ligero de continuidad

**Actualizado:** 2026-12-10  
**Estado:** Incrementos 01 a 06 terminados y validados por Julio. Incremento 07 pendiente de definición.  
**Propósito:** Transferir principios, decisiones estables y metodología entre conversaciones, no copiar el código ni los contratos completos.

## 1. Proyecto y tecnología

AdministraPochi es una PWA responsive para gestionar Pochis y su operación. En el dominio, usar **Pochi/pochi**, nunca `Vehicle/vehicle`.

- Frontend: React 19, TypeScript, Vite, React Router, TanStack Query, Axios, React Hook Form, Zod, Tailwind CSS 4, shadcn/ui (Base UI, preset Nova), Lucide, Sonner, vite-plugin-pwa, ESLint y pruebas existentes (Vitest/Testing Library).
- Backend: Spring Boot y PostgreSQL.
- Seguridad: sesión HTTP, cookies/credenciales, CSRF, remember-me y roles `ADMIN` / `OWNER`. Reutilizar configuración de Axios, manejo de sesión y CSRF existentes. El backend determina permisos y alcance de datos; confirmar reglas específicas por módulo.
- Organización frontend por funcionalidades (`features`), con infraestructura compartida para rutas, autenticación, consultas y componentes.
- Identidad visual naranja inspirada en los Pochis; responsive en escritorio y móvil; navegación agrupada, sidebar clara en tema diurno; patrones de tabla en escritorio y tarjetas en móvil, formularios y confirmaciones coherentes con módulos existentes.

## 2. Estado de incrementos

| Incremento | Módulo | Estado |
|---|---|---|
| 01 | Frontend Foundation | Cerrado |
| 02 | Authentication | Cerrado |
| 03 | App Shell & Navigation | Cerrado |
| 04 | Pochis Management | Cerrado |
| 05 | Drivers Management | Cerrado |
| 06 | Pochi Assignments Management | Cerrado, validado por Julio |
| 07 | Por definir | Pendiente |

### Lecciones del 06

- La asignación representa **trabajo histórico por fecha y turno**, no una relación permanente.
- `FULL_DAY` es opción de creación que produce dos registros (`MORNING` y `AFTERNOON`), no un turno persistido ni opción de edición.
- Historial paginado y filtrado por servidor; registros independientes para consultar, editar y eliminar. Etiquetas visuales con badges para Mañana y Tarde, sin agrupar en Día completo.
- `ADMIN` puede consultar y mutar; `OWNER` solo consultar asignaciones dentro de su alcance.
- Creación devuelve lista de uno o dos registros; eliminación física y sujeta a restricciones de negocio.
- El módulo se implementó con API, tipos, esquemas, hooks, pantallas y pruebas. Copilot reportó lint/build correctos y 139 pruebas aprobadas; Julio confirmó pruebas funcionales y cierre, incluida mejora de badges. No sustituye una auditoría independiente.

**Fuente de verdad:** para contratos y comportamiento específicos, prevalece el código backend vigente y la documentación del módulo contrastada con ese código. Para integración frontend, prevalece el repositorio actual. Los reportes de inspección son evidencia de un momento, no especificaciones inmutables.

## 3. Reglas de trabajo

1. **No inventar** endpoints, DTOs, permisos, estados, validaciones, excepciones o reglas de negocio.
2. Inspeccionar solo el módulo que se desea construir y las dependencias nuevas o que hayan cambiado; no volver a pedir todas las clases transversales.
3. Reutilizar Axios/CSRF, TanStack Query, formularios, shadcn/ui, rutas y patrones visuales existentes. No rediseñar infraestructura sin evidencia de necesidad.
4. Distinguir claramente: **confirmado por código**, **documentado**, **inferencia**, **recomendación** y **pendiente**.
5. Presentar decisiones funcionales y técnicas **en paquetes**, con una recomendación clara. Julio aprueba antes de implementar.
6. Mantener incrementos pequeños, acotados y verificables. No agregar extras por conveniencia.
7. Proteger datos históricos y su semántica; no asumir que estados actuales deben filtrar registros históricos.
8. Respetar roles en navegación y acciones; backend sigue siendo la autoridad.
9. Ejecutar lint, build, pruebas existentes y escenarios manuales contra backend real; no declarar terminado hasta validación de Julio.
10. Preservar cambios preexistentes del usuario y no refactorizar fuera de alcance.

## 4. Flujo recomendado para cada incremento

**A. Selección:** acordar módulo, valor funcional, dependencias y alcance preliminar.

**B. Inspección backend:** usar `backend-inspection.md` sobre el repositorio y documentación del módulo; producir **un solo reporte conciso** con rutas y evidencia, sin editar código.

**C. Inspección frontend:** usar `frontend-inspection.md` sobre el frontend actual; identificar reutilización, riesgos y archivos, sin editar código.

**D. Diseño:** contrastar ambos reportes, resolver contradicciones, proponer paquete de decisiones y obtener aprobación.

**E. Implementación:** crear documento `NN-nombre-del-modulo.md` con contrato, UX, alcance, pruebas y quality gates; dar instrucción a Copilot para implementar únicamente lo aprobado.

**F. Cierre:** revisar resultados técnicos y probar funcionalmente; registrar decisiones y lecciones en este contexto **sin convertirlo en inventario exhaustivo**.

## 5. Documentación y organización

- Mantener las especificaciones de incrementos cerrados como historial; no copiarlas aquí.
- Mantener las reglas de negocio del backend junto al backend, contrastadas con código.
- Guardar los reportes de inspección **por incremento**, no en este contexto ligero.
- Las plantillas de inspección se guardan en `docs/ai/` (ruta sugerida, ajustable a la estructura real del repositorio).
- Conservar el contexto anterior como archivo histórico; no borrarlo antes de verificar que este resumen cubre los principios relevantes.

## 6. Inicio de un nuevo hilo

> Continuemos AdministraPochi. Incrementos 01–06 cerrados. Lee `administra-pochi-contexto.md`. Quiero definir el Incremento 07 con nuestra metodología: primero selección del módulo e inspecciones específicas de backend/frontend, después decisiones agrupadas; no implementar ni generar la especificación final antes de mi aprobación. No inventes contratos ni repitas análisis transversal.
