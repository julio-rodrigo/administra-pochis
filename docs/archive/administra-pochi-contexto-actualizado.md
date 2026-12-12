# AdministraPochi: contexto ligero de continuidad

**Actualizado:** 2026-12-11  
**Estado:** Incrementos 01 a 08 cerrados por Julio. El 08 (Settlement Rules Management) fue implementado y validado funcionalmente, incluida una prueba de aplicación de una regla nueva. No consta en este contexto un reporte técnico final con cifras de pruebas del 08.  
**Propósito:** Transferir principios, decisiones estables y metodología entre conversaciones, no copiar el código ni los contratos completos.

## 1. Proyecto y tecnología

AdministraPochi es una PWA responsive para gestionar Pochis y su operación. En el dominio, usar **Pochi/pochi**, nunca Vehicle/vehicle.

- Frontend: React 19, TypeScript, Vite, React Router, TanStack Query, Axios, React Hook Form, Zod, Tailwind CSS 4, shadcn/ui (Base UI, preset Nova), Lucide, Sonner, vite-plugin-pwa, ESLint y pruebas existentes (Vitest/Testing Library).
- Backend: Spring Boot y PostgreSQL.
- Seguridad: sesión HTTP, cookies/credenciales, CSRF, remember-me y roles ADMIN / OWNER. Reutilizar configuración de Axios, manejo de sesión y CSRF existentes. El backend determina permisos y alcance de datos; confirmar reglas específicas por módulo.
- Organización frontend por funcionalidades (features), con infraestructura compartida para rutas, autenticación, consultas y componentes.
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
| 07 | Settlements Management | Cerrado, validado funcionalmente por Julio |
| 08 | Settlement Rules Management | Cerrado, validado funcionalmente por Julio |

### Lecciones del 06

- La asignación representa **trabajo histórico por fecha y turno**, no una relación permanente.
- FULL_DAY es opción de creación que produce dos registros (MORNING y AFTERNOON), no un turno persistido ni opción de edición.
- Historial paginado y filtrado por servidor; registros independientes para consultar, editar y eliminar. Etiquetas visuales con badges para Mañana y Tarde, sin agrupar en Día completo.
- ADMIN puede consultar y mutar; OWNER solo consultar asignaciones dentro de su alcance.
- Creación devuelve lista de uno o dos registros; eliminación física y sujeta a restricciones de negocio.
- El módulo se implementó con API, tipos, esquemas, hooks, pantallas y pruebas. Copilot reportó lint/build correctos y 139 pruebas aprobadas; Julio confirmó pruebas funcionales y cierre, incluida mejora de badges. No sustituye una auditoría independiente.

### Lecciones y decisiones del 07

- Settlements Management fue implementado y Julio confirmó múltiples pruebas funcionales satisfactorias y el cierre del incremento. No se dispone aquí de un inventario final de pruebas frontend; no inferir cifras ni cobertura.
- Liquidaciones: listado, creación, detalle, edición y eliminación según contrato; diseño responsive y acciones por rol. **ADMIN** administra; **OWNER** consulta dentro de su alcance.
- Se reutilizan las consultas de **Pochi Assignments** y **Settlements** para identificar turnos disponibles, comparando IDs de asignaciones con los ya liquidados. Considerar todas las páginas relevantes; la validación definitiva de concurrencia y unicidad permanece en backend.
- Para mejorar la UX se añadió al backend `GET /api/settlement-rules/resolve`, exclusivo ADMIN, con `pochiId` opcional, `shiftCount` de 1 o 2 y `date` en `yyyy-MM-dd`. Reutiliza `SettlementRuleService.resolveApplicableRule()` y `SettlementRuleMapper`, sin duplicar cálculo financiero ni crear DTOs. Devuelve `SettlementRuleResponse` con `amount` y metadatos de regla.
- El backend recalcula el **importe esperado** al crear la liquidación: la previsualización no reserva ni garantiza el importe final. El frontend no envía `expectedAmount` como autoridad financiera.
- El **importe aceptado** se inicializa con el esperado; la modificación es explícita y opcional, y una diferencia exige motivo. La diferencia mostrada no genera deuda automáticamente.
- Cambiar criterios o turnos invalida previsualizaciones y ajustes obsoletos. Ante falta de asignaciones, ofrecer **Crear asignación** y **Cambiar/Limpiar filtros**; si todas están liquidadas, ofrecer cambiar filtros o ver liquidaciones. Distinguir error de consulta de estado vacío.
- Restricciones de edición/eliminación por cierres operativos y vínculos financieros se respetan desde backend; no inferir permisos o bloqueos que el DTO no exponga.
- La mejora del backend se documentó en `settlement_rules.md` y se referenció en `settlement.md`. Copilot reportó `mvn test`: 488 pruebas, 0 fallidas, 1 omitida, y `git diff --check` sin problemas. Estos resultados corresponden a esa mejora backend, no a la batería frontend del incremento completo.
- **Lección principal:** reutilizar primero, ampliar solo ante una necesidad verificada; mantener las reglas financieras en backend y minimizar captura manual.

**Fuente de verdad:** para contratos y comportamiento específicos, prevalece el código backend vigente y la documentación del módulo contrastada con ese código. Para integración frontend, prevalece el repositorio actual. Los reportes de inspección son evidencia de un momento, no especificaciones inmutables.

### Lecciones y decisiones del 08

- **Settlement Rules Management** se diseñó tras inspecciones independientes de backend y frontend, con aprobación agrupada de decisiones A–G, manifiesto `08-settlement-rules-management.md` e implementación posterior. Julio confirmó que los cambios y sus pruebas manuales estaban realizados y que la creación de una regla nueva afectó correctamente el cálculo de liquidaciones. **Cierre funcional aprobado por Julio**; no atribuir cifras de pruebas automatizadas que no se hayan compartido.
- Administración exclusiva de **ADMIN** en **Configuración → Reglas y catálogos**. Reutiliza infraestructura existente, interfaz responsive, tabla/tarjetas, filtros, paginación, formularios, badges y confirmaciones.
- Contrato backend confirmado durante inspección: `GET /api/settlement-rules` (paginado y filtrable), `GET /api/settlement-rules/{id}`, `POST /api/settlement-rules`, `PUT /api/settlement-rules/{id}`, `PATCH /api/settlement-rules/{id}` para `validTo`, y `GET /api/settlement-rules/resolve`. **No hay DELETE.** Verificar el código vigente ante cualquier discrepancia.
- Reglas generales (`pochiId` nulo) y específicas (por Pochi); las específicas tienen prioridad al resolver. `shiftCount` 1 o 2; importe positivo con precisión monetaria controlada por backend; `validFrom` obligatorio y `validTo` opcional, vigencias inclusivas. El backend rechaza solapamientos por ámbito y turnos. El frontend no calcula ni decide el importe autoritativo.
- Edición por PUT se usa para correcciones con advertencia financiera; para cambio de tarifa se favorece cerrar vigencia anterior y crear una regla nueva. Son **operaciones separadas, no atómicas**; no simular transacción conjunta. PATCH de cierre solo cambia `validTo` y no permite `null`.
- **Pendiente no bloqueante:** Julio observó que no pudo cerrar una regla con fecha final anterior a la actual. Decidió conservar por ahora ese comportamiento. Si se retoma, inspeccionar si la limitación es frontend o backend y evaluar impacto financiero antes de cambiarla. No afirmar que el contrato backend exige esa restricción.
- **Lección:** una regla nueva debe probarse de extremo a extremo, confirmando que Settlements resuelve el importe esperado aplicable; la vista previa no reemplaza la validación del backend al registrar.

### Mejora UX puntual del 07, posterior al 08

- Julio detectó que el selector de conductor en creación de liquidaciones mostraba el catálogo completo aunque fecha y Pochi ya estaban elegidos.
- Inspección de solo lectura confirmó que `GET /api/pochi-assignments` acepta `assignmentDate` y `pochiId` sin `driverId`, devuelve páginas y cada asignación contiene `driverId`/`driverName`. `GET /api/settlements` también admite fecha y Pochi sin conductor.
- **Diseño recomendado de la mejora:** derivar conductores únicos de asignaciones MORNING/AFTERNOON aún no liquidadas, recuperar todas las páginas relevantes, autoseleccionar si solo existe uno, distinguir sin asignaciones/todo liquidado/error, limpiar selecciones obsoletas al cambiar fecha o Pochi, y permitir conductores históricos sin filtrarlos por estado actual. Reutilizar hooks y componentes existentes; el backend valida definitivamente.
- Se entregaron instrucciones de implementación para Copilot, pero **no se ha recibido en esta conversación confirmación explícita de implementación ni reporte final de pruebas de esta mejora**. Verificar su estado en el nuevo hilo antes de declararla terminada. No reabrir el diseño completo del 07 ni bloquear por ello el cierre del 08.

## 3. Reglas de trabajo

- **No inventar** endpoints, DTOs, permisos, estados, validaciones, excepciones o reglas de negocio.
- Inspeccionar solo el módulo que se desea construir y las dependencias nuevas o que hayan cambiado; no volver a pedir todas las clases transversales.
- Reutilizar Axios/CSRF, TanStack Query, formularios, shadcn/ui, rutas y patrones visuales existentes. No rediseñar infraestructura sin evidencia de necesidad.
- Distinguir claramente: **confirmado por código**, **documentado**, **inferencia**, **recomendación** y **pendiente**.
- Presentar decisiones funcionales y técnicas **en paquetes**, con una recomendación clara. Julio aprueba antes de implementar.
- Mantener incrementos pequeños, acotados y verificables. No agregar extras por conveniencia.
- Proteger datos históricos y su semántica; no asumir que estados actuales deben filtrar registros históricos.
- Respetar roles en navegación y acciones; backend sigue siendo la autoridad.
- Ejecutar lint, build, pruebas existentes y escenarios manuales contra backend real; no declarar terminado hasta validación de Julio.
- Preservar cambios preexistentes del usuario y no refactorizar fuera de alcance.

## 4. Flujo recomendado para cada incremento

**A. Selección:** acordar módulo, valor funcional, dependencias y alcance preliminar.  
**B. Inspección backend:** usar `backend-inspection.md` sobre el repositorio y documentación del módulo; producir **un solo reporte conciso** con rutas y evidencia, sin editar código.  
**C. Inspección frontend:** usar `frontend-inspection.md` sobre el frontend actual; identificar reutilización, riesgos y archivos, sin editar código.  
**D. Diseño:** contrastar ambos reportes, resolver contradicciones, proponer paquete de decisiones y obtener aprobación. Si aparece una limitación real, investigar específicamente la reutilización antes de modificar backend.  
**E. Implementación:** crear documento `NN-nombre-del-modulo.md` con contrato, UX, alcance, pruebas y quality gates; dar instrucción a Copilot para implementar únicamente lo aprobado.  
**F. Cierre:** revisar resultados técnicos y probar funcionalmente; registrar decisiones y lecciones en este contexto **sin convertirlo en inventario exhaustivo**.

## 5. Documentación y organización

- Mantener las especificaciones de incrementos cerrados como historial; no copiarlas aquí.
- Mantener las reglas de negocio del backend junto al backend, contrastadas con código.
- Guardar los reportes de inspección **por incremento**, no en este contexto ligero.
- Las plantillas de inspección se guardan en `docs/ai/` (ruta sugerida, ajustable a la estructura real del repositorio).
- Conservar el contexto anterior como archivo histórico; no borrarlo antes de verificar que este resumen cubre los principios relevantes.
- Referencias del 07: `07-settlements-management.md`, `settlement.md`, `settlement_rules.md` y los informes de inspección/análisis de Settlements y Assignments.

## 6. Inicio de un nuevo hilo

Continuemos el frontend de AdministraPochi. Incrementos 01–08 cerrados y validados funcionalmente por Julio. Lee este contexto completo. Primero confirma el estado de la mejora UX puntual de Settlements (selector contextual de conductores por fecha/Pochi), sin darla por implementada sin evidencia. Mantén como pendiente no bloqueante la revisión futura de fechas pasadas al cerrar vigencias de Settlement Rules. Después, propón candidatos razonables para el Incremento 09 basándote en los módulos reales y el valor de negocio; no presupongas el siguiente módulo ni inventes contratos. Mantén el flujo: selección, inspección backend, inspección frontend, diseño, aprobación, manifiesto, implementación por fases y validación. No crear código ni especificación definitiva antes de aprobar el diseño.
