# Inspección frontend — Incremento 08: Settlement Rules Management

**Alcance:** inspección estática y de solo lectura del frontend y de las piezas backend necesarias para contrastar el contrato. No se ejecutaron pruebas ni se instalaron dependencias. Este documento es el único archivo creado.

**Referencias:** [plantilla](frontend-inspection.md), [contexto de continuidad](../archive/administra-pochi-contexto-11-12.md) e [inspección backend previa](08-settlement-rules-backend-inspection.md). Las rutas de esta inspección son relativas a `docs/ai/`.

## 1. Resumen ejecutivo

- **Confirmado:** las features actuales separan API, tipos, hooks, esquemas, componentes y páginas; Settlements y Assignments son las referencias más cercanas.
- **Confirmado:** existe un cliente de `/resolve`, un hook de previsualización y el tipo de respuesta, todos dentro de Settlements; no existe una feature administrativa de Settlement Rules.
- **Confirmado:** `/app/rules/*` es actualmente un placeholder exclusivo de ADMIN; no hay una ruta ni entrada de navegación específica para Settlement Rules.
- **Confirmado:** el listado backend es paginado y filtra por Pochi concreto, turnos y fecha; omitir `pochiId` incluye tanto reglas generales como específicas, no solo generales.
- **Confirmado:** `PUT` permite modificar los datos de una regla existente; `PATCH` exige una fecha final y no permite enviar `null`. No existe DELETE.
- **Recomendación:** reutilizar los controles, el cliente HTTP, CSRF y los patrones de Query y formularios existentes; mantener el cálculo y la detección definitiva de conflictos en backend.
- **Pendiente:** acordar navegación, alcance de edición histórica, tratamiento de reglas generales en filtros y flujo de cambio de tarifas.

## 2. Arquitectura y patrones reutilizables

| Necesidad | Hallazgo |
|---|---|
| Organización | **Confirmado:** [`settlements/`](../../frontend/src/features/settlements/) y [`assignments/`](../../frontend/src/features/assignments/) agrupan `api`, `types`, `schemas`, `hooks`, `components`, `pages` y `utils`. |
| HTTP y sesión | **Confirmado:** [`api.ts`](../../frontend/src/services/api.ts) usa Axios con credenciales; [`csrf.ts`](../../frontend/src/features/auth/api/csrf.ts) aporta `ensureCsrfToken`, interceptor para mutaciones y evento de sesión 401. Las mutaciones de [`settlements.api.ts`](../../frontend/src/features/settlements/api/settlements.api.ts) obtienen CSRF antes de escribir. |
| Query | **Confirmado:** [`QueryProvider.tsx`](../../frontend/src/app/providers/QueryProvider.tsx) define `staleTime` de 30 s, un reintento y sin refetch al enfocar. [`useSettlements.ts`](../../frontend/src/features/settlements/hooks/useSettlements.ts) incorpora filtros a la clave; [`useSettlementMutations.ts`](../../frontend/src/features/settlements/hooks/useSettlementMutations.ts) actualiza/invalida caché y verifica que no haya cambiado la sesión. |
| Formularios | **Confirmado:** [`AssignmentForm.tsx`](../../frontend/src/features/assignments/components/AssignmentForm.tsx) combina React Hook Form, `zodResolver`, `Controller` para `Select`, errores de campo/raíz, Sonner y confirmación de salida con cambios. [`SettlementForm.tsx`](../../frontend/src/features/settlements/components/SettlementForm.tsx) añade confirmación antes de guardar. |
| Errores | **Confirmado:** [`apiError.ts`](../../frontend/src/services/apiError.ts) utiliza `detail` en 400/404/409 cuando procede, distingue 403 y deja el 401 al flujo de sesión. Assignment además mapea errores de campos del backend en su formulario. |
| Filtros y páginas | **Confirmado:** [`SettlementsPage.tsx`](../../frontend/src/features/settlements/pages/SettlementsPage.tsx) separa filtros editados/aplicados, reinicia la página al aplicar, consulta al servidor y usa `content`, `number`, `totalPages` y `totalElements`. [`assignment.types.ts`](../../frontend/src/features/assignments/types/assignment.types.ts) define `SpringPage<T>`. |

## 3. Componentes existentes

| Necesidad | Evidencia y alcance |
|---|---|
| Tabla y móvil | **Confirmado:** [`SettlementsPage.tsx`](../../frontend/src/features/settlements/pages/SettlementsPage.tsx) compone `Table` en escritorio y `Card` en móvil; no son un componente genérico de listado extraído. |
| Pochis | **Confirmado:** [`usePochis.ts`](../../frontend/src/features/pochis/hooks/usePochis.ts) y [`pochis.api.ts`](../../frontend/src/features/pochis/api/pochis.api.ts) obtienen `PochiResponse[]` sin filtros ni paginación en el cliente; el tipo incluye `id`, `economicNumber` y `active` en [`pochi.types.ts`](../../frontend/src/features/pochis/types/pochi.types.ts). Settlements usa todas las opciones recibidas; Assignments filtra activos y conserva la opción histórica no disponible como deshabilitada. **Recomendación:** no trasladar automáticamente esta restricción a reglas históricas. |
| Fecha e importe | **Confirmado:** los formularios usan [`Input`](../../frontend/src/components/ui/input.tsx) con `type="date"` y, para dinero, `inputMode="decimal"`; [`settlementMoney.ts`](../../frontend/src/features/settlements/utils/settlementMoney.ts) proporciona presentación `es-MX` y conversión a centavos. No se identificó un componente monetario ni un date-picker dedicado en [`components/ui/`](../../frontend/src/components/ui/). |
| Etiquetas y diálogos | **Confirmado:** [`badge.tsx`](../../frontend/src/components/ui/badge.tsx), [`dialog.tsx`](../../frontend/src/components/ui/dialog.tsx) y [`dropdown-menu.tsx`](../../frontend/src/components/ui/dropdown-menu.tsx) existen; [`SettlementActions.tsx`](../../frontend/src/features/settlements/components/SettlementActions.tsx) ejemplifica confirmación y pendiente, pero su acción de eliminación no aplica a reglas. |
| Estados | **Confirmado:** las páginas de Settlements distinguen carga con [`Skeleton`](../../frontend/src/components/ui/skeleton.tsx), error con reintento, vacío y 404; usan `role="status"` y `role="alert"`. Ver [`SettlementsPage.tsx`](../../frontend/src/features/settlements/pages/SettlementsPage.tsx) y [`SettlementDetailPage.tsx`](../../frontend/src/features/settlements/pages/SettlementDetailPage.tsx). |

**Recomendación:** `Select`, `Input`, `Table`, `Card`, `Badge`, `Dialog`, `Button` y `Skeleton` ya instalados bastan como base preliminar; no se justifica instalar componentes para esta inspección.

## 4. Integración actual con Settlement Rules

**Confirmado:** [`getSettlementRule`](../../frontend/src/features/settlements/api/settlements.api.ts) consulta `GET /api/settlement-rules/resolve` tras validar [`settlementRuleResolveSchema`](../../frontend/src/features/settlements/schemas/settlement.schema.ts). [`useSettlementRulePreview`](../../frontend/src/features/settlements/hooks/useSettlementRulePreview.ts) solo consulta con parámetros no nulos, usa `staleTime: 0` y refetch al montar; su clave está bajo `settlementKeys.rules()` en [`queryKeys.ts`](../../frontend/src/features/settlements/utils/queryKeys.ts). [`SettlementForm.tsx`](../../frontend/src/features/settlements/components/SettlementForm.tsx) consulta al seleccionar criterios válidos y uno o dos turnos, muestra el importe y notifica si el backend lo recalculó distinto al guardar.

**Confirmado:** [`SettlementRuleResponse`](../../frontend/src/features/settlements/types/settlement.types.ts) ya contiene `id`, `pochiId`, `pochiEconomicNumber`, `shiftCount`, `amount`, `validFrom`, `validTo`, `createdAt` y `updatedAt`. Sin embargo, `SettlementRuleResolveParams` y su esquema local **requieren `pochiId`**, aunque el endpoint backend lo admite omitido para resolver solo la general ([`SettlementRuleController.java`](../../backend/src/main/java/com/administrapochi/controllers/SettlementRuleController.java)).

**Recomendación:** reutilizar el tipo de respuesta existente o tomarlo como referencia sin alterar Settlements; el hook actual sirve para preview con Pochi, no para listado, administración ni resolución general sin adaptar su contrato. El nuevo módulo necesitaría su propia API y tipos de entrada para las operaciones administrativas. No duplicar la decisión específica → general en el cliente.

### Contrato backend relevante

**Confirmado en** [`SettlementRuleController.java`](../../backend/src/main/java/com/administrapochi/controllers/SettlementRuleController.java), [`SettlementRuleServiceImpl.java`](../../backend/src/main/java/com/administrapochi/services/SettlementRuleServiceImpl.java) **y los DTO**:

| Operación | Parámetros / cuerpo | Respuesta |
|---|---|---|
| `GET /api/settlement-rules` | `pochiId`, `shiftCount`, `validOn`, `page`, `size`, `sort` opcionales; por defecto tamaño 20 y `validFrom` descendente | `Page<SettlementRuleResponse>` |
| `GET /api/settlement-rules/{id}` | ID | `SettlementRuleResponse` |
| `POST /api/settlement-rules` | `SettlementRuleCreateRequest`: `pochiId` opcional/nulo, `shiftCount`, `amount`, `validFrom`, `validTo` opcional/nulo | `SettlementRuleResponse`, 201 |
| `PUT /api/settlement-rules/{id}` | `SettlementRuleUpdateRequest`: mismos campos y obligatoriedad que creación | `SettlementRuleResponse`, 200 |
| `PATCH /api/settlement-rules/{id}` | `SettlementRuleValidToUpdateRequest`: `{ "validTo": "AAAA-MM-DD" }`, fecha obligatoria | `SettlementRuleResponse`, 200 |
| `GET /api/settlement-rules/resolve` | `pochiId` opcional, `shiftCount` 1 o 2 y `date` ISO obligatorios | `SettlementRuleResponse`, 200 |

**Confirmado:** no existe operación DELETE. Sin coincidencia en resolve o Pochi inexistente se responde 404; solapamiento, 409; validación de entrada, 400 ([`ApiExceptionHandler.java`](../../backend/src/main/java/com/administrapochi/exceptions/ApiExceptionHandler.java)).

## 5. Navegación y permisos

- **Confirmado:** [`navigation.ts`](../../frontend/src/app/router/navigation.ts) incluye **Configuración → Reglas y catálogos**, `/app/rules`, para `adminRoles`. [`router.tsx`](../../frontend/src/app/router/router.tsx) genera ahí un `ShellPlaceholder` para `/app/rules/*`. [`AppShell.tsx`](../../frontend/src/layouts/AppShell.tsx) filtra la navegación por rol tanto en escritorio como en móvil.
- **Confirmado:** [`RequireAuth.tsx`](../../frontend/src/app/router/RequireAuth.tsx) protege el shell y [`RequireRole.tsx`](../../frontend/src/app/router/RequireRole.tsx) muestra acceso denegado cuando el rol no coincide. [`SecurityConfiguration.java`](../../backend/src/main/java/com/administrapochi/configurations/SecurityConfiguration.java) reserva `/api/settlement-rules` y sus subrutas a ADMIN.
- **Recomendación:** ubicar la entrada dentro de Configuración o como acceso desde Reglas y catálogos, pendiente de decisión; proteger **todas** las rutas de lista, detalle y mutación mediante `RequireRole roles={adminRoles}`, no solo ocultar la navegación. Si se usa `/app/rules/...`, contemplar el wildcard existente. El backend sigue siendo la autoridad.

## 6. Formularios y validaciones

- **Confirmado:** [`SettlementRuleCreateRequest.java`](../../backend/src/main/java/com/administrapochi/models/dtos/settlementrules/SettlementRuleCreateRequest.java) y [`SettlementRuleUpdateRequest.java`](../../backend/src/main/java/com/administrapochi/models/dtos/settlementrules/SettlementRuleUpdateRequest.java) exigen `shiftCount` 1–2, `amount` positivo con hasta 8 dígitos enteros y 2 decimales, y `validFrom`; `validTo` es opcional y no puede preceder a `validFrom`. Un `pochiId` omitido o nulo representa regla general.
- **Confirmado:** los límites de vigencia son inclusivos y se valida el solapamiento para el mismo Pochi o ámbito general y número de turnos; una general y una específica pueden coexistir. El backend excluye la propia regla al editar ([`SettlementRuleRepository.java`](../../backend/src/main/java/com/administrapochi/repositories/SettlementRuleRepository.java), [`SettlementRuleServiceImpl.java`](../../backend/src/main/java/com/administrapochi/services/SettlementRuleServiceImpl.java)).
- **Confirmado:** el esquema [`acceptedAmountSchema`](../../frontend/src/features/settlements/schemas/settlement.schema.ts) permite cero, apropiado para su caso actual pero insuficiente para una regla que requiere importe positivo. La utilidad monetaria existente no sustituye validación de entrada.
- **Recomendación:** usar cadenas ISO de fecha, controles nativos, Zod con entrada monetaria decimal acotada y comprobación positiva antes de convertir; conservar `null` como ausencia de fecha final. Ofrecer errores accesibles por campo y mostrar el 409 como conflicto de vigencias, sin prometer que una comprobación local sustituya al servidor.
- **Confirmado:** `PUT` requiere de nuevo los campos obligatorios y puede cambiar ámbito, importe y fechas; `PATCH` solo cambia `validTo`, incluso si ya tenía una fecha, y no acepta `null` ([`SettlementRuleValidToUpdateRequest.java`](../../backend/src/main/java/com/administrapochi/models/dtos/settlementrules/SettlementRuleValidToUpdateRequest.java)). **Recomendación:** no presentar PATCH como desactivación ni como única forma de abrir o cerrar una vigencia.

## 7. Riesgos técnicos y pruebas propuestas

| Prioridad | Hallazgo / recomendación |
|---|---|
| **Pendiente de diseño** | **Confirmado:** el backend no ofrece filtro «solo generales»: sin `pochiId` devuelve ambos ámbitos; con ID devuelve solo ese Pochi. Filtrar solo `content` en el cliente afectaría conteos y páginas y no representa el conjunto completo. Decidir si se prescinde del filtro o se gestiona explícitamente esa limitación ([`SettlementRuleServiceImpl.findAll`](../../backend/src/main/java/com/administrapochi/services/SettlementRuleServiceImpl.java)). |
| **Recomendación** | **Confirmado:** `PUT` permite sobrescribir una regla histórica; no se observó en este servicio una prohibición por liquidaciones existentes. Cerrar una regla y crear otra son peticiones separadas, no una operación atómica: si falla la segunda puede quedar un intervalo sin regla. Definir advertencias y recuperación; no afirmar preservación automática de la historia. |
| **Recomendación** | **Confirmado:** la previsualización de Settlements tiene su propia clave y `staleTime: 0`; esto no fuerza por sí mismo un refetch instantáneo de una consulta ya montada. Tras mutaciones de reglas, considerar invalidar `settlementKeys.rules()` desde la nueva feature sin modificar Settlements, además de listas y detalles propios; probar el comportamiento, teniendo en cuenta que el backend vuelve a resolver al crear. |
| **Recomendación** | El reporte backend previo indica «exactamente 2 decimales»; el DTO inspeccionado usa `@Digits(integer=8, fraction=2)`, es decir, **hasta** 2. Evitar copiar esa afirmación y no asumir que la validación del importe aceptado en Settlements es idéntica a la de reglas. |
| **Opcional** | El volumen de Pochis puede afectar un selector que carga una lista completa; no se verificó un límite ni se justifica introducir búsqueda o paginación sin evidencia adicional. |

**Infraestructura de pruebas confirmada:** `test`, `lint` y `build` en [`package.json`](../../frontend/package.json); Vitest, Testing Library y jsdom. [`settlements.api.test.ts`](../../frontend/src/features/settlements/api/settlements.api.test.ts) usa adaptador Axios simulado y verifica CSRF; [`settlements-ui.spec.tsx`](../../frontend/tests/settlements-ui.spec.tsx) usa router en memoria y QueryClient; [`app-shell.spec.tsx`](../../frontend/tests/app-shell.spec.tsx) cubre roles y navegación.

**Recomendación — escenarios para implementación futura:**

1. API: parámetros exactos de lista/paginación y cuerpos POST/PUT/PATCH, `null` frente a fecha, CSRF y tratamiento 400/404/409.
2. Esquemas: importes positivos, cero/negativo, límites y más de dos decimales; fechas iguales, invertidas y fin abierto; uno/dos turnos y regla general.
3. UI: tabla/tarjetas, carga, error y reintento, vacío, filtros, orden, cambio de página y Pochi histórico no disponible; no simular que existe filtro general del servidor.
4. Permisos: ADMIN autorizado; OWNER sin entrada ni acceso directo; sesión anónima redirigida.
5. Mutaciones: conflicto 409 visible, confirmación y doble envío, errores parciales al cerrar/crear, invalidación de listas/detalle y preview; preservar las pruebas existentes de Settlements.

**Pendiente:** la validación posterior debe incluir pruebas contra backend real y revisión responsive; aquí no se ejecutó ninguna.

## 8. Propuesta preliminar de estructura del módulo

**Recomendación, no creada:** una feature `frontend/src/features/settlement-rules/` con `api/settlementRules.api.ts`, `types/settlementRule.types.ts`, `schemas/settlementRule.schema.ts`, `hooks/`, `components/`, `pages/` y `utils/queryKeys.ts`, siguiendo las features existentes. Ubicar pruebas junto a API/hooks y/o en `frontend/tests/`, según el patrón cubierto.

**Cambios probables posteriores:** [`router.tsx`](../../frontend/src/app/router/router.tsx) para rutas explícitas bajo guard ADMIN; [`navigation.ts`](../../frontend/src/app/router/navigation.ts) si se acuerda una entrada nueva; nuevas pruebas de rutas y feature. Reutilizar servicios y tipos existentes mediante importaciones cuando el contrato lo permita, **sin modificar Settlements Management**. Los nombres y rutas nuevos son únicamente propuestas, no archivos existentes.

## 9. Decisiones pendientes

1. **Navegación:** ¿entrada directa en Configuración o acceso desde `/app/rules`? ¿Se requiere detalle independiente?
2. **Historia y vigencias:** ¿permitir edición completa de reglas históricas, o priorizar cierre y nueva regla con advertencias? ¿Cómo guiar la recuperación si cerrar tiene éxito pero crear falla?
3. **Filtros:** ¿se necesita «solo generales» a nivel de todos los resultados? El contrato actual no lo ofrece; decidir alcance antes de comprometer esa UX.
4. **Pochis:** ¿mostrar también inactivos para selección y filtros históricos? El patrón de Assignments no demuestra una restricción equivalente para Settlement Rules.
5. **Preview y caché:** ¿el módulo administrativo necesita resolución general además de la previsualización existente de Settlements? Acordar invalidación y comportamiento cuando cambian reglas.

## 10. Archivos inspeccionados

**Documentación:** [frontend-inspection.md](frontend-inspection.md), [administra-pochi-contexto-11-12.md](../archive/administra-pochi-contexto-11-12.md), [08-settlement-rules-backend-inspection.md](08-settlement-rules-backend-inspection.md).

**Frontend — infraestructura:** [package.json](../../frontend/package.json), [vite.config.ts](../../frontend/vite.config.ts), [api.ts](../../frontend/src/services/api.ts), [apiError.ts](../../frontend/src/services/apiError.ts), [csrf.ts](../../frontend/src/features/auth/api/csrf.ts), [QueryProvider.tsx](../../frontend/src/app/providers/QueryProvider.tsx), [navigation.ts](../../frontend/src/app/router/navigation.ts), [router.tsx](../../frontend/src/app/router/router.tsx), [RequireRole.tsx](../../frontend/src/app/router/RequireRole.tsx), [AppShell.tsx](../../frontend/src/layouts/AppShell.tsx), [ShellPlaceholder.tsx](../../frontend/src/pages/ShellPlaceholder.tsx); inventarios de [features](../../frontend/src/features/) y [componentes UI](../../frontend/src/components/ui/).

**Frontend — módulos:** [SettlementForm.tsx](../../frontend/src/features/settlements/components/SettlementForm.tsx), [SettlementActions.tsx](../../frontend/src/features/settlements/components/SettlementActions.tsx), [SettlementsPage.tsx](../../frontend/src/features/settlements/pages/SettlementsPage.tsx), [SettlementDetailPage.tsx](../../frontend/src/features/settlements/pages/SettlementDetailPage.tsx), [SettlementFormPage.tsx](../../frontend/src/features/settlements/pages/SettlementFormPage.tsx), [settlements.api.ts](../../frontend/src/features/settlements/api/settlements.api.ts), [settlement.types.ts](../../frontend/src/features/settlements/types/settlement.types.ts), [settlement.schema.ts](../../frontend/src/features/settlements/schemas/settlement.schema.ts), [settlementMoney.ts](../../frontend/src/features/settlements/utils/settlementMoney.ts), [queryKeys.ts de Settlements](../../frontend/src/features/settlements/utils/queryKeys.ts), [useSettlementRulePreview.ts](../../frontend/src/features/settlements/hooks/useSettlementRulePreview.ts), [useSettlements.ts](../../frontend/src/features/settlements/hooks/useSettlements.ts), [useSettlementMutations.ts](../../frontend/src/features/settlements/hooks/useSettlementMutations.ts), [AssignmentForm.tsx](../../frontend/src/features/assignments/components/AssignmentForm.tsx), [assignment.types.ts](../../frontend/src/features/assignments/types/assignment.types.ts), [assignments.api.ts](../../frontend/src/features/assignments/api/assignments.api.ts), [pochis.api.ts](../../frontend/src/features/pochis/api/pochis.api.ts), [pochi.types.ts](../../frontend/src/features/pochis/types/pochi.types.ts), [usePochis.ts](../../frontend/src/features/pochis/hooks/usePochis.ts), [PochiStatusActions.tsx](../../frontend/src/features/pochis/components/PochiStatusActions.tsx), [driver.schema.ts](../../frontend/src/features/drivers/schemas/driver.schema.ts).

**Pruebas consultadas:** [settlements.api.test.ts](../../frontend/src/features/settlements/api/settlements.api.test.ts), [settlements-ui.spec.tsx](../../frontend/tests/settlements-ui.spec.tsx), [app-shell.spec.tsx](../../frontend/tests/app-shell.spec.tsx).

**Backend — contraste acotado:** [SettlementRuleController.java](../../backend/src/main/java/com/administrapochi/controllers/SettlementRuleController.java), [SettlementRuleServiceImpl.java](../../backend/src/main/java/com/administrapochi/services/SettlementRuleServiceImpl.java), [SettlementRuleRepository.java](../../backend/src/main/java/com/administrapochi/repositories/SettlementRuleRepository.java), [SettlementRuleCreateRequest.java](../../backend/src/main/java/com/administrapochi/models/dtos/settlementrules/SettlementRuleCreateRequest.java), [SettlementRuleUpdateRequest.java](../../backend/src/main/java/com/administrapochi/models/dtos/settlementrules/SettlementRuleUpdateRequest.java), [SettlementRuleValidToUpdateRequest.java](../../backend/src/main/java/com/administrapochi/models/dtos/settlementrules/SettlementRuleValidToUpdateRequest.java), [ApiExceptionHandler.java](../../backend/src/main/java/com/administrapochi/exceptions/ApiExceptionHandler.java), [SecurityConfiguration.java](../../backend/src/main/java/com/administrapochi/configurations/SecurityConfiguration.java).
