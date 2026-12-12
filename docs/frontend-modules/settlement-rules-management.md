# Incremento 08 - Settlement Rules Management

**Proyecto:** AdministraPochi  
**Estado:** Diseño aprobado; pendiente de implementación y validación  
**Alcance:** Frontend administrativo, exclusivo de ADMIN  
**Fuentes:** `08-settlement-rules-backend-inspection.md`, `08-settlement-rules-frontend-inspection.md`, `administra-pochi-contexto-11-12.md` y decisiones aprobadas A–G.

## 1. Objetivo y límites

Administrar reglas de importes esperados para liquidaciones, generales y específicas por Pochi, con fechas de vigencia, sin alterar el cálculo autoritativo del backend ni el módulo Settlements ya cerrado.

**Incluido:** listado paginado y filtros, detalle, creación, edición controlada, actualización de fecha final, navegación y autorización ADMIN, validaciones y pruebas.  
**Excluido:** DELETE, soft-delete, nuevo motor de resolución, reportes, cambios al contrato backend, modificación de Settlements Management, previsualizador adicional de `/resolve`, nuevas dependencias.

## 2. Contrato backend confirmado

| Operación | Ruta | Entrada | Resultado |
|---|---|---|---|
| Listar | `GET /api/settlement-rules` | `pochiId`, `shiftCount`, `validOn`, `page`, `size`, `sort` opcionales | `Page<SettlementRuleResponse>` |
| Detalle | `GET /api/settlement-rules/{id}` | ID | `SettlementRuleResponse` |
| Crear | `POST /api/settlement-rules` | `SettlementRuleCreateRequest` | 201 + respuesta |
| Editar | `PUT /api/settlement-rules/{id}` | `SettlementRuleUpdateRequest` completo | 200 + respuesta |
| Fecha final | `PATCH /api/settlement-rules/{id}` | `{ "validTo": "yyyy-MM-dd" }` obligatorio | 200 + respuesta |
| Resolver (existente) | `GET /api/settlement-rules/resolve` | `pochiId` opcional, `shiftCount`, `date` | Regla aplicable o 404 |

Listado: por defecto tamaño 20, orden `validFrom` descendente. Respuesta de regla: `id`, `pochiId`, `pochiEconomicNumber`, `shiftCount`, `amount`, `validFrom`, `validTo`, `createdAt`, `updatedAt`. No hay DELETE. Todas las operaciones requieren ADMIN; OWNER no tiene acceso.

**POST/PUT:** `pochiId` nulo = regla general; `shiftCount` 1 o 2; `amount` positivo con hasta 8 dígitos enteros y **hasta** 2 decimales; `validFrom` obligatorio; `validTo` opcional y no anterior a `validFrom`. PUT envía todos los campos requeridos, no un parche parcial. PATCH solo acepta fecha final no nula.

**Negocio:** las reglas específicas tienen prioridad sobre las generales; el servidor resuelve. Las vigencias son inclusivas y un `validTo` nulo significa sin fecha final. El servidor rechaza solapamientos dentro del mismo ámbito (Pochi específico o general) y cantidad de turnos. Una regla general y una específica pueden coexistir.

**Errores:** 400 validación/rango, 404 entidad o regla aplicable inexistente, 409 solapamiento, 401 sesión, 403 permisos. Respuestas ProblemDetail. La validación local no reemplaza la del servidor.

## 3. Navegación y autorización (A)

Usar la entrada existente **Configuración → Reglas y catálogos** en `/app/rules` como acceso a **Reglas de liquidación**. Implementar rutas concretas bajo `/app/rules/...` para lista, creación, detalle y edición, respetando el router y wildcard existentes; los segmentos exactos se ajustan a las convenciones del repositorio. No crear nueva sección principal en sidebar. Proteger cada ruta con `RequireRole` para `adminRoles` y mantener la protección del backend. Comprobar acceso directo OWNER y usuario no autenticado.

## 4. Listado y detalle (B)

- Tabla en escritorio y tarjetas en móvil, siguiendo Settlements; paginación real de servidor con `content`, `number`, `totalPages`, `totalElements`.
- Mostrar tipo (General/Específica), Pochi (número económico o General), turnos, importe es-MX, inicio, fin (`Sin fecha final`), badge de vigencia **calculado para la fecha actual**, acciones Ver/Editar/Cerrar vigencia.
- Badge descriptivo basado en fechas (futura, vigente, finalizada), **no** campo persistido; evitar desfases por zona horaria usando fechas civiles `yyyy-MM-dd`.
- Filtros: Pochi concreto, turnos (todos/1/2), vigente en fecha; separar filtros editados y aplicados, reiniciar página al aplicar, ofrecer limpiar filtros.
- **No ofrecer “solo generales”**: omitir `pochiId` trae generales y específicas. No filtrar únicamente la página cargada en cliente porque rompería conteos/paginación.
- Estados accesibles: carga, vacío sin filtros, vacío filtrado, error con reintento, detalle 404, bloqueo de acciones pendientes.

## 5. Creación (C)

Formulario único con tipo **General** o **Específica**. Para General enviar `pochiId: null` y no exigir selector. Para Específica requerir Pochi y mostrar número económico; conservar activos e inactivos como opciones cuando estén disponibles, sin inventar una restricción backend. Campos: turnos (1/2), importe, inicio (inicialmente vacío), fin opcional (`Sin fecha final`). Usar React Hook Form + Zod, controles existentes y confirmación de salida con cambios no guardados.

Validar antes de enviar: importe > 0, máximo 8 enteros y 2 decimales, fecha inicial presente, fin >= inicio, tipo/pochi coherentes. Serializar importe sin redondeos silenciosos y fechas ISO sin conversión UTC. Mostrar errores por campo y del servidor.

## 6. Edición y cambios de tarifa (D)

- **Editar (PUT):** formulario precargado con todos los campos, con advertencia clara: modificar una regla puede alterar su interpretación histórica; el backend no impide por sí mismo editar una regla usada. Confirmar antes de guardar cambios sensibles. No afirmar que el PUT conserva un historial de versiones.
- **Cambio de tarifa:** favorecer dos acciones **separadas**: cerrar la regla anterior y crear una nueva con nueva fecha/importe. No simular atomicidad. Explicar que si el cierre funciona pero falla la creación puede quedar un intervalo sin regla; conservar el resultado exitoso, mostrar recuperación y permitir reintentar la creación sin repetir el cierre.
- No implementar un botón de “cambiar tarifa” que encadene silenciosamente PATCH y POST. No restringir artificialmente la edición de ámbito si el backend la permite; mostrar advertencia y validar el nuevo ámbito.

## 7. Vigencias (E)

Acción **Cerrar vigencia** mediante diálogo con resumen de regla, fecha inicial, fecha final propuesta y advertencia. PATCH envía exclusivamente `validTo` obligatorio, `yyyy-MM-dd`, >= `validFrom`; no exigir que sea hoy o futura. Si ya existe `validTo`, permitir ajustar la fecha final con etiqueta y explicación apropiadas, ya que PATCH puede sobrescribirla. No llamar a PATCH “desactivar” ni ofrecer reabrir con null. Mostrar 409 si la nueva fecha solapa otra regla. En cambio de tarifa, recordar que los extremos son inclusivos: la siguiente regla del mismo ámbito/turnos comienza **después** del último día de la anterior.

## 8. Pochis e integración (F, G)

Reutilizar `usePochis` y los tipos existentes; mostrar activos/inactivos en filtros, creación y edición, conservar Pochi histórico aunque no esté en opciones actuales y señalarlo sin perder el ID. No trasladar restricciones de Assignments sin soporte del backend.

No modificar Settlements Management. Reutilizar el tipo `SettlementRuleResponse` existente cuando sea apropiado y crear API/hooks administrativos separados. Tras mutaciones exitosas, invalidar listas y detalles de reglas y la clave de preview `settlementKeys.rules()` existente si corresponde, verificando el comportamiento real de TanStack Query. `/resolve` no reserva importes: al crear Settlement, el backend vuelve a resolver y decide el importe esperado.

## 9. Diseño técnico y reutilización

Estructura propuesta (ajustable a convenciones reales):

```text
frontend/src/features/settlement-rules/
  api/settlementRules.api.ts
  types/settlementRule.types.ts
  schemas/settlementRule.schema.ts
  hooks/
  components/
  pages/
  utils/queryKeys.ts
```

Reutilizar Axios/CSRF (`services/api.ts`, auth), TanStack Query, RHF/Zod, `apiError.ts`, Sonner, shadcn/ui (Table, Card, Badge, Dialog, Select, Input, Button, Skeleton), formatos monetarios de Settlements solo cuando correspondan y patrones de formularios/confirmación de Assignments/Settlements. No copiar el esquema de importe aceptado de Settlements porque permite cero.

## 10. Manejo de errores y seguridad

- 400: mensajes de validación y campos; preservar entrada.
- 409: “La regla entra en conflicto con otra vigencia para el mismo ámbito y número de turnos”; permitir corregir y reintentar.
- 404: diferenciar regla de detalle inexistente y Pochi no encontrado cuando el ProblemDetail lo permita; no asumir que todo 404 es “sin regla aplicable”.
- 401: seguir flujo global de sesión; 403: acceso denegado.
- Bloquear doble envío, mostrar estados pendientes, no anunciar éxito hasta respuesta exitosa; después actualizar caché y navegación según patrón existente.
- Seguridad frontend es UX, nunca sustituto de autorización backend.

## 11. Implementación por fases y puntos de control

1. **Base:** tipos, API, esquemas, query keys y pruebas unitarias del contrato. Revisar resultados antes de seguir.
2. **Consulta:** hooks, listado, filtros/paginación, detalle, rutas ADMIN y pruebas responsive/roles. Revisar resultados.
3. **Mutaciones:** creación, edición, diálogo PATCH, confirmaciones, errores, caché, pruebas. Revisar resultados.
4. **Regresión y cierre:** pruebas integrales, build, lint, pruebas con backend real, revisión móvil y documentación de resultados. No declarar incremento cerrado hasta aprobación de Julio.

No reescribir infraestructura ni modificar módulos cerrados salvo ajuste estrictamente necesario y previamente explicado.

## 12. Criterios de aceptación

- ADMIN puede listar, filtrar y paginar con datos reales, ver detalle y crear reglas generales/específicas.
- POST/PUT envían DTOs completos y correctos; PATCH solo `validTo`; no hay DELETE.
- Importes y fechas validan límites y preservan precisión; backend conserva autoridad sobre solapamientos.
- La UI muestra estados responsive y accesibles, incluidos Pochis inactivos/históricos.
- Los conflictos 409 y errores 400/404/401/403 se presentan correctamente; no hay doble envío.
- Cambios de tarifa no se presentan como operación atómica; existe guía de recuperación si la nueva creación falla.
- OWNER no ve la entrada ni puede acceder por URL; usuario no autenticado sigue flujo global.
- No hay regresión en Settlements ni en navegación; la caché se actualiza tras mutaciones.
- Ejecutar `test`, `lint`, `build` según scripts existentes; reportar comandos, resultados, fallos y validaciones manuales pendientes.

## 13. Instrucciones de disciplina

No inventar endpoints, permisos, estados persistidos ni reglas; no instalar dependencias sin justificar y pedir aprobación; mantener terminología Pochi/pochi; respetar convenciones visuales y arquitectura; detenerse ante discrepancias materiales del contrato. Implementar por fases, informar archivos cambiados y pruebas, y esperar revisión entre fases. **El diseño está aprobado, la implementación y cierre todavía no.**
